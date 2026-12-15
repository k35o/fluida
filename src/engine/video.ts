import type { Extent } from './shape';

/** 動画の 1 秒あたりのコマの数 */
export const FRAME_RATE = 30;
const DRAW_SECONDS = 13;
const HOLD_SECONDS = 2;
const SHORT_EDGE = 1080;

/** 動画のコマの数 */
export const VIDEO_FRAMES = (DRAW_SECONDS + HOLD_SECONDS) * FRAME_RATE;

const DRAW_FRAMES = DRAW_SECONDS * FRAME_RATE;

/** 短い辺を 1080 ピクセルにした、絵の形の動画の大きさ */
export function videoSize(extent: Extent): { width: number; height: number } {
  const short = Math.min(extent.width, extent.height);
  const even = (value: number) => Math.round(value / 2) * 2;
  return {
    width: even((SHORT_EDGE * extent.width) / short),
    height: even((SHORT_EDGE * extent.height) / short),
  };
}

/**
 * frame 番目のコマまでに描き終えておく点の数。
 * 描く時間に点を均等に割り振り、最後の 2 秒は描き終えた絵を見せる。
 */
export function pointsAt(frame: number, totalPoints: number): number {
  return Math.min(
    totalPoints,
    Math.round((totalPoints * (frame + 1)) / DRAW_FRAMES),
  );
}
