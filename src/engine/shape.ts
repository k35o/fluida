export const SHAPES = ['square', 'portrait', 'story', 'landscape'] as const;
export type Shape = (typeof SHAPES)[number];

/** 絵の長い辺のピクセル数 */
export const LONG_EDGE_PIXELS = 2048;

const RATIO = {
  square: { width: 1, height: 1 },
  portrait: { width: 4, height: 5 },
  story: { width: 9, height: 16 },
  landscape: { width: 3, height: 2 },
} as const satisfies Record<Shape, { width: number; height: number }>;

export type Extent = { width: number; height: number };

/**
 * 絵の広さ。長い辺を 1 とし、ピクセルの境目に合わせて丸めてある。
 * ひと筆の点は、この広さの中の位置で記録する。
 */
export function shapeExtent(shape: Shape): Extent {
  const { width, height } = RATIO[shape];
  const long = Math.max(width, height);
  return {
    width: Math.round((LONG_EDGE_PIXELS * width) / long) / LONG_EDGE_PIXELS,
    height: Math.round((LONG_EDGE_PIXELS * height) / long) / LONG_EDGE_PIXELS,
  };
}
