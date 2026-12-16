export const TOOLS = ['place', 'knife', 'scratch'] as const;
export type Tool = (typeof TOOLS)[number];

export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];

/** キャンバス上の位置。左上を原点に、一辺を 1 とする */
export type Point = { x: number; y: number };

export type StrokeStyle =
  | { tool: 'place'; size: Size; color: string }
  | { tool: 'knife'; size: Size }
  | { tool: 'scratch'; size: Size; dark: string; light: string };

export type Stroke = StrokeStyle & {
  seed: number;
  points: [Point, ...Point[]];
};

/**
 * 道具の半径（キャンバスの一辺を 1 とする）。
 * ひっかきは、溝と両脇に盛り上がる絵の具を合わせた幅の半分。
 */
export const STROKE_RADIUS = {
  place: { small: 0.022, medium: 0.045, large: 0.08 },
  knife: { small: 0.03, medium: 0.06, large: 0.1 },
  scratch: { small: 0.007, medium: 0.012, large: 0.02 },
} as const satisfies Record<Tool, Record<Size, number>>;

/** へらが絵の具を運べる距離（半径の何倍か） */
export const KNIFE_REACH = 7;
