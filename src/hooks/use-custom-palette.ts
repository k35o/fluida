import { useState } from 'react';

import { DEFAULT_PALETTE } from '../engine/palettes';
import type { Paints, Palette, PaletteColors } from '../engine/palettes';

export const CUSTOM_PALETTE_ID = 'custom';

const STORAGE_KEY = 'fluida:custom-palette';
const HEX_COLOR = /^#[0-9a-f]{6}$/u;

function isColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

function parsePaints(value: unknown): Paints | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const items: readonly unknown[] = value;
  const [a, b, c, d] = items;
  if (!isColor(a) || !isColor(b) || !isColor(c) || !isColor(d)) return null;
  return [a, b, c, d];
}

function parseColors(value: unknown): PaletteColors | null {
  if (typeof value !== 'object' || value === null) return null;
  if (!('paper' in value) || !isColor(value.paper)) return null;
  if (!('accent' in value) || !isColor(value.accent)) return null;
  if (!('paints' in value)) return null;
  const paints = parsePaints(value.paints);
  if (!paints) return null;
  return { paper: value.paper, paints, accent: value.accent };
}

function loadStored(): PaletteColors | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return parseColors(parsed);
  } catch {
    return null;
  }
}

/**
 * じぶんでえらんだ色のえのぐばこ。localStorage に保存され、
 * リロードしても残る。
 */
export function useCustomPalette(): [Palette, (colors: PaletteColors) => void] {
  const [colors, setColors] = useState<PaletteColors>(
    () =>
      loadStored() ?? {
        paper: DEFAULT_PALETTE.paper,
        paints: DEFAULT_PALETTE.paints,
        accent: DEFAULT_PALETTE.accent,
      },
  );

  const palette: Palette = {
    id: CUSTOM_PALETTE_ID,
    name: 'じぶんいろ',
    description: 'じぶんでえらんだ色',
    ...colors,
  };

  const update = (next: PaletteColors) => {
    setColors(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 保存できない環境ではセッション中のみ有効
    }
  };

  return [palette, update];
}
