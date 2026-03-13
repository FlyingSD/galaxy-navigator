// Colour Rendering of Spectra — by John Walker (http://www.fourmilab.ch/)
// This program is in the public domain.
// TypeScript port by Barthélemy Paléologue (CosmosJourneyer, AGPLv3)
// Adapted for MilkyWay Galaxy Explorer

// CIE colour matching functions xBar, yBar, zBar for 380-780nm (every 5nm)
const CIE_MATCH: [number, number, number][] = [
  [0.0014, 0.0, 0.0065],
  [0.0022, 0.0001, 0.0105],
  [0.0042, 0.0001, 0.0201],
  [0.0076, 0.0002, 0.0362],
  [0.0143, 0.0004, 0.0679],
  [0.0232, 0.0006, 0.1102],
  [0.0435, 0.0012, 0.2074],
  [0.0776, 0.0022, 0.3713],
  [0.1344, 0.004, 0.6456],
  [0.2148, 0.0073, 1.0391],
  [0.2839, 0.0116, 1.3856],
  [0.3285, 0.0168, 1.623],
  [0.3483, 0.023, 1.7471],
  [0.3481, 0.0298, 1.7826],
  [0.3362, 0.038, 1.7721],
  [0.3187, 0.048, 1.7441],
  [0.2908, 0.06, 1.6692],
  [0.2511, 0.0739, 1.5281],
  [0.1954, 0.091, 1.2876],
  [0.1421, 0.1126, 1.0419],
  [0.0956, 0.139, 0.813],
  [0.058, 0.1693, 0.6162],
  [0.032, 0.208, 0.4652],
  [0.0147, 0.2586, 0.3533],
  [0.0049, 0.323, 0.272],
  [0.0024, 0.4073, 0.2123],
  [0.0093, 0.503, 0.1582],
  [0.0291, 0.6082, 0.1117],
  [0.0633, 0.71, 0.0782],
  [0.1096, 0.7932, 0.0573],
  [0.1655, 0.862, 0.0422],
  [0.2257, 0.9149, 0.0298],
  [0.2904, 0.954, 0.0203],
  [0.3597, 0.9803, 0.0134],
  [0.4334, 0.995, 0.0087],
  [0.5121, 1.0, 0.0057],
  [0.5945, 0.995, 0.0039],
  [0.6784, 0.9786, 0.0027],
  [0.7621, 0.952, 0.0021],
  [0.8425, 0.9154, 0.0018],
  [0.9163, 0.87, 0.0017],
  [0.9786, 0.8163, 0.0014],
  [1.0263, 0.757, 0.0011],
  [1.0567, 0.6949, 0.001],
  [1.0622, 0.631, 0.0008],
  [1.0456, 0.5668, 0.0006],
  [1.0026, 0.503, 0.0003],
  [0.9384, 0.4412, 0.0002],
  [0.8544, 0.381, 0.0002],
  [0.7514, 0.321, 0.0001],
  [0.6424, 0.265, 0.0],
  [0.5419, 0.217, 0.0],
  [0.4479, 0.175, 0.0],
  [0.3608, 0.1382, 0.0],
  [0.2835, 0.107, 0.0],
  [0.2187, 0.0816, 0.0],
  [0.1649, 0.061, 0.0],
  [0.1212, 0.0446, 0.0],
  [0.0874, 0.032, 0.0],
  [0.0636, 0.0232, 0.0],
  [0.0468, 0.017, 0.0],
  [0.0329, 0.0119, 0.0],
  [0.0227, 0.0082, 0.0],
  [0.0158, 0.0057, 0.0],
  [0.0114, 0.0041, 0.0],
  [0.0081, 0.0029, 0.0],
  [0.0058, 0.0021, 0.0],
  [0.0041, 0.0015, 0.0],
  [0.0029, 0.001, 0.0],
  [0.002, 0.0007, 0.0],
  [0.0014, 0.0005, 0.0],
  [0.001, 0.0004, 0.0],
  [0.0007, 0.0002, 0.0],
  [0.0005, 0.0002, 0.0],
  [0.0003, 0.0001, 0.0],
  [0.0002, 0.0001, 0.0],
  [0.0002, 0.0001, 0.0],
  [0.0001, 0.0, 0.0],
  [0.0001, 0.0, 0.0],
  [0.0001, 0.0, 0.0],
  [0.0, 0.0, 0.0],
];

// HDTV colour system (Rec. 709) with D65 white point
const HDTV = {
  xR: 0.67,
  yR: 0.33,
  xG: 0.21,
  yG: 0.71,
  xB: 0.15,
  yB: 0.06,
  xW: 0.3127,
  yW: 0.3291,
};

function xyzToRgb(xc: number, yc: number, zc: number): [number, number, number] {
  const { xR, yR, xG, yG, xB, yB, xW, yW } = HDTV;
  const zR = 1 - xR - yR,
    zG = 1 - xG - yG,
    zB = 1 - xB - yB,
    zW = 1 - xW - yW;

  let rx = yG * zB - yB * zG,
    ry = xB * zG - xG * zB,
    rz = xG * yB - xB * yG;
  let gx = yB * zR - yR * zB,
    gy = xR * zB - xB * zR,
    gz = xB * yR - xR * yB;
  let bx = yR * zG - yG * zR,
    by = xG * zR - xR * zG,
    bz = xR * yG - xG * yR;

  const rw = (rx * xW + ry * yW + rz * zW) / yW;
  const gw = (gx * xW + gy * yW + gz * zW) / yW;
  const bw = (bx * xW + by * yW + bz * zW) / yW;

  rx /= rw;
  ry /= rw;
  rz /= rw;
  gx /= gw;
  gy /= gw;
  gz /= gw;
  bx /= bw;
  by /= bw;
  bz /= bw;

  return [rx * xc + ry * yc + rz * zc, gx * xc + gy * yc + gz * zc, bx * xc + by * yc + bz * zc];
}

function constrainRgb(r: number, g: number, b: number): [number, number, number] {
  const w = -Math.min(0, r, g, b);
  return [r + w, g + w, b + w];
}

function normRgb(r: number, g: number, b: number): [number, number, number] {
  const m = Math.max(r, g, b) || 1;
  return [r / m, g / m, b / m];
}

// Pre-computed cache for common temperatures (1000K-40000K in 100K steps)
const temperatureCache = new Map<number, [number, number, number]>();

/**
 * Convert black body temperature (Kelvin) to normalized RGB.
 * Uses CIE 1931 colour matching functions with Planck radiation law.
 * More physically accurate than B-V approximation.
 */
export function getRgbFromTemperature(temperature: number): [number, number, number] {
  // Quantize to 100K for cache hits
  const key = Math.round(temperature / 100) * 100;
  const cached = temperatureCache.get(key);
  if (cached) return cached;

  let X = 0,
    Y = 0,
    Z = 0;
  for (let i = 0, lambda = 380; lambda < 780.1; i++, lambda += 5) {
    const wlm = lambda * 1e-9;
    const me = (3.74183e-16 * Math.pow(wlm, -5.0)) / (Math.exp(1.4388e-2 / (wlm * key)) - 1.0);
    const cie = CIE_MATCH[i];
    if (!cie) continue;
    X += me * cie[0];
    Y += me * cie[1];
    Z += me * cie[2];
  }
  const sum = X + Y + Z;
  if (sum === 0) return [1, 1, 1];

  let [r, g, b] = xyzToRgb(X / sum, Y / sum, Z / sum);
  [r, g, b] = constrainRgb(r, g, b);
  const result = normRgb(r, g, b);

  temperatureCache.set(key, result);
  return result;
}
