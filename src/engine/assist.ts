import { contrastPair, PAINT_INDICES } from './palettes';
import type { PaintIndex, Palette } from './palettes';
import { seededRandom } from './random';
import type { Extent } from './shape';
import { STROKE_RADIUS } from './stroke';
import type { Point, Size, Stroke } from './stroke';
import type { Sketch } from './themes';

/** 絵を仕上げる段階。この順に進む */
export const STAGES = ['ground', 'masses', 'accent', 'scratch'] as const;
export type Stage = (typeof STAGES)[number];

export type AssistInput = {
  stage: Stage;
  /** この段階で人が描いたひと筆 */
  mine: readonly Stroke[];
  /** いま見えている絵のひと筆。mine も含む */
  strokes: readonly Stroke[];
  palette: Palette;
  extent: Extent;
  /** お題の下絵。人が描いていない所は、下絵に沿って筆を置く */
  sketch: Sketch | null;
  seed: number;
};

/**
 * 段階を仕上げるために足すひと筆の列。人が描いた筆の向きと位置を生かす。
 * 同じ引数からは同じ列ができる。
 */
export function assistStage(input: AssistInput): Stroke[] {
  const brush = new Brush(input);
  switch (input.stage) {
    case 'ground': {
      brush.ground();
      break;
    }
    case 'masses': {
      brush.masses();
      break;
    }
    case 'accent': {
      brush.accent();
      break;
    }
    case 'scratch': {
      brush.scratch();
      break;
    }
    default: {
      const unexpected: never = input.stage;
      throw new Error(`未対応の段階: ${String(unexpected)}`);
    }
  }
  return brush.strokes;
}

/**
 * おてつだいの筆を、いまの絵の筆の列に入れる。したぬりは人がこの段階で
 * 描いた筆の下に入れ、人の帯がおてつだいの帯に隠れないようにする。
 * ほかの段階は人の筆の上に重ねる。
 */
export function mergeAssist({
  stage,
  strokes,
  since,
  added,
}: {
  stage: Stage;
  strokes: readonly Stroke[];
  /** この段階を始めたときの筆の数 */
  since: number;
  added: readonly Stroke[];
}): Stroke[] {
  if (stage !== 'ground') return [...strokes, ...added];
  return [...strokes.slice(0, since), ...added, ...strokes.slice(since)];
}

const STEP = 0.008;
const CELL = 0.025;
const MAX_DRAGS = 6;

type Path = [Point, ...Point[]];
type PlaceStroke = Extract<Stroke, { tool: 'place' }>;
type Surface = 'painted' | 'bare' | 'outside';

class Brush {
  readonly strokes: Stroke[] = [];
  private readonly input: AssistInput;
  private readonly random: () => number;
  private readonly dir: Point;
  private readonly normal: Point;
  private readonly reach: number;
  private readonly center: Point;
  private paintIndex: PaintIndex;

  constructor(input: AssistInput) {
    this.input = input;
    this.random = seededRandom(input.seed);
    const angle =
      dominantAngle(input.strokes) ??
      input.sketch?.angle ??
      this.between(-0.25, 0.25);
    this.dir = { x: Math.cos(angle), y: Math.sin(angle) };
    this.normal = { x: -this.dir.y, y: this.dir.x };
    const { width, height } = input.extent;
    this.reach = Math.hypot(width, height) / 2 + 0.1;
    this.center = { x: width / 2, y: height / 2 };
    this.paintIndex = lastPaint(input.strokes, input.palette);
  }

  ground(): void {
    const covered = coverage(this.input.strokes, this.input.extent);
    for (let across = -this.reach; across <= this.reach;) {
      const size = this.random() < 0.65 ? 'large' : 'medium';
      across +=
        size === 'large' ? this.between(0.1, 0.14) : this.between(0.05, 0.07);
      const color = this.nextPaint();
      const overlap = STROKE_RADIUS.place[size] * 0.6;
      for (const [from, to] of this.bareRuns(across, covered)) {
        this.place(
          size,
          color,
          curve(
            this.offset(this.center, from - overlap, across),
            this.offset(this.center, to + overlap, across),
            this.between(-0.03, 0.03),
          ),
        );
      }
    }
    const smooths = this.input.mine.length > 0 ? 3 : 4;
    for (let i = 0; i < smooths; i++) {
      const across = this.between(-0.8, 0.8) * this.reach;
      this.knife(
        'large',
        curve(
          this.offset(this.center, -this.reach, across),
          this.offset(
            this.center,
            this.reach,
            across + this.sign() * this.between(0.1, 0.25),
          ),
          this.between(-0.06, 0.06),
        ),
      );
    }
  }

  masses(): void {
    const placed = this.mine('place');
    if (placed.length === 0) {
      const spots = this.input.sketch
        ? this.input.sketch.masses.map((spot) => this.scaled(spot))
        : [0, 1, 2].map(() => this.somewhereInside());
      for (const spot of spots) {
        this.blob('large', this.nextPaint(), 0.12, spot);
      }
      return;
    }
    for (const stroke of placed.slice(-MAX_DRAGS)) {
      this.drag(stroke, this.between(0.12, 0.18));
    }
  }

