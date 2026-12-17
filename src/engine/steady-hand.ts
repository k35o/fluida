import type { Point } from './stroke';

/** 手ブレとして捨てる動きの大きさ（キャンバスの一辺を 1 とする） */
export const STEADY_SLACK = 0.008;

const STEADY_EASE = 0.4;

/**
 * なぞった点から手ブレを除く。筆先は、指との間に STEADY_SLACK の
 * たるみを持たせた糸で引かれるように、少し遅れて動く。
 */
export class SteadyHand {
  private tip: Point;
  private brush: Point;

  constructor(start: Point) {
    this.tip = start;
    this.brush = start;
  }

  /** 指が point に動いたときの、筆先の位置。たるみの内なら動かない */
  follow(point: Point): Point | null {
    const dx = point.x - this.tip.x;
    const dy = point.y - this.tip.y;
    const gap = Math.hypot(dx, dy);
    if (gap <= STEADY_SLACK) return null;
    const pull = (gap - STEADY_SLACK) / gap;
    this.tip = { x: this.tip.x + dx * pull, y: this.tip.y + dy * pull };
    this.brush = {
      x: this.brush.x + (this.tip.x - this.brush.x) * STEADY_EASE,
      y: this.brush.y + (this.tip.y - this.brush.y) * STEADY_EASE,
    };
    return this.brush;
  }

  /** 指を離したときに、遅れていた筆先が追いつく位置 */
  release(): Point {
    this.brush = this.tip;
    return this.tip;
  }
}
