import { describe, expect, it } from 'vite-plus/test';

import { decodeArtwork, encodeArtwork } from './artwork';
import type { Artwork } from './artwork';
import { DEFAULT_PALETTE } from './palettes';

const ARTWORK: Artwork = {
  shape: 'story',
  palette: DEFAULT_PALETTE,
  strokes: [
    {
      tool: 'place',
      size: 'large',
      color: '#0f3a64',
      seed: 4_294_967_295,
      points: [
        { x: 0.1, y: 0.2 },
        { x: 0.3, y: 0.4 },
      ],
    },
    { tool: 'knife', size: 'small', seed: 0, points: [{ x: 0.5, y: 0.9 }] },
    {
      tool: 'scratch',
      size: 'medium',
      dark: '#0f3a64',
      light: '#f4f1ea',
      seed: 7,
      points: [{ x: 0.25, y: 0.5 }],
    },
  ],
};

function throughJson(artwork: Artwork): unknown {
  // ファイルに書く形を確かめたいので、structuredClone ではなく JSON を通す
  // oxlint-disable-next-line unicorn/prefer-structured-clone
  return JSON.parse(JSON.stringify(encodeArtwork(artwork)));
}

function withFirstStroke(fields: Record<string, unknown>): unknown {
  const data = encodeArtwork(ARTWORK);
  return { ...data, strokes: [{ ...data.strokes[0], ...fields }] };
}

describe('encodeArtwork と decodeArtwork', () => {
  it('JSON にして読み戻すと、同じ絵になる', () => {
    expect(decodeArtwork(throughJson(ARTWORK))).toStrictEqual(ARTWORK);
  });

  it('えのぐばこは id と色だけを残す', () => {
    expect(encodeArtwork(ARTWORK).palette).toStrictEqual({
      id: 'ocean',
      paper: '#e9eef0',
      paints: ['#0f3a64', '#5fc4c6', '#13869d', '#f4f1ea'],
      accent: '#e0a526',
    });
  });

  it('ひと筆の知らない値は捨てる', () => {
    const decoded = decodeArtwork(withFirstStroke({ extra: 'x' }));

    expect(decoded.strokes[0]).toStrictEqual(ARTWORK.strokes[0]);
  });

  it('版の違う値は読まない', () => {
    expect(() =>
      decodeArtwork({ ...encodeArtwork(ARTWORK), version: 2 }),
    ).toThrow('知らない版: 2');
  });

  it('知らない形の絵は読まない', () => {
    expect(() =>
      decodeArtwork({ ...encodeArtwork(ARTWORK), shape: 'circle' }),
    ).toThrow('知らない形: circle');
  });

  it('知らない道具のひと筆は読まない', () => {
    expect(() => decodeArtwork(withFirstStroke({ tool: 'brush' }))).toThrow(
      '知らない道具: brush',
    );
  });

  it('点のないひと筆は読まない', () => {
    expect(() => decodeArtwork(withFirstStroke({ points: [] }))).toThrow(
      '点がない',
    );
  });

  it('数でない点は読まない', () => {
    expect(() =>
      decodeArtwork(withFirstStroke({ points: [{ x: '0.1', y: 0.2 }] })),
    ).toThrow('点が読めない');
  });

  it('色でない色のひと筆は読まない', () => {
    expect(() => decodeArtwork(withFirstStroke({ color: 'red' }))).toThrow(
      '色が読めない: red',
    );
  });

  it('範囲の外の種は読まない', () => {
    expect(() => decodeArtwork(withFirstStroke({ seed: -1 }))).toThrow(
      '種が読めない: -1',
    );
  });
});
