import { describe, expect, it } from 'vite-plus/test';

import { shapeExtent } from './shape';

describe('shapeExtent', () => {
  it('正方形は縦横とも 1', () => {
    expect(shapeExtent('square')).toStrictEqual({ width: 1, height: 1 });
  });

  it('縦長は高さを 1 にする', () => {
    expect(shapeExtent('story')).toStrictEqual({ width: 0.5625, height: 1 });
  });

  it('割り切れない辺はピクセルの境目に丸める', () => {
    expect(shapeExtent('landscape')).toStrictEqual({
      width: 1,
      height: 0.66650390625,
    });
  });
});
