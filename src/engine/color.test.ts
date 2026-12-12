import { describe, expect, it } from 'vite-plus/test';

import { hexToRgb } from './color';

describe('hexToRgb', () => {
  it('hex を 0..1 の RGB に変換する', () => {
    expect(hexToRgb('#ff0000')).toStrictEqual({ r: 1, g: 0, b: 0 });
    expect(hexToRgb('#00ff00')).toStrictEqual({ r: 0, g: 1, b: 0 });
    expect(hexToRgb('#0000ff')).toStrictEqual({ r: 0, g: 0, b: 1 });
  });

  it('中間色も変換できる', () => {
    const rgb = hexToRgb('#807f40');
    expect(rgb.r).toBeCloseTo(128 / 255, 5);
    expect(rgb.g).toBeCloseTo(127 / 255, 5);
    expect(rgb.b).toBeCloseTo(64 / 255, 5);
  });
});
