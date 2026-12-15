import { isHexColor, parsePaletteColors, restorePalette } from './palettes';
import type { Palette, PaletteColors } from './palettes';
import { SHAPES } from './shape';
import type { Shape } from './shape';
import { SIZES, TOOLS } from './stroke';
import type { Point, Stroke } from './stroke';

/** 1枚の絵。描いたひと筆の記録と、その形とえのぐばこ */
export type Artwork = {
  shape: Shape;
  palette: Palette;
  strokes: readonly Stroke[];
};

const ARTWORK_VERSION = 1;

/** JSON にできる形の絵。ファイルへの書き出しと端末への保存に使う */
export type ArtworkData = {
  version: typeof ARTWORK_VERSION;
  shape: Shape;
  palette: { id: string } & PaletteColors;
  strokes: readonly Stroke[];
};

export function encodeArtwork(artwork: Artwork): ArtworkData {
  const { id, paper, paints, accent } = artwork.palette;
  return {
    version: ARTWORK_VERSION,
    shape: artwork.shape,
    palette: { id, paper, paints, accent },
    strokes: artwork.strokes,
  };
}

/** 外から来た値を絵として読む。絵として読めない値なら投げる */
export function decodeArtwork(value: unknown): Artwork {
  if (!isRecord(value)) throw new Error('絵がオブジェクトではない');
  if (value.version !== ARTWORK_VERSION) {
    throw new Error(`知らない版: ${String(value.version)}`);
  }
  const shape = SHAPES.find((candidate) => candidate === value.shape);
  if (!shape) throw new Error(`知らない形: ${String(value.shape)}`);
  if (!isRecord(value.palette) || typeof value.palette.id !== 'string') {
    throw new Error('えのぐばこが読めない');
  }
  const colors = parsePaletteColors(value.palette);
  if (!colors) throw new Error('えのぐばこの色が読めない');
  if (!Array.isArray(value.strokes)) {
    throw new TypeError('ひと筆の並びが配列ではない');
  }
  const strokes: readonly unknown[] = value.strokes;
  return {
    shape,
    palette: restorePalette(value.palette.id, colors),
    strokes: strokes.map(decodeStroke),
  };
}

function decodeStroke(value: unknown): Stroke {
  if (!isRecord(value)) throw new Error('ひと筆がオブジェクトではない');
  const size = SIZES.find((candidate) => candidate === value.size);
  if (!size) throw new Error(`知らない大きさ: ${String(value.size)}`);
  const { seed } = value;
  if (
    typeof seed !== 'number' ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xff_ff_ff_ff
  ) {
    throw new Error(`種が読めない: ${String(seed)}`);
  }
  const points = decodePoints(value.points);
  const tool = TOOLS.find((candidate) => candidate === value.tool);
  switch (tool) {
    case 'place': {
      return { tool, size, color: hexColor(value.color), seed, points };
    }
    case 'knife': {
      return { tool, size, seed, points };
    }
    case 'scratch': {
      return {
        tool,
        size,
        dark: hexColor(value.dark),
        light: hexColor(value.light),
        seed,
        points,
      };
    }
    case undefined: {
      throw new Error(`知らない道具: ${String(value.tool)}`);
    }
    default: {
      const unexpected: never = tool;
      throw new Error(`未対応の道具: ${String(unexpected)}`);
    }
  }
}

function decodePoints(value: unknown): [Point, ...Point[]] {
  if (!Array.isArray(value)) throw new Error('点の並びが配列ではない');
  const items: readonly unknown[] = value;
  const [first, ...rest] = items.map(decodePoint);
  if (!first) throw new Error('点がない');
  return [first, ...rest];
}

function decodePoint(value: unknown): Point {
  if (
    !isRecord(value) ||
    typeof value.x !== 'number' ||
    typeof value.y !== 'number' ||
    !Number.isFinite(value.x) ||
    !Number.isFinite(value.y)
  ) {
    throw new Error('点が読めない');
  }
  return { x: value.x, y: value.y };
}

function hexColor(value: unknown): string {
  if (!isHexColor(value)) throw new Error(`色が読めない: ${String(value)}`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
