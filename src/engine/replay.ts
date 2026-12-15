import type { Stroke } from './stroke';
import { drawBatch, traceFor } from './stroke-draw';
import type { StrokeTarget } from './stroke-draw';
import type { StrokeTrace } from './stroke-trace';

/** 記録した絵を、描いたときと同じ順に、点を少しずつ足しながら描き直す */
export class Replay {
  /** すべてのひと筆の点の数 */
  readonly totalPoints: number;

  private readonly target: StrokeTarget;
  private readonly strokes: readonly Stroke[];
  private strokeIndex = 0;
  private pointIndex = 0;
  private trace: StrokeTrace | null = null;

  constructor(target: StrokeTarget, strokes: readonly Stroke[]) {
    this.target = target;
    this.strokes = strokes;
    this.totalPoints = strokes.reduce(
      (sum, stroke) => sum + stroke.points.length,
      0,
    );
  }

  /** 点を count 個ぶん描き進める。描き終えていたら true */
  advance(count: number): boolean {
    let left = count;
    while (left > 0) {
      const stroke = this.strokes[this.strokeIndex];
      if (!stroke) return true;
      if (this.trace) {
        const point = stroke.points[this.pointIndex];
        if (point) this.trace.append(point);
      } else {
        this.trace = traceFor(stroke, [stroke.points[0]]);
      }
      this.pointIndex += 1;
      left -= 1;
      if (this.pointIndex >= stroke.points.length) {
        drawBatch(this.target, stroke, this.trace);
        this.trace = null;
        this.pointIndex = 0;
        this.strokeIndex += 1;
      }
    }
    const stroke = this.strokes[this.strokeIndex];
    if (stroke && this.trace) drawBatch(this.target, stroke, this.trace);
    return this.strokeIndex >= this.strokes.length;
  }
}
