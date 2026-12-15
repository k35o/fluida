import { contrastPair, PAINT_INDICES } from './palettes';
import type { PaintIndex, Palette } from './palettes';
import { seededRandom } from './random';
import type { Extent } from './shape';
import type { Point, Size, Stroke } from './stroke';

const STEP = 0.008;

type Path = [Point, ...Point[]];

/**
 * おまかせの絵のひと筆の列。帯で塗りつぶし、へらでならし、かたまりを
 * 引きのばして、さし色とひっかきを入れる。同じ引数からは同じ列ができる。
 */
export function generateAuto(
  palette: Palette,
  extent: Extent,
  seed: number,
): Stroke[] {
  const random = seededRandom(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const nextSeed = () => Math.floor(random() * 2 ** 32);

  const angle = between(-0.25, 0.25);
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const normal = { x: -dir.y, y: dir.x };
  const reach = Math.hypot(extent.width, extent.height) / 2 + 0.1;
  const offset = (origin: Point, along: number, across: number): Point => ({
    x: origin.x + dir.x * along + normal.x * across,
    y: origin.y + dir.y * along + normal.y * across,
  });
  const center: Point = { x: extent.width / 2, y: extent.height / 2 };
  const somewhereInside = (): Point => ({
    x: between(0.2, 0.75) * extent.width,
    y: between(0.15, 0.85) * extent.height,
  });

  let paintIndex: PaintIndex = PAINT_INDICES[0];
  const nextPaint = (): string => {
    const step = 1 + Math.floor(random() * (PAINT_INDICES.length - 1));
    paintIndex = PAINT_INDICES[(paintIndex + step) % PAINT_INDICES.length] ?? 0;
    return palette.paints[paintIndex];
  };

  const strokes: Stroke[] = [];
  const place = (size: Size, color: string, points: Path) => {
    strokes.push({ tool: 'place', size, color, seed: nextSeed(), points });
  };
  const knife = (size: Size, points: Path) => {
    strokes.push({ tool: 'knife', size, seed: nextSeed(), points });
  };
  const { dark, light } = contrastPair(palette);
  const scratch = (points: Path) => {
    strokes.push({
      tool: 'scratch',
      size: 'small',
      dark,
      light,
      seed: nextSeed(),
      points,
    });
  };

  for (let across = -reach; across <= reach;) {
    const size = random() < 0.65 ? 'large' : 'medium';
    across += size === 'large' ? between(0.1, 0.14) : between(0.05, 0.07);
    place(
      size,
      nextPaint(),
      curve(
        offset(center, -reach, across),
        offset(center, reach, across),
        between(-0.03, 0.03),
      ),
    );
  }

  for (let i = 0; i < 4; i++) {
    const across = between(-0.8, 0.8) * reach;
    knife(
      'large',
      curve(
        offset(center, -reach, across),
        offset(
          center,
          reach,
          across + (random() < 0.5 ? -1 : 1) * between(0.1, 0.25),
        ),
        between(-0.06, 0.06),
      ),
    );
  }

  const blob = (size: Size, color: string, length: number) => {
    const start = somewhereInside();
    const width = size === 'large' ? 0.05 : 0.025;
    for (const across of [-width, width]) {
      place(
        size,
        color,
        curve(
          offset(start, -length / 2, across),
          offset(start, length / 2, across),
          between(-0.02, 0.02),
        ),
      );
    }
    knife(
      size,
      curve(
        offset(start, -length / 2, 0),
        offset(start, between(0.3, 0.55), between(-0.05, 0.05)),
        between(-0.06, 0.06),
      ),
    );
  };
  for (let i = 0; i < 3; i++) {
    blob('large', nextPaint(), 0.12);
  }
  blob('medium', palette.accent, 0.06);

  for (let i = 0; i < 2; i++) {
    const start = somewhereInside();
    scratch(
      curve(
        offset(start, -between(0.15, 0.3), 0),
        offset(start, between(0.15, 0.3), between(-0.1, 0.1)),
        between(-0.12, 0.12),
      ),
    );
  }
  scratch(loops(somewhereInside(), between(0.025, 0.045), dir));

  return strokes;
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
