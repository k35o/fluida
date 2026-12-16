import type { Point, Tool } from './stroke';

/** これより近い点は記録しない（キャンバスの一辺を 1 とする） */
export const MIN_POINT_SPACING = 0.002;

/** 区間ひとつの値の数（始点 x, y、終点 x, y、始点までになぞった距離） */
export const SEGMENT_FLOATS = 5;

export type TraceBatch = {
  first: boolean;
  count: number;
  segments: Float32Array;
};

export class StrokeTrace {
  readonly points: [Point, ...Point[]];
  private readonly distances: number[] = [0];
  private readonly tool: Tool;
  private drawnUntil = 1;
  private startedValue = false;

  constructor(tool: Tool, points: [Point, ...Point[]]) {
    this.tool = tool;
    this.points = points;
    for (let i = 1; i < points.length; i++) {
      this.pushDistance(i);
    }
  }

  get started(): boolean {
    return this.startedValue;
  }

  append(point: Point): boolean {
    const last = this.points.at(-1) ?? this.points[0];
    if (distance(last, point) < MIN_POINT_SPACING) return false;
    this.points.push(point);
    this.pushDistance(this.points.length - 1);
    return true;
  }

  take(): TraceBatch | null {
    const first = !this.startedValue;
    const dot = first && this.tool !== 'knife';
    const count = (dot ? 1 : 0) + this.points.length - this.drawnUntil;
    if (count === 0) return null;

    const segments = new Float32Array(count * SEGMENT_FLOATS);
    let offset = 0;
    if (dot) {
      const start = this.points[0];
      segments.set([start.x, start.y, start.x, start.y, 0], offset);
      offset += SEGMENT_FLOATS;
    }
    for (let i = this.drawnUntil; i < this.points.length; i++) {
      const a = this.pointAt(i - 1);
      const b = this.pointAt(i);
      segments.set([a.x, a.y, b.x, b.y, this.distanceAt(i - 1)], offset);
      offset += SEGMENT_FLOATS;
    }
    this.drawnUntil = this.points.length;
    this.startedValue = true;
    return { first, count, segments };
  }

  private pushDistance(index: number): void {
    const previous = this.distanceAt(index - 1);
    this.distances.push(
      previous + distance(this.pointAt(index - 1), this.pointAt(index)),
    );
  }

  private pointAt(index: number): Point {
    const point = this.points[index];
    if (point === undefined) throw new Error(`点 ${index} がない`);
    return point;
  }

  private distanceAt(index: number): number {
    const value = this.distances[index];
    if (value === undefined) throw new Error(`点 ${index} までの距離がない`);
    return value;
  }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