  accent(): void {
    const placed = this.mine('place');
    if (placed.length === 0) {
      const spot = this.input.sketch
        ? this.scaled(this.input.sketch.accent)
        : this.accentSpot();
      this.blob('medium', this.input.palette.accent, 0.06, spot);
      return;
    }
    for (const stroke of placed.slice(-MAX_DRAGS)) {
      this.drag(stroke, this.between(0.08, 0.14));
    }
  }

  scratch(): void {
    const scratched = this.mine('scratch');
    const last = scratched.at(-1);
    if (last) {
      const end = last.points.at(-1) ?? last.points[0];
      this.scratchLine(
        loops(this.near(end, 0.06), this.between(0.025, 0.045), this.dir),
      );
      return;
    }
    const focus = this.focus() ?? this.somewhereInside();
    for (let i = 0; i < 2; i++) {
      const start = this.near(focus, 0.15);
      this.scratchLine(
        curve(
          this.offset(start, -this.between(0.15, 0.3), 0),
          this.offset(start, this.between(0.15, 0.3), this.between(-0.1, 0.1)),
          this.between(-0.12, 0.12),
        ),
      );
    }
    this.scratchLine(
      loops(this.somewhereInside(), this.between(0.025, 0.045), this.dir),
    );
  }

  private blob(size: Size, color: string, length: number, start: Point): void {
    const width = size === 'large' ? 0.05 : 0.025;
    for (const across of [-width, width]) {
      this.place(
        size,
        color,
        curve(
          this.offset(start, -length / 2, across),
          this.offset(start, length / 2, across),
          this.between(-0.02, 0.02),
        ),
      );
    }
    this.pull(size, color, start, this.between(0.12, 0.18));
  }

  private drag(stroke: PlaceStroke, length: number): void {
    this.pull(stroke.size, stroke.color, centroid(stroke.points), length);
  }

  // へらで引いたあとに同じ色を置き直すのは、へらが周りの色と混ぜて
  // かたまりの芯をぼかすから。芯を残して、引いた跡だけを尾にする
  private pull(size: Size, color: string, from: Point, length: number): void {
    this.knife(
      size,
      curve(
        from,
        this.offset(from, length, this.between(-0.03, 0.03)),
        this.between(-0.03, 0.03),
      ),
    );
    const core = STROKE_RADIUS.place[size] * 0.5;
    this.place(
      size,
      color,
      curve(this.offset(from, -core, 0), this.offset(from, core, 0), 0),
    );
  }

  // キャンバスの外も塗り残しとして帯を続けるのは、帯の端の細い入りを
  // キャンバスの外に出すため。外にしか塗り残しのない帯は引かない
  private bareRuns(
    across: number,
    surface: (point: Point) => Surface,
  ): Array<[number, number]> {
    const runs: Array<[number, number]> = [];
    let start: number | null = null;
    let bare = 0;
    const close = (end: number) => {
      if (start !== null && bare >= 0.04) runs.push([start, end]);
      start = null;
      bare = 0;
    };
    for (let along = -this.reach; along <= this.reach; along += STEP) {
      const found = surface(this.offset(this.center, along, across));
      if (found === 'painted') {
        close(along);
        continue;
      }
      start ??= along;
      if (found === 'bare') bare += STEP;
    }
    close(this.reach);
    return runs;
  }

  private accentSpot(): Point {
    const { width, height } = this.input.extent;
    const focus = this.focus() ?? this.center;
    const spots = [1, 2].flatMap((i) =>
      [1, 2].map((j) => ({ x: (width * i) / 3, y: (height * j) / 3 })),
    );
    const nearest = spots.reduce((best, spot) =>
      distance(spot, focus) < distance(best, focus) ? spot : best,
    );
    return this.near(nearest, 0.04);
  }

  private focus(): Point | null {
    const masses = this.input.strokes.filter(
      (stroke) => stroke.tool === 'place' && stroke.size !== 'large',
    );
    if (masses.length === 0) return null;
    return centroid(masses.flatMap((stroke) => stroke.points));
  }

  private mine<T extends Stroke['tool']>(
    tool: T,
  ): Array<Extract<Stroke, { tool: T }>> {
    return this.input.mine.filter(
      (stroke): stroke is Extract<Stroke, { tool: T }> => stroke.tool === tool,
    );
  }

  private place(size: Size, color: string, points: Path): void {
    this.strokes.push({
      tool: 'place',
      size,
      color,
      seed: this.nextSeed(),
      points,
    });
  }

  private knife(size: Size, points: Path): void {
    this.strokes.push({ tool: 'knife', size, seed: this.nextSeed(), points });
  }

  private scratchLine(points: Path): void {
    const { dark, light } = contrastPair(this.input.palette);
    this.strokes.push({
      tool: 'scratch',
      size: 'small',
      dark,
      light,
      seed: this.nextSeed(),
      points,
    });
  }

