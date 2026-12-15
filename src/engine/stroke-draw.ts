import { hexToRgb } from './color';
import type { RGB } from './color';
import type { StrokeParams } from './gpu/painter';
import { KNIFE_REACH, STROKE_RADIUS } from './stroke';
import type { Point, Stroke } from './stroke';
import { StrokeTrace } from './stroke-trace';
import type { Anchor } from './stroke-trace';

/** ひと筆を受け取って描く先。Painter が満たす */
export type StrokeTarget = {
  beginStroke: (params: StrokeParams) => void;
  drawSegments: (segments: Float32Array, count: number) => void;
};

const NO_COLOR: RGB = { r: 0, g: 0, b: 0 };

/** stroke の区間を作る。points を渡すと、その点から描き始める */
export function traceFor(
  stroke: Stroke,
  points: [Point, ...Point[]] = stroke.points,
): StrokeTrace {
  return new StrokeTrace(
    stroke.tool,
    STROKE_RADIUS[stroke.tool][stroke.size],
    points,
  );
}

/** trace にまだ描いていない区間があれば描く */
export function drawBatch(
  target: StrokeTarget,
  stroke: Stroke,
  trace: StrokeTrace,
): void {
  const batch = trace.take();
  if (!batch) return;
  if (batch.first) target.beginStroke(strokeParams(stroke, trace.anchor));
  target.drawSegments(batch.segments, batch.count);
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
