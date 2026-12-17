import { describe, expect, it } from 'vite-plus/test';

import { PALETTES } from './palettes';
import { themeAt, THEMES } from './themes';

describe('THEMES', () => {
  it('どのお題も、あるえのぐばこを使う', () => {
    const ids = new Set(PALETTES.map((palette) => palette.id));

    expect(
      THEMES.map((theme) => theme.paletteId).filter((id) => !ids.has(id)),
    ).toStrictEqual([]);
  });

  it('下絵の位置は、どれもキャンバスの内にある', () => {
    const spots = THEMES.flatMap((theme) => [
      ...theme.sketch.masses,
      theme.sketch.accent,
    ]);

    expect(Math.min(...spots.flatMap(({ x, y }) => [x, y]))).toBeGreaterThan(0);
    expect(Math.max(...spots.flatMap(({ x, y }) => [x, y]))).toBeLessThan(1);
  });

  it('お題の id は重ならない', () => {
    const ids = THEMES.map((theme) => theme.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('themeAt', () => {
  it('引き直しを重ねると、ひと回りして最初のお題に戻る', () => {
    expect(themeAt(THEMES.length)).toBe(THEMES[0]);
    expect(themeAt(-1)).toBe(THEMES.at(-1));
  });
});
