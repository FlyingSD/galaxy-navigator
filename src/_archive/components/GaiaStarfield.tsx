import { useMemo, useEffect, useState } from 'react';
import * as THREE from 'three';
import { WORLD_SCALE } from '../core/scaleConstants';

const BYTES_PER_STAR = 20; // 5 × Float32: x, y, z, mag, bp_rp

/**
 * Downsample stride — take every Nth star from the binary.
 * 4.86M / 10 ≈ 486K stars. Enough for dense sky, fast to render.
 */
const STRIDE = 10;

/** Convert Gaia BP-RP color index to RGB */
function bpRpToRgb(bpRp: number): [number, number, number] {
  const t = Math.max(-0.5, Math.min(4.0, bpRp));

  if (t < 0.0) {
    return [0.7, 0.8, 1.0]; // Hot blue-white
  } else if (t < 0.5) {
    return [0.95, 0.95, 1.0]; // White
  } else if (t < 1.0) {
    const f = (t - 0.5) * 2;
    return [1.0, 0.95 - f * 0.1, 0.85 - f * 0.15]; // Yellow-white
  } else if (t < 2.0) {
    const f = t - 1.0;
    return [1.0, 0.85 - f * 0.25, 0.7 - f * 0.25]; // Orange
  } else {
    const f = Math.min((t - 2.0) / 2, 1);
    return [1.0, 0.55 - f * 0.15, 0.4 - f * 0.1]; // Red
  }
}

/** Convert magnitude to point size (brighter = bigger) */
function magToSize(mag: number): number {
  if (mag < 2) return 10 - mag * 2;
  if (mag < 6) return 5 - mag * 0.5;
  if (mag < 10) return 2.5 - mag * 0.15;
  return Math.max(0.8, 1.5 - mag * 0.05);
}

/**
 * Gaia DR3 starfield — loads binary star data and renders as Points.
 * Binary format: 20 bytes/star [x, y, z (parsecs), magnitude, bp_rp]
 * Downsampled at load time to ~500K stars for performance.
 * Uses simple PointsMaterial (no custom shader) for fast rendering.
 */
export function GaiaStarfield() {
  const [bufferData, setBufferData] = useState<{
    positions: Float32Array;
    sizes: Float32Array;
    colors: Float32Array;
    count: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch('/data/gaia_stars.bin')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buffer) => {
        if (cancelled) return;

        const totalStars = Math.floor(buffer.byteLength / BYTES_PER_STAR);
        const maxStars = Math.ceil(totalStars / STRIDE);
        const view = new DataView(buffer);

        const positions = new Float32Array(maxStars * 3);
        const sizes = new Float32Array(maxStars);
        const colors = new Float32Array(maxStars * 3);

        let valid = 0;

        for (let i = 0; i < totalStars; i += STRIDE) {
          const off = i * BYTES_PER_STAR;
          const rawX = view.getFloat32(off, true);
          const rawY = view.getFloat32(off + 4, true);
          const rawZ = view.getFloat32(off + 8, true);
          const mag = view.getFloat32(off + 12, true);
          const bpRp = view.getFloat32(off + 16, true);

          const realDist = Math.sqrt(rawX * rawX + rawY * rawY + rawZ * rawZ);
          if (realDist < 0.001) continue;

          const logDist = Math.log10(realDist + 1) * WORLD_SCALE;
          const scale = logDist / realDist;

          const vi = valid * 3;
          positions[vi] = rawX * scale;
          positions[vi + 1] = rawY * scale;
          positions[vi + 2] = rawZ * scale;

          sizes[valid] = magToSize(mag);

          const [r, g, b] = bpRpToRgb(bpRp);
          colors[vi] = r;
          colors[vi + 1] = g;
          colors[vi + 2] = b;

          valid++;
        }

        console.log(`Gaia: loaded ${valid} stars (from ${totalStars}, stride ${STRIDE})`);

        setBufferData({
          positions: positions.subarray(0, valid * 3),
          sizes: sizes.subarray(0, valid),
          colors: colors.subarray(0, valid * 3),
          count: valid,
        });
      })
      .catch((err) => {
        console.warn('Gaia starfield not available:', err.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const geometry = useMemo(() => {
    if (!bufferData) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(bufferData.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(bufferData.sizes, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(bufferData.colors, 3));
    return geo;
  }, [bufferData]);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 3.0,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  if (!geometry) return null;

  return <points geometry={geometry} material={material} />;
}
