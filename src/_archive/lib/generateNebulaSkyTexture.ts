/**
 * Generate an equirectangular texture with all nebulae painted at their RA/Dec positions.
 * Used as a sky layer on an inverted sphere — like a Milky Way background but for nebulae.
 */
import * as THREE from 'three';
import { NEBULAE } from '../data/nebulae';

// Simple seeded hash
function hash(x: number, seed: number): number {
  const n = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash(ix + iy * 57, seed);
  const n10 = hash(ix + 1 + iy * 57, seed);
  const n01 = hash(ix + (iy + 1) * 57, seed);
  const n11 = hash(ix + 1 + (iy + 1) * 57, seed);
  return n00 + (n10 - n00) * sx + (n01 + (n11 - n01) * sx - (n00 + (n10 - n00) * sx)) * sy;
}

function fbm(x: number, y: number, seed: number, octaves: number): number {
  let value = 0,
    amp = 0.5,
    total = 0,
    freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise2D(x * freq, y * freq, seed + i * 13.37);
    total += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / total;
}

// Color per type
const TYPE_COLORS: Record<string, [number, number, number]> = {
  emission: [1.0, 0.8, 0.6],
  reflection: [0.7, 0.8, 1.0],
  dark: [0.15, 0.1, 0.08],
  planetary: [0.5, 1.0, 0.8],
  supernova_remnant: [1.0, 0.7, 0.5],
  cluster: [1.0, 0.95, 0.8],
  galaxy: [1.0, 0.9, 0.7],
};

/**
 * Generate equirectangular sky texture with nebulae.
 * Width x Height, typically 4096x2048.
 */
export function generateNebulaSkyTexture(width: number, height: number): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4);

  // Pre-compute nebula positions in UV space (equirectangular)
  const nebulaeUV = NEBULAE.filter((n) => n.type !== 'galaxy').map((n, idx) => {
    // RA hours → U (0..1), Dec degrees → V (0..1)
    const u = n.raHours / 24; // 0..1
    const v = 1 - (n.decDeg + 90) / 180; // 0..1 (north=0, south=1)
    // Angular size in UV coords — proportional to real angular diameter
    // Nearby small nebulae (planetary, dark) = tiny spots
    // Large emission nebulae = broader patches
    const realAngular = n.diameterPc / n.distancePc;
    const angularRad = Math.min(0.03, Math.max(0.004, realAngular * 0.8));
    const color2 = TYPE_COLORS[n.type] ?? [0.8, 0.8, 0.8];
    return { n, u, v, angularRad, color2, idx };
  });

  // Paint each pixel
  for (let py = 0; py < height; py++) {
    const v = py / height;
    for (let px = 0; px < width; px++) {
      const u = px / width;
      const i = (py * width + px) * 4;

      let r = 0,
        g = 0,
        b = 0;

      // Check each nebula
      for (const neb of nebulaeUV) {
        // Distance in UV space (wrap around for RA)
        let du = u - neb.u;
        if (du > 0.5) du -= 1;
        if (du < -0.5) du += 1;
        const dv = v - neb.v;

        // Aspect ratio correction (equirectangular stretches near poles)
        const decRad = (1 - v) * Math.PI - Math.PI / 2;
        const cosLat = Math.max(0.1, Math.cos(decRad));
        const dist = Math.sqrt((du / cosLat) * (du / cosLat) + dv * dv);

        if (dist > neb.angularRad * 1.5) continue; // skip if too far

        // Normalized distance (0 center, 1 edge)
        const nd = dist / neb.angularRad;
        if (nd > 1.5) continue;

        // Soft radial falloff — very gradual, no hard edges
        const falloff = Math.pow(Math.max(0, 1 - nd * nd), 3);

        // Noise structure
        const noiseU = u * 20 + neb.idx * 7.3;
        const noiseV = v * 20 + neb.idx * 3.1;
        const n1 = fbm(noiseU, noiseV, neb.idx * 1.37, 4);
        const n2 = fbm(noiseU * 3, noiseV * 3, neb.idx * 2.71, 3);
        const structure = n1 * 0.6 + n2 * 0.4;

        // Density — subtle, no hard gaps
        const density = Math.max(0, structure - 0.15) * 1.5 * falloff;

        // Color: mix nebula color with center glow
        const centerGlow = Math.exp(-nd * nd * 4);
        const mix = centerGlow;
        const cr = neb.n.color[0] * (1 - mix) + neb.color2[0] * mix;
        const cg = neb.n.color[1] * (1 - mix) + neb.color2[1] * mix;
        const cb = neb.n.color[2] * (1 - mix) + neb.color2[2] * mix;

        // Additive accumulation — boosted saturation
        const intensity = density * neb.n.brightness * 2.5;
        r += cr * intensity;
        g += cg * intensity;
        b += cb * intensity;
      }

      data[i] = Math.min(255, Math.floor(r * 255));
      data[i + 1] = Math.min(255, Math.floor(g * 255));
      data[i + 2] = Math.min(255, Math.floor(b * 255));
      data[i + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
