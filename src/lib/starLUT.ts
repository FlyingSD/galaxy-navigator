// Procedural noise LUT texture for star plasma effect.
// 256×256 value noise with FBM — shared between Sun.tsx and StarDetail.tsx.
// Generated once at module level — zero GC in render.

import * as THREE from 'three';

function createStarLUT(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  // Seeded grid for value noise — deterministic via simple LCG
  const grid = new Float32Array(size * size);
  let seed = 12345;
  for (let i = 0; i < grid.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    grid[i] = seed / 0x7fffffff;
  }

  function sampleGrid(ix: number, iy: number): number {
    return grid[(iy & (size - 1)) * size + (ix & (size - 1))];
  }

  function valueNoise(fx: number, fy: number): number {
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = sampleGrid(ix, iy);
    const b = sampleGrid(ix + 1, iy);
    const c = sampleGrid(ix, iy + 1);
    const d = sampleGrid(ix + 1, iy + 1);
    return a * (1 - sx) * (1 - sy) + b * sx * (1 - sy) + c * (1 - sx) * sy + d * sx * sy;
  }

  // FBM with high contrast
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      v += valueNoise(x * 0.03, y * 0.03) * 0.4;
      v += valueNoise(x * 0.08, y * 0.08) * 0.3;
      v += valueNoise(x * 0.2, y * 0.2) * 0.2;
      v += valueNoise(x * 0.5, y * 0.5) * 0.1;

      v = v * 1.5 - 0.25;
      v = Math.max(0, Math.min(1, v));
      v = v * v;

      const byte = Math.floor(v * 255);
      const i = (y * size + x) * 4;
      data[i] = byte;
      data[i + 1] = byte;
      data[i + 2] = byte;
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const starLUT = createStarLUT();
