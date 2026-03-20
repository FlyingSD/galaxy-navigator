import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';
import { VISIBLE_CONSTELLATIONS, CONSTELLATION_SKY_RADIUS } from '../data/constellationNames';
import { worldOffset } from '../core/floatingOrigin';

// Build lookup: HR → real 3D position (proportional scale, direction preserved)
const hrToStar = new Map<number, { x: number; y: number; z: number }>();
for (const star of stars) {
  if (star.hr > 0) {
    hrToStar.set(star.hr, { x: star.x, y: star.y, z: star.z });
  }
}

// Pre-compute line segment pairs [HR_A, HR_B]
const segments: [number, number][] = [];
for (const [abbr, constellation] of Object.entries(constelations)) {
  const base = abbr.replace(/[12]$/, '');
  if (!VISIBLE_CONSTELLATIONS.has(abbr) && !VISIBLE_CONSTELLATIONS.has(base)) continue;
  const { stars: hrs } = constellation;
  for (let i = 0; i < hrs.length - 1; i++) {
    if (hrToStar.has(hrs[i]) && hrToStar.has(hrs[i + 1])) {
      segments.push([hrs[i], hrs[i + 1]]);
    }
  }
}

/**
 * Constellation lines — camera-projected onto a fixed-radius sky sphere.
 *
 * Rendered OUTSIDE WorldGroup → centered on camera (always at origin).
 * Each frame: direction from camera (worldOffset) to each real 3D star,
 * normalized to CONSTELLATION_SKY_RADIUS. Lines always overlay on stars,
 * no depth stretching, clean shape at normal flight distances.
 */
const linePositions = new Float32Array(segments.length * 6);
let _prevOx = NaN,
  _prevOy = NaN,
  _prevOz = NaN;

export function ConstellationLines() {
  const linesRef = useRef<THREE.LineSegments>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: 0x5588cc,
        transparent: true,
        opacity: 0.45,
        depthTest: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(() => {
    if (!linesRef.current) return;
    const ox = worldOffset.x,
      oy = worldOffset.y,
      oz = worldOffset.z;

    // Skip if camera hasn't moved (saves ~2-4ms/frame)
    const dx0 = ox - _prevOx,
      dy0 = oy - _prevOy,
      dz0 = oz - _prevOz;
    if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 < 0.0001) return;
    _prevOx = ox;
    _prevOy = oy;
    _prevOz = oz;

    for (let i = 0; i < segments.length; i++) {
      const [hrA, hrB] = segments[i];
      const a = hrToStar.get(hrA)!;
      const b = hrToStar.get(hrB)!;

      // Direction from camera to star A → project onto sky sphere
      let dx = a.x - ox,
        dy = a.y - oy,
        dz = a.z - oz;
      let len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      let s = len > 0.001 ? CONSTELLATION_SKY_RADIUS / len : 0;
      linePositions[i * 6] = dx * s;
      linePositions[i * 6 + 1] = dy * s;
      linePositions[i * 6 + 2] = dz * s;

      // Direction from camera to star B → project onto sky sphere
      dx = b.x - ox;
      dy = b.y - oy;
      dz = b.z - oz;
      len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      s = len > 0.001 ? CONSTELLATION_SKY_RADIUS / len : 0;
      linePositions[i * 6 + 3] = dx * s;
      linePositions[i * 6 + 4] = dy * s;
      linePositions[i * 6 + 5] = dz * s;
    }

    const posAttr = linesRef.current.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  });

  return (
    <lineSegments
      ref={linesRef}
      geometry={geometry}
      material={material}
      renderOrder={-1}
      frustumCulled={false}
    />
  );
}
