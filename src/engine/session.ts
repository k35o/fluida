import type { Artwork } from './artwork';
import { assistStage, mergeAssist, STAGES } from './assist';
import type { Stage } from './assist';
import { generateAuto } from './auto';
import { hexToRgb } from './color';
import { Painter } from './gpu/painter';
import {
  commit,
  EMPTY_HISTORY,
  openHistory,
  redo,
  undo,
  visibleStrokes,
} from './history';
import type { History, Operation } from './history';
import type { Palette } from './palettes';
import { Replay } from './replay';
import { shapeExtent } from './shape';
import type { Shape } from './shape';
import { SteadyHand } from './steady-hand';
import type { Point, Stroke, StrokeStyle } from './stroke';
import { drawBatch, traceFor } from './stroke-draw';
import type { StrokeTrace } from './stroke-trace';
import type { Sketch } from './themes';
import { pointsAt, videoSize } from './video';

const LARGE_LONG_EDGE = 4096;

/** exporting: 書き出しのために描き直しているあいだ。絵は描き変えられない */
export type SessionStatus = 'loading' | 'ready' | 'exporting' | 'unsupported';

export type SessionSnapshot = {
  status: SessionStatus;
  shape: Shape;
  palette: Palette;
  /** 絵を描き変えるたびに増える。開いただけでは増えない */
  revision: number;
  canUndo: boolean;
  canRedo: boolean;
  isEmpty: boolean;
  /** 段階ごとに描いているときの、いまの段階。段階で描いていなければ null */
  stage: Stage | null;
  /** 段階ごとに描いているときの、お題の下絵 */
  sketch: Sketch | null;
};

type Guide = { stage: Stage; since: number; sketch: Sketch | null };

type ActiveStroke = { stroke: Stroke; trace: StrokeTrace; hand: SteadyHand };

/**
 * 1枚の絵のセッション。ひと筆ごとの記録を正本に持ち、WebGPU で描く。
 * React へは subscribe / getSnapshot で同期する。
 */
export class PaintSession {
  private palette: Palette;
  private shape: Shape;
  private history: History;
  private revision = 0;
  private painter: Painter | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private status: SessionStatus = 'loading';
  private active: ActiveStroke | null = null;
  private guide: Guide | null = null;
  private frameId = 0;
  private offscreen: Promise<void> = Promise.resolve();

  private readonly listeners = new Set<() => void>();
  private snapshot: SessionSnapshot;

  constructor(artwork: Artwork) {
    this.palette = artwork.palette;
    this.shape = artwork.shape;
    this.history = openHistory(artwork.strokes);
    this.snapshot = {
      status: 'loading',
      shape: artwork.shape,
      palette: artwork.palette,
      revision: 0,
      canUndo: false,
      canRedo: false,
      isEmpty: artwork.strokes.length === 0,
      stage: null,
      sketch: null,
    };
  }

  attach(canvas: HTMLCanvasElement): () => void {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    const { shape } = this;
    void Painter.create(canvas, shape).then(
      (painter) => {
        if (disposed) {
          painter?.destroy();
          return;
        }
        if (!painter) {
          this.setStatus('unsupported');
          return;
        }
        this.painter = painter;
        this.canvas = canvas;
        // 作っているあいだに別の形の絵を開いていたら、その形に合わせる
        if (this.shape !== shape) painter.setShape(this.shape);
        painter.setPaper(hexToRgb(this.palette.paper));
        this.redraw();
        observer = new ResizeObserver(() => {
          this.resize();
        });
        observer.observe(canvas);
        this.resize();
        this.setStatus('ready');
      },
      () => {
        if (!disposed) this.setStatus('unsupported');
      },
    );
    return () => {
      disposed = true;
      observer?.disconnect();
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
      this.painter?.destroy();
      this.painter = null;
      this.canvas = null;
      this.active = null;
      this.setStatus('loading');
    };
  }

  setPalette(palette: Palette): void {
    if (palette === this.palette || this.exporting) return;
    this.palette = palette;
    this.painter?.setPaper(hexToRgb(palette.paper));
    // へらの溝とひっかきの色選びは紙の色を絵の具の層に焼き込むので、記録から描き直して揃える
    this.redraw();
    this.edited();
  }

  /** 別の絵を開く。描きかけのひと筆と、もどす・やりなおすの履歴は捨てる */
  open(artwork: Artwork): void {
    if (this.exporting) return;
    this.active = null;
    this.guide = null;
    this.history = openHistory(artwork.strokes);
    this.palette = artwork.palette;
    this.painter?.setPaper(hexToRgb(artwork.palette.paper));
    if (artwork.shape !== this.shape) {
      this.shape = artwork.shape;
      this.painter?.setShape(artwork.shape);
      this.resize();
    }
    this.redraw();
    this.updateSnapshot();
  }

  /** いま見えている絵 */
  artwork(): Artwork {
    return {
      shape: this.shape,
      palette: this.palette,
      strokes: visibleStrokes(this.history),
    };
  }

