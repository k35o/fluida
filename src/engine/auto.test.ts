import { describe, expect, it } from 'vite-plus/test';

import { generateAuto } from './auto';
import { DEFAULT_PALETTE } from './palettes';
import { shapeExtent } from './shape';

const STORY = shapeExtent('story');

describe('generateAuto', () => {
  it('同じ種からは同じ絵ができる', () => {
    expect(generateAuto(DEFAULT_PALETTE, STORY, 7)).toStrictEqual(
      generateAuto(DEFAULT_PALETTE, STORY, 7),
    );
  });

  it('種が違えば違う絵になる', () => {
    expect(generateAuto(DEFAULT_PALETTE, STORY, 7)).not.toStrictEqual(
      generateAuto(DEFAULT_PALETTE, STORY, 8),
    );
  });

  it('のせる、へら、ひっかきを、この順で重ねる', () => {
    const tools = generateAuto(DEFAULT_PALETTE, STORY, 7).map(
      (stroke) => stroke.tool,
    );

    expect(tools[0]).toBe('place');
    expect(tools.indexOf('knife')).toBeGreaterThan(0);
    expect(tools.at(-1)).toBe('scratch');
  });

  it('のせる色はえのぐ4色とさし色だけで、さし色は1か所に置く', () => {
    const colors = generateAuto(DEFAULT_PALETTE, STORY, 7)
      .filter((stroke) => stroke.tool === 'place')
      .map((stroke) => stroke.color);

    expect(
      new Set(colors).isSubsetOf(
        new Set([...DEFAULT_PALETTE.paints, DEFAULT_PALETTE.accent]),
      ),
    ).toBe(true);
    expect(colors.filter((color) => color === '#e0a526')).toHaveLength(3);
  });

  it('ひっかきは、えのぐばこのいちばん暗い色と明るい色で引く', () => {
    const scratches = generateAuto(DEFAULT_PALETTE, STORY, 7)
      .filter((stroke) => stroke.tool === 'scratch')
      .map((stroke) => ({ dark: stroke.dark, light: stroke.light }));

    expect(scratches).toStrictEqual([
      { dark: '#0f3a64', light: '#f4f1ea' },
      { dark: '#0f3a64', light: '#f4f1ea' },
      { dark: '#0f3a64', light: '#f4f1ea' },
    ]);
  });
});
