import { generateAuto } from './auto';
import { hexToRgb } from './color';
import type { RGB } from './color';
import { Painter } from './gpu/painter';
import type { StrokeParams } from './gpu/painter';
import { commit, EMPTY_HISTORY, redo, undo, visibleStrokes } from './history';
import type { History, Operation } from './history';
import type { Palette } from './palettes';
import { LONG_EDGE_PIXELS, shapeExtent } from './shape';
import type { Shape } from './shape';
import { KNIFE_REACH, STROKE_RADIUS } from './stroke';
import type { Point, Stroke, StrokeStyle } from './stroke';
import { StrokeTrace } from './stroke-trace';
import type { Anchor } from './stroke-trace';

export type SessionStatus = 'loading' | 'ready' | 'unsupported';

export type SessionSnapshot = {
  status: SessionStatus;
  shape: Shape;
  canUndo: boolean;
  canRedo: boolean;
  isEmpty: boolean;
};

type ActiveStroke = { stroke: Stroke; trace: StrokeTrace };

const NO_COLOR: RGB = { r: 0, g: 0, b: 0 };

/**
 * 1枚の絵のセッション。ひと筆ごとの記録を正本に持ち、WebGPU で描く。
 * React へは subscribe / getSnapshot で同期する。
 */
export class PaintSession {
  private paper: RGB;
  private shape: Shape;
  private history: History = EMPTY_HISTORY;
  private painter: Painter | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private status: SessionStatus = 'loading';
  private active: ActiveStroke | null = null;
  private frameId = 0;

  private readonly listeners = new Set<() => void>();
  private snapshot: SessionSnapshot;

  constructor(paper: string, shape: Shape) {
    this.paper = hexToRgb(paper);
    this.shape = shape;
    this.snapshot = {
      status: 'loading',
      shape,
      canUndo: false,
      canRedo: false,
      isEmpty: true,
    };
  }

  attach(canvas: HTMLCanvasElement): () => void {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    void Painter.create(canvas, this.shape).then(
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
        painter.setPaper(this.paper);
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

  setPaper(color: string): void {
    this.paper = hexToRgb(color);
    this.painter?.setPaper(this.paper);
    // へらの溝とひっかきの色選びは紙の色を絵の具の層に焼き込むので、記録から描き直して揃える
    this.redraw();
  }

  /** 絵の形を変える。描きかけの絵があるときは変えない。描き直す前の履歴は消える */
  setShape(shape: Shape): void {
    if (
      shape === this.shape ||
      this.active ||
      visibleStrokes(this.history).length > 0
    ) {
      return;
    }
    this.shape = shape;
    this.history = EMPTY_HISTORY;
    this.painter?.setShape(shape);
    this.resize();
    this.updateSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SessionSnapshot => this.snapshot;

  beginStroke(style: StrokeStyle, point: Point): void {
    if (this.active || !this.painter) return;
    const stroke: Stroke = { ...style, seed: randomSeed(), points: [point] };
    this.active = { stroke, trace: traceFor(stroke) };
    this.advance();
  }

  extendStroke(points: readonly Point[]): void {
    const { active } = this;
    if (!active) return;
    let appended = false;
    for (const point of points) {
      appended = active.trace.append(point) || appended;
    }
    if (appended) this.advance();
  }

  endStroke(): void {
    const { active } = this;
    if (!active) return;
    this.active = null;
    if (active.trace.started) {
      this.history = commit(this.history, {
        kind: 'draw',
        stroke: active.stroke,
      });
    }
    this.updateSnapshot();
  }

  undo(): void {
    if (this.active) return;
    const next = undo(this.history);
    if (next === this.history) return;
    this.history = next;
    this.redraw();
    this.updateSnapshot();
  }

  redo(): void {
    if (this.active) return;
    const next = redo(this.history);
    const operation = next.done.at(-1);
    if (next === this.history || operation === undefined) return;
    this.history = next;
    this.apply(operation);
    this.updateSnapshot();
  }

  clear(): void {
    if (visibleStrokes(this.history).length === 0) return;
    this.replace([]);
  }

  /** いまの絵を、おまかせの絵に置き換える */
  drawAuto(palette: Palette): void {
    this.replace(generateAuto(palette, shapeExtent(this.shape), randomSeed()));
  }

  /** 長い辺を longEdge ピクセルにした PNG */
  exportPng(longEdge = LONG_EDGE_PIXELS): Promise<Blob> {
    if (!this.painter) {
      return Promise.reject(new Error('WebGPU が使えません'));
    }
    return this.painter.exportPng(longEdge);
  }

  private replace(strokes: readonly Stroke[]): void {
    if (this.active) return;
    const operation: Operation = { kind: 'replace', strokes };
    this.history = commit(this.history, operation);
    this.apply(operation);
    this.updateSnapshot();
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
      const { stroke } = this.active;
      this.active = { stroke, trace: traceFor(stroke) };
      drawBatch(painter, stroke, this.active.trace);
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
      if (painter && canvas) painter.present(canvas.width, canvas.height);
    });
  }

  private setStatus(status: SessionStatus): void {
    this.status = status;
    this.updateSnapshot();
  }

  private updateSnapshot(): void {
    const next: SessionSnapshot = {
      status: this.status,
      shape: this.shape,
      canUndo: this.history.done.length > 0,
      canRedo: this.history.undone.length > 0,
      isEmpty:
        visibleStrokes(this.history).length === 0 &&
        !(this.active?.trace.started ?? false),
    };
    const prev = this.snapshot;
    if (
      next.status === prev.status &&
      next.shape === prev.shape &&
      next.canUndo === prev.canUndo &&
      next.canRedo === prev.canRedo &&
      next.isEmpty === prev.isEmpty
    ) {
      return;
    }
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function traceFor(stroke: Stroke): StrokeTrace {
  return new StrokeTrace(
    stroke.tool,
    STROKE_RADIUS[stroke.tool][stroke.size],
    stroke.points,
  );
}

function drawBatch(painter: Painter, stroke: Stroke, trace: StrokeTrace): void {
  const batch = trace.take();
  if (!batch) return;
  if (batch.first) painter.beginStroke(strokeParams(stroke, trace.anchor));
  painter.drawSegments(batch.segments, batch.count);
}

function strokeParams(stroke: Stroke, anchor: Anchor | null): StrokeParams {
  const radius = STROKE_RADIUS[stroke.tool][stroke.size];
  const shared = {
    tool: stroke.tool,
    radius,
    seed: stroke.seed,
    reach: radius * KNIFE_REACH,
    origin: anchor?.origin ?? stroke.points[0],
    perp: anchor?.perp ?? { x: 0, y: 1 },
  };
  switch (stroke.tool) {
    case 'place': {
      return { ...shared, color: hexToRgb(stroke.color), light: NO_COLOR };
    }
    case 'knife': {
      return { ...shared, color: NO_COLOR, light: NO_COLOR };
    }
    case 'scratch': {
      return {
        ...shared,
        color: hexToRgb(stroke.dark),
        light: hexToRgb(stroke.light),
      };
    }
    default: {
      const unexpected: never = stroke;
      throw new Error(`未対応の道具: ${JSON.stringify(unexpected)}`);
    }
  }
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
