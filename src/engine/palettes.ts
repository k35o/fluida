import { hexToRgb } from './color';

export type Paints = readonly [string, string, string, string];

/**
 * えのぐばこ。紙の色と、面を塗るえのぐ4色と、少しだけ置くさし色の組。
 * paints の並びは「じゅんばん」でめぐる順で、隣り合う色の明暗が離れるように並べる。
 */
export type Palette = {
  id: string;
  name: string;
  description: string;
  paper: string;
  paints: Paints;
  accent: string;
};

/** えのぐばこのうち、じぶんいろで選べる色 */
export type PaletteColors = Pick<Palette, 'paper' | 'paints' | 'accent'>;

/** 置く色の選び方。'auto' はえのぐ4色を順にめぐる。数はえのぐの番号 */
export type InkChoice = 'auto' | 'accent' | 'paper' | PaintIndex;

export const PAINT_INDICES = [0, 1, 2, 3] as const;
export type PaintIndex = (typeof PAINT_INDICES)[number];

const UMI: Palette = {
  id: 'ocean',
  name: 'うみ',
  description: '深い海とあさぎに、金をひとさし',
  paper: '#e9eef0',
  paints: ['#0f3a64', '#5fc4c6', '#13869d', '#f4f1ea'],
  accent: '#e0a526',
};

const MORI: Palette = {
  id: 'forest',
  name: 'もり',
  description: '森のみどりに、さんごの赤',
  paper: '#ecefe8',
  paints: ['#16453a', '#a5c9a1', '#3f8d66', '#f2efe4'],
  accent: '#e2674a',
};

const TSUKIYO: Palette = {
  id: 'marble',
  name: 'つきよ',
  description: '墨と白に、金をひとすじ',
  paper: '#efede8',
  paints: ['#1f1f24', '#b9b8bd', '#3a3a44', '#fbfaf7'],
  accent: '#d2a72e',
};

const YUYAKE: Palette = {
  id: 'sunset',
  name: 'ゆうやけ',
  description: 'あかねとこはくに、宵の藍',
  paper: '#f6efe6',
  paints: ['#933b67', '#f9e3c8', '#d94f5c', '#ef7d3b'],
  accent: '#2f4a7a',
};

const SORA: Palette = {
  id: 'sky',
  name: 'そら',
  description: 'はれた空と雲に、朱をひとさし',
  paper: '#f1f5f8',
  paints: ['#2f6bb0', '#ffffff', '#5e7fa6', '#8ec9e8'],
  accent: '#e85d4a',
};

const SAKURA: Palette = {
  id: 'sakura',
  name: 'さくら',
  description: '桃いろと、わかばの緑',
  paper: '#f8f1f1',
  paints: ['#5d3a47', '#f3a7b9', '#b8476a', '#fff8f6'],
  accent: '#7fa86a',
};

const SUMIRE: Palette = {
  id: 'berry',
  name: 'すみれ',
  description: '熟した紫に、たまごの黄',
  paper: '#f3eff4',
  paints: ['#2b1a40', '#f0d3e6', '#8e3d87', '#43285e'],
  accent: '#e9b949',
};

const TSUCHI: Palette = {
  id: 'terracotta',
  name: 'つち',
  description: 'あたたかな土に、青磁のみどり',
  paper: '#f5efe6',
  paints: ['#714434', '#e3c6a0', '#a8502f', '#cf8347'],
  accent: '#3e6b6e',
};

export const PALETTES: readonly Palette[] = [
  UMI,
  MORI,
  TSUKIYO,
  YUYAKE,
  SORA,
  SAKURA,
  SUMIRE,
  TSUCHI,
];

export const DEFAULT_PALETTE: Palette = UMI;

export function findPalette(id: string): Palette {
  return PALETTES.find((palette) => palette.id === id) ?? DEFAULT_PALETTE;
}

/** index 番目のえのぐを color に差し替えた4色 */
export function withPaint(
  paints: Paints,
  index: PaintIndex,
  color: string,
): Paints {
  const [a, b, c, d] = paints;
  return [
    index === 0 ? color : a,
    index === 1 ? color : b,
    index === 2 ? color : c,
    index === 3 ? color : d,
  ];
}

/** 選び方に当たる色。'auto' は cursor 番目のえのぐ（4色をめぐる） */
export function inkColor(
  palette: Palette,
  ink: InkChoice,
  cursor: number,
): string {
  if (typeof ink === 'number') return palette.paints[ink];
  switch (ink) {
    case 'auto': {
      return palette.paints[cursor % palette.paints.length] ?? palette.paper;
    }
    case 'accent': {
      return palette.accent;
    }
    case 'paper': {
      return palette.paper;
    }
    default: {
      const unexpected: never = ink;
      throw new Error(`未対応の色の選び方: ${String(unexpected)}`);
    }
  }
}

/** ひっかきの線に使う、紙とえのぐとさし色のうちいちばん暗い色と明るい色 */
export function contrastPair(palette: Palette): {
  dark: string;
  light: string;
} {
  const colors = [palette.paper, ...palette.paints, palette.accent];
  const byLuminance = colors.toSorted((a, b) => luminance(a) - luminance(b));
  return {
    dark: byLuminance[0] ?? palette.paper,
    light: byLuminance.at(-1) ?? palette.paper,
  };
}

function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
