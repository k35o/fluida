import { describe, expect, it } from 'vite-plus/test';

import { assistStage, mergeAssist } from './assist';
import type { AssistInput } from './assist';
import { DEFAULT_PALETTE } from './palettes';
import { shapeExtent } from './shape';
import type { Point, Stroke } from './stroke';
import type { Sketch } from './themes';

const SQUARE = shapeExtent('square');

function line(from: Point, to: Point): [Point, ...Point[]] {
  const points: [Point, ...Point[]] = [from];
  for (let i = 1; i <= 50; i++) {
    points.push({
      x: from.x + ((to.x - from.x) * i) / 50,
      y: from.y + ((to.y - from.y) * i) / 50,
    });
  }
  return points;
}

function placed(
  from: Point,
  to: Point,
  size: Stroke['size'] = 'large',
): Stroke {
  return {
    tool: 'place',
    size,
    color: DEFAULT_PALETTE.paints[0],
    seed: 1,
    points: line(from, to),
  };
}

function input(overrides: Partial<AssistInput>): AssistInput {
  return {
    stage: 'ground',
    mine: [],
    strokes: [],
    palette: DEFAULT_PALETTE,
    extent: SQUARE,
    sketch: null,
    seed: 7,
    ...overrides,
  };
}

function middleOf(stroke: Stroke | undefined): Point {
  if (!stroke) throw new Error('筆がない');
  const sum = stroke.points.reduce(
    (total, point) => ({ x: total.x + point.x, y: total.y + point.y }),
    { x: 0, y: 0 },
  );
  return { x: sum.x / stroke.points.length, y: sum.y / stroke.points.length };
}

function startOf(stroke: Stroke | undefined): Point {
  if (!stroke) throw new Error('筆がない');
  return stroke.points[0];
}

function span(stroke: Stroke): number {
  const first = stroke.points[0];
  const last = stroke.points.at(-1) ?? first;
  return Math.hypot(last.x - first.x, last.y - first.y);
}

function direction(stroke: Stroke): number {
  const first = stroke.points[0];
  const last = stroke.points.at(-1) ?? first;
  return Math.abs(Math.atan2(last.y - first.y, last.x - first.x));
}

const SKETCH: Sketch = {
  angle: Math.PI / 2,
  masses: [
    { x: 0.25, y: 0.7 },
    { x: 0.75, y: 0.3 },
  ],
  accent: { x: 0.2, y: 0.2 },
};

