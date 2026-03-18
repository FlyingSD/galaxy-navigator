/**
 * Convert B-V color index to RGB values.
 * Adapted from three-starmap/src/helper/colorIndex.mjs
 * Based on: https://stackoverflow.com/questions/21977786/star-b-v-color-index-to-apparent-rgb-color
 */
export function bvToRgb(bv: number): [number, number, number] {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

  // t to xyY
  let x = 0;
  let y = 0;

  if (t >= 1667 && t <= 4000) {
    x =
      (-0.2661239 * 1e9) / (t * t * t) +
      (-0.234358 * 1e6) / (t * t) +
      (0.8776956 * 1e3) / t +
      0.17991;
  } else if (t > 4000) {
    x =
      (-3.0258469 * 1e9) / (t * t * t) +
      (2.1070379 * 1e6) / (t * t) +
      (0.2226347 * 1e3) / t +
      0.24039;
  }

  if (t >= 1667 && t <= 2222) {
    y = -1.1063814 * x * x * x - 1.3481102 * x * x + 2.18555832 * x - 0.20219683;
  } else if (t > 2222 && t <= 4000) {
    y = -0.9549476 * x * x * x - 1.37418593 * x * x + 2.09137015 * x - 0.16748867;
  } else if (t > 4000) {
    y = 3.081758 * x * x * x - 5.8733867 * x * x + 3.75112997 * x - 0.37001483;
  }

  // xyY to XYZ (Y = 1)
  const Y = 1.0;
  const X = y === 0 ? 0 : (x * Y) / y;
  const Z = y === 0 ? 0 : ((1 - x - y) * Y) / y;

  // XYZ to linear RGB
  const r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  const g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  const b = 0.0557 * X - 0.204 * Y + 1.057 * Z;

  // Linear RGB to sRGB (correct gamma: 1/2.4, not 1/0.5)
  const toSrgb = (v: number) => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  const R = toSrgb(Math.max(0, r));
  const G = toSrgb(Math.max(0, g));
  const B = toSrgb(Math.max(0, b));

  // Normalize so max channel = 1.0 (preserve hue, prevent clipping)
  const mx = Math.max(R, G, B, 0.001);
  return [R / mx, G / mx, B / mx];
}
