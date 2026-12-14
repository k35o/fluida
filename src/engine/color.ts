export type RGB = {
  r: number;
  g: number;
  b: number;
};

/** '#rrggbb' を 0..1 の RGB に変換する */
export function hexToRgb(hex: string): RGB {
  const value = Number.parseInt(hex.slice(1), 16);
  return {
    r: ((value >> 16) & 0xff) / 255,
    g: ((value >> 8) & 0xff) / 255,
    b: (value & 0xff) / 255,
  };
}
