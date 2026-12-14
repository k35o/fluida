import { describe, expect, it } from 'vite-plus/test';

import {
  contrastPair,
  DEFAULT_PALETTE,
  findPalette,
  PALETTES,
} from './palettes';

const HEX_COLOR = /^#[0-9a-f]{6}$/u;

describe('PALETTES', () => {
  it('id が重複していない', () => {
    const ids = PALETTES.map((palette) => palette.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('紙とインクはすべて 6 桁の hex カラー', () => {
    for (const palette of PALETTES) {
      expect(palette.paper).toMatch(HEX_COLOR);
      expect(palette.inks.length).toBeGreaterThanOrEqual(4);
      for (const ink of palette.inks) {
        expect(ink).toMatch(HEX_COLOR);
      }
    }
  });
});

describe('findPalette', () => {
  it('id からパレットを引ける', () => {
    for (const palette of PALETTES) {
      expect(findPalette(palette.id)).toBe(palette);
    }
  });

  it('未知の id は既定のパレットにフォールバックする', () => {
    expect(findPalette('unknown')).toBe(DEFAULT_PALETTE);
  });
});

describe('contrastPair', () => {
  it('紙とインクのうち、いちばん暗い色と明るい色を選ぶ', () => {
    expect(contrastPair(DEFAULT_PALETTE)).toStrictEqual({
      dark: '#0f3a64',
      light: '#ffffff',
    });
  });

  it('紙がいちばん暗ければ紙の色を選ぶ', () => {
    const palette = {
      id: 'custom',
      name: 'じぶんいろ',
      description: '',
      paper: '#101010',
      inks: ['#808080', '#f0f0f0', '#404040', '#c0c0c0', '#606060'],
    };

    expect(contrastPair(palette)).toStrictEqual({
      dark: '#101010',
      light: '#f0f0f0',
    });
  });
});
