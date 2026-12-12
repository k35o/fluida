import { describe, expect, it } from 'vite-plus/test';

import { StrokeTrace } from './stroke-trace';

describe('StrokeTrace', () => {
  describe('のせる・ひっかき', () => {
    it('なぞり始めた点に、まず点をひとつ打つ', () => {
      const trace = new StrokeTrace('place', 0.05, [{ x: 0.25, y: 0.75 }]);

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: true,
        count: 1,
        segments: new Float32Array([0.25, 0.75, 0.25, 0.75, 0]),
      });
    });

    it('点が増えるたびに、新しい区間だけを返す', () => {
      const trace = new StrokeTrace('place', 0.05, [{ x: 0.25, y: 0.75 }]);
      trace.take();
      trace.append({ x: 0.25, y: 0.8125 });
      trace.take();
      trace.append({ x: 0.25, y: 0.875 });

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: false,
        count: 1,
        segments: new Float32Array([0.25, 0.8125, 0.25, 0.875, 0.0625]),
      });
    });

    it('新しい点がなければ何も返さない', () => {
      const trace = new StrokeTrace('scratch', 0.001, [{ x: 0.5, y: 0.5 }]);
      trace.take();

      expect(trace.take()).toBeNull();
    });

    it('記録から描き直すときは、全区間をまとめて返す', () => {
      const trace = new StrokeTrace('scratch', 0.001, [
        { x: 0.5, y: 0.5 },
        { x: 0.5625, y: 0.5 },
        { x: 0.625, y: 0.5 },
      ]);

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: true,
        count: 3,
        segments: new Float32Array([
          0.5, 0.5, 0.5, 0.5, 0, 0.5, 0.5, 0.5625, 0.5, 0, 0.5625, 0.5, 0.625,
          0.5, 0.0625,
        ]),
      });
    });
  });

  it('前の点に近すぎる点は記録しない', () => {
    const trace = new StrokeTrace('place', 0.05, [{ x: 0.5, y: 0.5 }]);

    expect(trace.append({ x: 0.5, y: 0.501 })).toBe(false);
    expect(trace.append({ x: 0.5, y: 0.51 })).toBe(true);
  });

  describe('へら', () => {
    it('半径の半分を動くまでは何も描かない', () => {
      const trace = new StrokeTrace('knife', 0.125, [{ x: 0.5, y: 0.5 }]);
      trace.append({ x: 0.53125, y: 0.5 });

      expect(trace.take()).toBeNull();
      expect(trace.started).toBe(false);
    });

    it('動き出したら、そこまでの区間をまとめて返す', () => {
      const trace = new StrokeTrace('knife', 0.125, [{ x: 0.5, y: 0.5 }]);
      trace.append({ x: 0.53125, y: 0.5 });
      trace.take();
      trace.append({ x: 0.5625, y: 0.5 });

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: true,
        count: 2,
        segments: new Float32Array([
          0.5, 0.5, 0.53125, 0.5, 0, 0.53125, 0.5, 0.5625, 0.5, 0.03125,
        ]),
      });
    });

    it('運ぶ絵の具は、なぞり始めの向きに直交して並べる', () => {
      const trace = new StrokeTrace('knife', 0.1, [{ x: 0.5, y: 0.5 }]);
      trace.append({ x: 0.53, y: 0.54 });
      trace.take();

      expect(trace.anchor?.origin).toStrictEqual({ x: 0.5, y: 0.5 });
      expect(trace.anchor?.perp.x).toBeCloseTo(-0.8);
      expect(trace.anchor?.perp.y).toBeCloseTo(0.6);
    });
  });
});
