import { describe, expect, it } from 'vite-plus/test';

import {
  contrastPair,
  DEFAULT_PALETTE,
  findPalette,
  inkColor,
  PALETTES,
  restorePalette,
  withPaint,
} from './palettes';
import type { Palette } from './palettes';

const HEX_COLOR = /^#[0-9a-f]{6}$/u;

const GRAYS: Palette = {
  id: 'custom',
  name: 'じぶんいろ',
  description: '',
  paper: '#101010',
  paints: ['#808080', '#c0c0c0', '#404040', '#606060'],
  accent: '#f0f0f0',
};

describe('PALETTES', () => {
  it('id が重複していない', () => {
    const ids = PALETTES.map((palette) => palette.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('紙とえのぐとさし色はすべて 6 桁の hex カラー', () => {
    for (const palette of PALETTES) {
      for (const color of [palette.paper, ...palette.paints, palette.accent]) {
        expect(color).toMatch(HEX_COLOR);
      }
    }
  });
});

describe('findPalette', () => {
  it('id からえのぐばこを引ける', () => {
    for (const palette of PALETTES) {
      expect(findPalette(palette.id)).toBe(palette);
    }
  });

  it('未知の id は既定のえのぐばこになる', () => {
    expect(findPalette('unknown')).toBe(DEFAULT_PALETTE);
  });
});

describe('inkColor', () => {
  it('じゅんばんは、えのぐ4色をめぐる', () => {
    expect(
      [0, 1, 2, 3, 4].map((cursor) => inkColor(GRAYS, 'auto', cursor)),
    ).toStrictEqual(['#808080', '#c0c0c0', '#404040', '#606060', '#808080']);
  });

  it('番号でえのぐを、名前でさし色と紙の色を選べる', () => {
    expect(inkColor(GRAYS, 2, 0)).toBe('#404040');
    expect(inkColor(GRAYS, 'accent', 0)).toBe('#f0f0f0');
    expect(inkColor(GRAYS, 'paper', 0)).toBe('#101010');
  });
});

describe('restorePalette', () => {
  it('既定のえのぐばこは名前を引き継ぎ、色は残したものを使う', () => {
    expect(restorePalette('forest', GRAYS)).toMatchObject({
      id: 'forest',
      name: 'もり',
      paper: '#101010',
      paints: ['#808080', '#c0c0c0', '#404040', '#606060'],
      accent: '#f0f0f0',
    });
  });

  it('知らない id は、じぶんいろになる', () => {
    expect(restorePalette('unknown', GRAYS)).toMatchObject({
      id: 'custom',
      name: 'じぶんいろ',
    });
  });
});

describe('withPaint', () => {
  it('選んだ番号のえのぐだけを差し替える', () => {
    expect(withPaint(GRAYS.paints, 1, '#ff0000')).toStrictEqual([
      '#808080',
      '#ff0000',
      '#404040',
      '#606060',
    ]);
  });
});

describe('contrastPair', () => {
  it('紙とえのぐとさし色のうち、いちばん暗い色と明るい色を選ぶ', () => {
    expect(contrastPair(DEFAULT_PALETTE)).toStrictEqual({
      dark: '#0f3a64',
      light: '#f4f1ea',
    });
  });

  it('紙やさし色も候補に入る', () => {
    expect(contrastPair(GRAYS)).toStrictEqual({
      dark: '#101010',
      light: '#f0f0f0',
    });
  });
});