describe('assistStage', () => {
  it('同じ引数からは同じ筆の列ができる', () => {
    const mine = [placed({ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 })];

    expect(assistStage(input({ mine, strokes: mine }))).toStrictEqual(
      assistStage(input({ mine, strokes: mine })),
    );
  });

  describe('したぬり', () => {
    it('人が塗った所には帯を重ねない', () => {
      const mine = [
        placed({ x: -0.1, y: 0.1 }, { x: 1.1, y: 0.1 }),
        placed({ x: -0.1, y: 0.25 }, { x: 1.1, y: 0.25 }),
        placed({ x: -0.1, y: 0.4 }, { x: 1.1, y: 0.4 }),
      ];

      const bands = assistStage(input({ mine, strokes: mine })).filter(
        (stroke) => stroke.tool === 'place',
      );

      const centers = bands.map((stroke) => middleOf(stroke).y);
      expect(bands.length).toBeGreaterThan(0);
      expect(
        Math.min(...centers.map((y) => Math.abs(y - 0.25))),
      ).toBeGreaterThanOrEqual(0.17);
    });

    it('人が縦に塗れば、帯もへらも縦に引く', () => {
      const mine = [placed({ x: 0.3, y: -0.1 }, { x: 0.3, y: 1.1 })];

      const added = assistStage(input({ mine, strokes: mine }));

      expect(added.map((stroke) => direction(stroke) > 1.2)).not.toContain(
        false,
      );
    });

    it('塗りつぶしたあとは、へらでならす', () => {
      const tools = assistStage(input({})).map((stroke) => stroke.tool);

      expect(tools.at(-1)).toBe('knife');
      expect(tools.filter((tool) => tool === 'knife')).toHaveLength(4);
    });
  });

  describe('かたまり', () => {
    it('人が置いたかたまりを、へらで引きのばしてから同じ色を置き直す', () => {
      const mass = placed({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 }, 'medium');

      const added = assistStage(
        input({ stage: 'masses', mine: [mass], strokes: [mass] }),
      );

      expect(added.map((stroke) => stroke.tool)).toStrictEqual([
        'knife',
        'place',
      ]);
      const start = startOf(added[0]);
      expect(start.x).toBeCloseTo(0.5, 2);
      expect(start.y).toBeCloseTo(0.5, 2);
      const again = added.filter((stroke) => stroke.tool === 'place');
      expect(again.map((stroke) => stroke.color)).toStrictEqual([
        DEFAULT_PALETTE.paints[0],
      ]);
      const middle = middleOf(again[0]);
      expect(Math.hypot(middle.x - 0.5, middle.y - 0.5)).toBeLessThan(0.02);
    });

    it('かたまりは短く引きのばして、形を残す', () => {
      const knives = assistStage(input({ stage: 'masses' })).filter(
        (stroke) => stroke.tool === 'knife',
      );

      expect(Math.max(...knives.map(span))).toBeLessThanOrEqual(0.2);
    });

    it('人が描いていなければ、かたまりを3つ置く', () => {
      const added = assistStage(input({ stage: 'masses' }));

      expect(added.filter((stroke) => stroke.tool === 'knife')).toHaveLength(3);
    });
  });

  describe('さし色', () => {
    it('人が描いていなければ、かたまりにいちばん近い三分割の点に置く', () => {
      const mass = placed({ x: 0.7, y: 0.25 }, { x: 0.75, y: 0.25 }, 'medium');

      const accent = assistStage(
        input({ stage: 'accent', strokes: [mass] }),
      ).find((stroke) => stroke.tool === 'place');

      const middle = middleOf(accent);
      expect(middle.x).toBeGreaterThan(0.55);
      expect(middle.y).toBeLessThan(0.45);
    });
  });

  describe('ひっかき', () => {
    it('ひっかきの線は、えのぐばこのいちばん暗い色と明るい色で引く', () => {
      const added = assistStage(input({ stage: 'scratch' }));

      expect(
        added
          .filter((stroke) => stroke.tool === 'scratch')
          .map((stroke) => [stroke.dark, stroke.light]),
      ).toStrictEqual([
        ['#0f3a64', '#f4f1ea'],
        ['#0f3a64', '#f4f1ea'],
        ['#0f3a64', '#f4f1ea'],
      ]);
    });

    it('人がひっかいたら、その先に輪をひとつ足すだけにする', () => {
      const mine: Stroke[] = [
        {
          tool: 'scratch',
          size: 'small',
          dark: '#0f3a64',
          light: '#f4f1ea',
          seed: 1,
          points: line({ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.3 }),
        },
      ];

      const added = assistStage(
        input({ stage: 'scratch', mine, strokes: mine }),
      );

      expect(added).toHaveLength(1);
      const start = startOf(added[0]);
      expect(Math.hypot(start.x - 0.4, start.y - 0.3)).toBeLessThan(0.15);
    });
  });

  describe('お題の下絵', () => {
    it('人が塗っていなければ、下絵の向きに帯を引く', () => {
      const added = assistStage(input({ sketch: SKETCH }));

      expect(added.map((stroke) => direction(stroke) > 1.2)).not.toContain(
        false,
      );
    });

    it('人がかたまりを置いていなければ、下絵の位置に置く', () => {
      const masses = assistStage(input({ stage: 'masses', sketch: SKETCH }))
        .filter((stroke) => stroke.tool === 'knife')
        .map((stroke) => Math.round(startOf(stroke).x * 4) / 4);

      expect(masses).toStrictEqual([0.25, 0.75]);
    });

    it('人がさし色を置いていなければ、下絵の位置に置く', () => {
      const accent = assistStage(
        input({ stage: 'accent', sketch: SKETCH }),
      ).find((stroke) => stroke.tool === 'place');

      const middle = middleOf(accent);
      expect(Math.hypot(middle.x - 0.2, middle.y - 0.2)).toBeLessThan(0.05);
    });
  });
});

describe('mergeAssist', () => {
  const before = placed({ x: 0, y: 0.1 }, { x: 1, y: 0.1 });
  const mine = placed({ x: 0, y: 0.5 }, { x: 1, y: 0.5 });
  const added = placed({ x: 0, y: 0.4 }, { x: 1, y: 0.4 });

  it('したぬりのおてつだいは、人がこの段階で描いた筆の下に入れる', () => {
    expect(
      mergeAssist({
        stage: 'ground',
        strokes: [before, mine],
        since: 1,
        added: [added],
      }),
    ).toStrictEqual([before, added, mine]);
  });

  it('ほかの段階のおてつだいは、人の筆の上に重ねる', () => {
    expect(
      mergeAssist({
        stage: 'masses',
        strokes: [before, mine],
        since: 1,
        added: [added],
      }),
    ).toStrictEqual([before, mine, added]);
  });
});
