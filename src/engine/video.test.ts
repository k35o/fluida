import { describe, expect, it } from 'vite-plus/test';

import { shapeExtent } from './shape';
import { pointsAt, VIDEO_FRAMES, videoSize } from './video';

describe('videoSize', () => {
  it('短い辺を 1080 ピクセルにし、偶数にそろえる', () => {
    expect(videoSize(shapeExtent('square'))).toStrictEqual({
      width: 1080,
      height: 1080,
    });
    expect(videoSize(shapeExtent('portrait'))).toStrictEqual({
      width: 1080,
      height: 1350,
    });
    expect(videoSize(shapeExtent('story'))).toStrictEqual({
      width: 1080,
      height: 1920,
    });
    expect(videoSize(shapeExtent('landscape'))).toStrictEqual({
      width: 1620,
      height: 1080,
    });
  });
});

describe('pointsAt', () => {
  it('動画は 15 秒ぶんのコマでできている', () => {
    expect(VIDEO_FRAMES).toBe(450);
  });

  it('描き進める点は、コマを追うごとに減らない', () => {
    const counts = Array.from({ length: VIDEO_FRAMES }, (_, frame) =>
      pointsAt(frame, 1000),
    );

    expect(counts.toSorted((a, b) => a - b)).toStrictEqual(counts);
  });

  it('最後の 2 秒は描き終えた絵を見せる', () => {
    expect(pointsAt(VIDEO_FRAMES - 61, 1000)).toBe(1000);
    expect(pointsAt(VIDEO_FRAMES - 62, 1000)).toBeLessThan(1000);
    expect(pointsAt(VIDEO_FRAMES - 1, 1000)).toBe(1000);
  });

  it('最初のコマから描きはじめる', () => {
    expect(pointsAt(0, 1000)).toBe(3);
  });
});
