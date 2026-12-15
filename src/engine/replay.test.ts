import { describe, expect, it } from 'vite-plus/test';

import { generateAuto } from './auto';
import type { StrokeParams } from './gpu/painter';
import { DEFAULT_PALETTE } from './palettes';
import { Replay } from './replay';
import { shapeExtent } from './shape';
import { drawBatch, traceFor } from './stroke-draw';
import type { StrokeTarget } from './stroke-draw';

/** 描いた区間を、ひと筆ごとにつなげて覚える描き先 */
class RecordingTarget implements StrokeTarget {
  readonly strokes: Array<{ params: StrokeParams; segments: number[] }> = [];

  beginStroke(params: StrokeParams): void {
    this.strokes.push({ params, segments: [] });
  }

  drawSegments(segments: Float32Array, count: number): void {
    this.strokes.at(-1)?.segments.push(...segments.subarray(0, count * 5));
  }
}

const STROKES = generateAuto(DEFAULT_PALETTE, shapeExtent('portrait'), 11);

function drawAtOnce(): RecordingTarget {
  const target = new RecordingTarget();
  for (const stroke of STROKES) drawBatch(target, stroke, traceFor(stroke));
  return target;
}

describe('Replay', () => {
  it('少しずつ描き進めても、まとめて描いたときと同じ区間を描く', () => {
    const target = new RecordingTarget();
    const replay = new Replay(target, STROKES);
    let steps = 0;
    while (!replay.advance(7)) steps += 1;

    expect(steps).toBeGreaterThan(10);
    expect(target.strokes).toStrictEqual(drawAtOnce().strokes);
  });

  it('描き終えたあとは何も描かない', () => {
    const target = new RecordingTarget();
    const replay = new Replay(target, STROKES);
    replay.advance(Number.POSITIVE_INFINITY);
    const drawn = target.strokes.length;

    expect(replay.advance(10)).toBe(true);
    expect(target.strokes).toHaveLength(drawn);
  });
});
