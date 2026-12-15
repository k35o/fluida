import { useState } from 'react';

import {
  customPalette,
  DEFAULT_PALETTE,
  parsePaletteColors,
} from '../engine/palettes';
import type { Palette, PaletteColors } from '../engine/palettes';

const STORAGE_KEY = 'fluida:custom-palette';
function loadStored(): PaletteColors | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsePaletteColors(parsed);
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

  const palette = customPalette(colors);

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