  /** 絵の形を変える。描きかけの絵があるときは変えない。描き直す前の履歴は消える */
  setShape(shape: Shape): void {
    if (
      shape === this.shape ||
      this.active ||
      this.exporting ||
      visibleStrokes(this.history).length > 0
    ) {
      return;
    }
    this.shape = shape;
    this.history = EMPTY_HISTORY;
    this.painter?.setShape(shape);
    this.resize();
    this.edited();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SessionSnapshot => this.snapshot;

  beginStroke(style: StrokeStyle, point: Point): void {
    if (this.active || !this.painter || this.exporting) return;
    const stroke: Stroke = { ...style, seed: randomSeed(), points: [point] };
    this.active = {
      stroke,
      trace: traceFor(stroke),
      hand: new SteadyHand(point),
    };
    this.advance();
  }

  extendStroke(points: readonly Point[]): void {
    const { active } = this;
    if (!active) return;
    let appended = false;
    for (const point of points) {
      const tip = active.hand.follow(point);
      if (tip) appended = active.trace.append(tip) || appended;
    }
    if (appended) this.advance();
  }

  endStroke(): void {
    const { active } = this;
    if (!active) return;
    if (active.trace.append(active.hand.release())) this.advance();
    this.active = null;
    if (active.trace.started) {
      this.history = commit(this.history, {
        kind: 'draw',
        stroke: active.stroke,
      });
      this.edited();
      return;
    }
    this.updateSnapshot();
  }

  undo(): void {
    if (this.active || this.exporting) return;
    const next = undo(this.history);
    if (next === this.history) return;
    this.history = next;
    this.redraw();
    this.edited();
  }

  redo(): void {
    if (this.active || this.exporting) return;
    const next = redo(this.history);
    const operation = next.done.at(-1);
    if (next === this.history || operation === undefined) return;
    this.history = next;
    this.apply(operation);
    this.edited();
  }

  clear(): void {
    if (visibleStrokes(this.history).length === 0) return;
    this.replace([]);
  }

  /** 最初の段階から、段階ごとに描き始める。sketch はお題の下絵 */
  startGuide(sketch: Sketch | null): void {
    this.guide = {
      stage: STAGES[0],
      since: visibleStrokes(this.history).length,
      sketch,
    };
    this.updateSnapshot();
  }

  /** 次の段階に進む。最後の段階の次は、段階をやめる */
  nextStage(): void {
    const { guide } = this;
    if (!guide) return;
    const next = STAGES[STAGES.indexOf(guide.stage) + 1];
    this.guide = next
      ? { ...guide, stage: next, since: visibleStrokes(this.history).length }
      : null;
    this.updateSnapshot();
  }

  endGuide(): void {
    this.guide = null;
    this.updateSnapshot();
  }

  /**
   * いまの段階を、この段階で人が描いた筆を生かして仕上げる。足した筆は
   * もどす 1 回でまとめて消える。足す筆がなければ false
   */
  assist(): boolean {
    const { guide } = this;
    if (!guide || this.active || this.exporting) return false;
    const strokes = visibleStrokes(this.history);
    const added = assistStage({
      stage: guide.stage,
      mine: strokes.slice(guide.since),
      strokes,
      palette: this.palette,
      extent: shapeExtent(this.shape),
      sketch: guide.sketch,
      seed: randomSeed(),
    });
    if (added.length === 0) return false;
    this.replace(
      mergeAssist({
        stage: guide.stage,
        strokes,
        since: guide.since,
        added,
      }),
    );
    this.guide = { ...guide, since: strokes.length + added.length };
    return true;
  }

  /** いまの絵を、おまかせの絵に置き換える */
  drawAuto(palette: Palette): void {
    this.replace(generateAuto(palette, shapeExtent(this.shape), randomSeed()));
  }

  /** いまの絵の解像度のまま、長い辺を longEdge ピクセルにした PNG */
  async exportPng(longEdge: number): Promise<Blob> {
    // 書き出し中は描きかけの面に替わっているので、もとの面に戻るのを待つ
    await this.offscreen;
    if (!this.painter) throw new Error('WebGPU が使えません');
    return this.painter.exportPng(longEdge);
  }

  /** 記録から長い辺 4096 ピクセルで描き直した PNG */
  exportLargePng(): Promise<Blob> {
    return this.renderOffscreen(LARGE_LONG_EDGE, (painter, strokes) => {
      for (const stroke of strokes)
        drawBatch(painter, stroke, traceFor(stroke));
      return painter.exportPng(LARGE_LONG_EDGE);
    });
  }

  /** 描いた順に絵ができていく、約 15 秒の MP4 */
  exportVideo(
    onProgress: (ratio: number) => void,
    signal: AbortSignal,
  ): Promise<Blob> {
    const { width, height } = videoSize(shapeExtent(this.shape));
    return this.renderOffscreen(
      Math.max(width, height),
      async (painter, strokes) => {
        // 動画を作るときにだけ要るので、最初の読み込みには含めない
        const { encodeMp4 } = await import('./mp4');
        const replay = new Replay(painter, strokes);
        return encodeMp4({
          width,
          height,
          renderFrame: (frame) => {
            replay.advance(
              pointsAt(frame, replay.totalPoints) -
                pointsAt(frame - 1, replay.totalPoints),
            );
            return painter.capture(width, height);
          },
          onProgress,
          signal,
        });
      },
    );
  }

  /**
   * 長い辺が scale ピクセルの面で work を走らせる。
   * そのあいだは絵を描き変えられず、画面にはもとの絵を出したままにする。
   */
  private async renderOffscreen<T>(
    scale: number,
    work: (painter: Painter, strokes: readonly Stroke[]) => Promise<T>,
  ): Promise<T> {
    const { painter } = this;
    if (!painter) throw new Error('WebGPU が使えません');
    if (this.active || this.exporting) throw new Error('いまは書き出せません');
    const strokes = visibleStrokes(this.history);
    this.setStatus('exporting');
    const job = painter.withSurface(scale, () => work(painter, strokes));
    this.offscreen = job.then(
      () => undefined,
      () => undefined,
    );
    try {
      return await job;
    } finally {
      // 書き出すあいだにキャンバスから外れていたら、後片付けが状態を戻している
      if (this.painter === painter) {
        this.setStatus('ready');
        this.requestPresent();
      }
    }
  }

  private get exporting(): boolean {
    return this.status === 'exporting';
  }

  private replace(strokes: readonly Stroke[]): void {
    if (this.active || this.exporting) return;
    const operation: Operation = { kind: 'replace', strokes };
    this.history = commit(this.history, operation);
    this.apply(operation);
    this.edited();
  }

  private apply(operation: Operation): void {
    const { painter } = this;
    if (!painter) return;
    switch (operation.kind) {
      case 'draw': {
        drawBatch(painter, operation.stroke, traceFor(operation.stroke));
        break;
      }
      case 'replace': {
        painter.clear();
        for (const stroke of operation.strokes) {
          drawBatch(painter, stroke, traceFor(stroke));
        }
        break;
      }
      default: {
        const unexpected: never = operation;
        throw new Error(`未対応の操作: ${JSON.stringify(unexpected)}`);
      }
    }
    this.requestPresent();
  }

  private advance(): void {
    const { active, painter } = this;
    if (!active || !painter) return;
    drawBatch(painter, active.stroke, active.trace);
    this.updateSnapshot();
    this.requestPresent();
  }

  private redraw(): void {
    const { painter } = this;
    if (!painter) return;
    painter.clear();
    for (const stroke of visibleStrokes(this.history)) {
      drawBatch(painter, stroke, traceFor(stroke));
    }
    if (this.active) {
      const trace = traceFor(this.active.stroke);
      this.active = { ...this.active, trace };
      drawBatch(painter, this.active.stroke, trace);
    }
    this.requestPresent();
  }

  private resize(): void {
    const { canvas } = this;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width * window.devicePixelRatio));
    const height = Math.max(
      1,
      Math.round(rect.height * window.devicePixelRatio),
    );
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.requestPresent();
  }

  private requestPresent(): void {
    if (this.frameId !== 0) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0;
      const { painter, canvas } = this;
      // 書き出し中の面は描きかけなので、終わってから出し直す
      if (painter && canvas && !this.exporting) {
        painter.present(canvas.width, canvas.height);
      }
    });
  }

  private edited(): void {
    this.revision += 1;
    // もどすで筆が減ったら、段階を始めた位置も見えている筆の数までにする。
    // そうしないと、減ったあとに人が描いた筆が、この段階の筆に数えられない
    const { guide } = this;
    if (guide) {
      const count = visibleStrokes(this.history).length;
      if (guide.since > count) this.guide = { ...guide, since: count };
    }
    this.updateSnapshot();
  }

  private setStatus(status: SessionStatus): void {
    this.status = status;
    this.updateSnapshot();
  }

  private updateSnapshot(): void {
    const next: SessionSnapshot = {
      status: this.status,
      shape: this.shape,
      palette: this.palette,
      revision: this.revision,
      canUndo: this.history.done.length > 0,
      canRedo: this.history.undone.length > 0,
      isEmpty:
        visibleStrokes(this.history).length === 0 &&
        !(this.active?.trace.started ?? false),
      stage: this.guide?.stage ?? null,
      sketch: this.guide?.sketch ?? null,
    };
    const prev = this.snapshot;
    if (
      next.status === prev.status &&
      next.shape === prev.shape &&
      next.palette === prev.palette &&
      next.revision === prev.revision &&
      next.canUndo === prev.canUndo &&
      next.canRedo === prev.canRedo &&
      next.isEmpty === prev.isEmpty &&
      next.stage === prev.stage &&
      next.sketch === prev.sketch
    ) {
      return;
    }
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
