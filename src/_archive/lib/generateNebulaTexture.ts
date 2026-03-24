import * as THREE from 'three';

/**
 * Generate a procedural nebula texture on CPU (once, at load time).
 * Returns a DataTexture with soft cloudy structure.
 * Uses FBM noise + radial falloff for a nebula-like appearance.
 */

// Simple seeded hash
function hash(x: number, seed: number): number {
  const n = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// 2D value noise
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

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

// FBM (fractal brownian motion)
function fbm(x: number, y: number, seed: number, octaves: number): number {
  let value = 0;
  let amplitude = 0.5;
  let totalAmp = 0;
  let freq = 1;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise2D(x * freq, y * freq, seed + i * 13.37);
    totalAmp += amplitude;
    amplitude *= 0.5;
    freq *= 2;
  }
  return value / totalAmp;
}

export function generateNebulaTexture(
  size: number,
  seed: number,
  color: [number, number, number],
  color2: [number, number, number],
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // UV coordinates centered at 0,0
      const u = (x / size) * 2 - 1;
      const v = (y / size) * 2 - 1;
      const dist = Math.sqrt(u * u + v * v);

      // Radial falloff — soft edge
      const radial = Math.max(0, 1 - dist);
      const radialSmooth = radial * radial * (3 - 2 * radial); // smoothstep

      // Multiple noise layers for cloud structure
      const n1 = fbm(u * 3 + seed, v * 3 + seed * 0.7, seed, 5);
      const n2 = fbm(u * 6 + seed * 1.3, v * 6 - seed * 0.5, seed + 42, 4);
      const n3 = fbm(u * 12 + seed * 0.9, v * 12 + seed * 1.1, seed + 99, 3);

      // Combine: broad structure + medium detail + fine wisps
      let density = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;

      // Threshold for gaps (dark regions between gas filaments)
      density = Math.max(0, density - 0.25) * 2.0;
      density *= radialSmooth;

      // Central bright glow
      const centerGlow = Math.exp(-dist * dist * 4);

      // Mix colors: center bright, edges colored
      const mix = Math.min(1, centerGlow * 2 + density * 0.3);
      const r = color[0] * (1 - mix) + color2[0] * mix;
      const g = color[1] * (1 - mix) + color2[1] * mix;
      const b = color[2] * (1 - mix) + color2[2] * mix;

      const alpha = Math.min(1, (density * 0.8 + centerGlow * 0.4) * 1.5);

      const i = (y * size + x) * 4;
      data[i] = Math.min(255, Math.floor(r * alpha * 255));
      data[i + 1] = Math.min(255, Math.floor(g * alpha * 255));
      data[i + 2] = Math.min(255, Math.floor(b * alpha * 255));
      data[i + 3] = Math.min(255, Math.floor(alpha * 255));
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}
