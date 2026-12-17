import type { Shape } from './shape';
import type { Point } from './stroke';

/**
 * 構図の下絵。位置はキャンバスの幅と高さをそれぞれ 1 とした割合で持つ。
 * angle は、したぬりの帯を引く向き（ラジアン、右向きが 0、下向きが正）
 */
export type Sketch = {
  angle: number;
  masses: readonly Point[];
  accent: Point;
};

/** 描くお題。言葉と、それに合うえのぐばこ、かたち、構図の下絵の組 */
export type Theme = {
  id: string;
  title: string;
  paletteId: string;
  shape: Shape;
  sketch: Sketch;
};

export const THEMES: readonly [Theme, ...Theme[]] = [
  {
    id: 'harbor-after-rain',
    title: '雨上がりの港',
    paletteId: 'ocean',
    shape: 'landscape',
    sketch: {
      angle: 0,
      masses: [
        { x: 0.28, y: 0.62 },
        { x: 0.62, y: 0.58 },
      ],
      accent: { x: 0.68, y: 0.34 },
    },
  },
  {
    id: 'shore',
    title: '波打ちぎわ',
    paletteId: 'sky',
    shape: 'portrait',
    sketch: {
      angle: -0.35,
      masses: [{ x: 0.4, y: 0.66 }],
      accent: { x: 0.34, y: 0.32 },
    },
  },
  {
    id: 'deep-forest',
    title: '森のおく',
    paletteId: 'forest',
    shape: 'story',
    sketch: {
      angle: 1.4,
      masses: [
        { x: 0.32, y: 0.4 },
        { x: 0.66, y: 0.7 },
      ],
      accent: { x: 0.36, y: 0.68 },
    },
  },
  {
    id: 'moonrise',
    title: '月の出',
    paletteId: 'marble',
    shape: 'square',
    sketch: {
      angle: 0.08,
      masses: [{ x: 0.5, y: 0.72 }],
      accent: { x: 0.66, y: 0.3 },
    },
  },
  {
    id: 'sunset-slope',
    title: '夕焼けの坂道',
    paletteId: 'sunset',
    shape: 'landscape',
    sketch: {
      angle: -0.3,
      masses: [
        { x: 0.3, y: 0.7 },
        { x: 0.7, y: 0.42 },
      ],
      accent: { x: 0.34, y: 0.3 },
    },
  },
  {
    id: 'spring-window',
    title: '春の窓辺',
    paletteId: 'sakura',
    shape: 'portrait',
    sketch: {
      angle: 1.57,
      masses: [
        { x: 0.66, y: 0.34 },
        { x: 0.34, y: 0.66 },
      ],
      accent: { x: 0.66, y: 0.68 },
    },
  },
  {
    id: 'violet-garden',
    title: 'すみれの庭',
    paletteId: 'berry',
    shape: 'square',
    sketch: {
      angle: 0.45,
      masses: [
        { x: 0.34, y: 0.36 },
        { x: 0.64, y: 0.64 },
      ],
      accent: { x: 0.68, y: 0.32 },
    },
  },
  {
    id: 'autumn-field',
    title: '秋の畑',
    paletteId: 'terracotta',
    shape: 'landscape',
    sketch: {
      angle: 0.12,
      masses: [
        { x: 0.22, y: 0.7 },
        { x: 0.5, y: 0.66 },
        { x: 0.78, y: 0.72 },
      ],
      accent: { x: 0.34, y: 0.3 },
    },
  },
  {
    id: 'waterfall',
    title: '山の滝',
    paletteId: 'forest',
    shape: 'story',
    sketch: {
      angle: 1.5,
      masses: [{ x: 0.5, y: 0.5 }],
      accent: { x: 0.36, y: 0.82 },
    },
  },
  {
    id: 'misty-morning',
    title: '霧の朝',
    paletteId: 'sky',
    shape: 'landscape',
    sketch: {
      angle: 0.04,
      masses: [{ x: 0.66, y: 0.6 }],
      accent: { x: 0.3, y: 0.66 },
    },
  },
  {
    id: 'bonfire',
    title: 'たき火の夜',
    paletteId: 'sunset',
    shape: 'portrait',
    sketch: {
      angle: -1.45,
      masses: [{ x: 0.5, y: 0.66 }],
      accent: { x: 0.52, y: 0.5 },
    },
  },
  {
    id: 'end-of-summer',
    title: '夏の終わり',
    paletteId: 'ocean',
    shape: 'square',
    sketch: {
      angle: -0.55,
      masses: [
        { x: 0.3, y: 0.34 },
        { x: 0.7, y: 0.7 },
      ],
      accent: { x: 0.66, y: 0.32 },
    },
  },
];

/** index 番目のお題。範囲の外なら、ひと回りした先のお題 */
export function themeAt(index: number): Theme {
  const wrapped =
    ((Math.trunc(index) % THEMES.length) + THEMES.length) % THEMES.length;
  return THEMES[wrapped] ?? THEMES[0];
}