  private nextPaint(): string {
    const step = 1 + Math.floor(this.random() * (PAINT_INDICES.length - 1));
    this.paintIndex =
      PAINT_INDICES[(this.paintIndex + step) % PAINT_INDICES.length] ?? 0;
    return this.input.palette.paints[this.paintIndex];
  }

  private offset(origin: Point, along: number, across: number): Point {
    return {
      x: origin.x + this.dir.x * along + this.normal.x * across,
      y: origin.y + this.dir.y * along + this.normal.y * across,
    };
  }

  private scaled(spot: Point): Point {
    const { width, height } = this.input.extent;
    return { x: spot.x * width, y: spot.y * height };
  }

  private somewhereInside(): Point {
    const { width, height } = this.input.extent;
    return {
      x: this.between(0.2, 0.75) * width,
      y: this.between(0.15, 0.85) * height,
    };
  }

  private near(point: Point, spread: number): Point {
    return {
      x: point.x + this.between(-spread, spread),
      y: point.y + this.between(-spread, spread),
    };
  }

  private between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  private sign(): number {
    return this.random() < 0.5 ? -1 : 1;
  }

  private nextSeed(): number {
    return Math.floor(this.random() * 2 ** 32);
  }
}

function dominantAngle(strokes: readonly Stroke[]): number | null {
  let x = 0;
  let y = 0;
  for (const stroke of strokes) {
    if (stroke.tool === 'scratch') continue;
    const first = stroke.points[0];
    const last = stroke.points.at(-1) ?? first;
    const length = distance(first, last);
    const angle = Math.atan2(last.y - first.y, last.x - first.x);
    x += Math.cos(angle * 2) * length;
    y += Math.sin(angle * 2) * length;
  }
  if (Math.hypot(x, y) < 0.05) return null;
  return Math.atan2(y, x) / 2;
}

function lastPaint(strokes: readonly Stroke[], palette: Palette): PaintIndex {
  for (const stroke of strokes.toReversed()) {
    if (stroke.tool !== 'place') continue;
    const index = PAINT_INDICES.find((i) => palette.paints[i] === stroke.color);
    if (index !== undefined) return index;
  }
  return PAINT_INDICES[0];
}

function coverage(
  strokes: readonly Stroke[],
  extent: Extent,
): (point: Point) => Surface {
  const columns = Math.ceil(extent.width / CELL);
  const rows = Math.ceil(extent.height / CELL);
  const cells = new Uint8Array(columns * rows);
  for (const stroke of strokes) {
    if (stroke.tool !== 'place') continue;
    const radius = STROKE_RADIUS.place[stroke.size] * 0.85;
    for (const point of stroke.points) {
      const left = Math.max(0, Math.floor((point.x - radius) / CELL));
      const right = Math.min(
        columns - 1,
        Math.floor((point.x + radius) / CELL),
      );
      const top = Math.max(0, Math.floor((point.y - radius) / CELL));
      const bottom = Math.min(rows - 1, Math.floor((point.y + radius) / CELL));
      for (let row = top; row <= bottom; row++) {
        for (let column = left; column <= right; column++) {
          const cell = {
            x: (column + 0.5) * CELL,
            y: (row + 0.5) * CELL,
          };
          if (distance(cell, point) <= radius)
            cells[row * columns + column] = 1;
        }
      }
    }
  }
  return (point) => {
    const column = Math.floor(point.x / CELL);
    const row = Math.floor(point.y / CELL);
    if (column < 0 || row < 0 || column >= columns || row >= rows) {
      return 'outside';
    }
    return cells[row * columns + column] === 1 ? 'painted' : 'bare';
  };
}

function centroid(points: readonly Point[]): Point {
  const sum = points.reduce(
    (total, point) => ({ x: total.x + point.x, y: total.y + point.y }),
    { x: 0, y: 0 },
  );
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function curve(from: Point, to: Point, bend: number): Path {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const count = Math.max(1, Math.ceil(length / STEP));
  const nx = length > 0 ? -dy / length : 0;
  const ny = length > 0 ? dx / length : 0;
  const points: Path = [from];
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const side = Math.sin(Math.PI * t) * bend;
    points.push({
      x: from.x + dx * t + nx * side,
      y: from.y + dy * t + ny * side,
    });
  }
  return points;
}

function loops(center: Point, radius: number, drift: Point): Path {
  const turns = 4;
  const count = Math.ceil((turns * 2 * Math.PI * radius) / STEP);
  const at = (i: number): Point => {
    const theta = (i / count) * turns * 2 * Math.PI;
    const along = (i / count) * radius * 5;
    return {
      x: center.x + radius * Math.cos(theta) + drift.x * along,
      y: center.y + radius * 0.6 * Math.sin(theta) + drift.y * along,
    };
  };
  const points: Path = [at(0)];
  for (let i = 1; i <= count; i++) {
    points.push(at(i));
  }
  return points;
}
