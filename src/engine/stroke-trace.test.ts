import { describe, expect, it } from 'vite-plus/test';

import { StrokeTrace } from './stroke-trace';

describe('StrokeTrace', () => {
  describe('のせる・ひっかき', () => {
    it('なぞり始めた点に、まず点をひとつ打つ', () => {
      const trace = new StrokeTrace('place', [{ x: 0.25, y: 0.75 }]);

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: true,
        count: 1,
        segments: new Float32Array([0.25, 0.75, 0.25, 0.75, 0]),
      });
    });

    it('点が増えるたびに、新しい区間だけを返す', () => {
      const trace = new StrokeTrace('place', [{ x: 0.25, y: 0.75 }]);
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
      const trace = new StrokeTrace('scratch', [{ x: 0.5, y: 0.5 }]);
      trace.take();

      expect(trace.take()).toBeNull();
    });

    it('記録から描き直すときは、全区間をまとめて返す', () => {
      const trace = new StrokeTrace('scratch', [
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
    const trace = new StrokeTrace('place', [{ x: 0.5, y: 0.5 }]);

    expect(trace.append({ x: 0.5, y: 0.501 })).toBe(false);
    expect(trace.append({ x: 0.5, y: 0.51 })).toBe(true);
  });

  describe('へら', () => {
    it('動かずに離したら何も描かない', () => {
      const trace = new StrokeTrace('knife', [{ x: 0.5, y: 0.5 }]);

      expect(trace.take()).toBeNull();
      expect(trace.started).toBe(false);
    });

    it('なぞり始めに点は打たず、動いた区間から描く', () => {
      const trace = new StrokeTrace('knife', [{ x: 0.5, y: 0.5 }]);
      trace.append({ x: 0.5, y: 0.53125 });

      const batch = trace.take();

      expect(batch).toStrictEqual({
        first: true,
        count: 1,
        segments: new Float32Array([0.5, 0.5, 0.5, 0.53125, 0]),
      });
      expect(trace.started).toBe(true);
    });
  });
});
