import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';
import { VISIBLE_CONSTELLATIONS } from '../data/constellationNames';

// Match Starfield skybox radius — camera at origin via floating origin
const LINE_RADIUS = 4500;

// Build HR → direction projected onto sphere (preserves 2D sky pattern)
const hrToLinePos = new Map<number, [number, number, number]>();
for (const star of stars) {
  if (star.hr > 0) {
    const len = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
    if (len > 0.01) {
      const scale = LINE_RADIUS / len;
      hrToLinePos.set(star.hr, [star.x * scale, star.y * scale, star.z * scale]);
    }
  }
}

/** Constellation lines — subtle overlay, always visible from solar system */
export function ConstellationLines() {
  const geometry = useMemo(() => {
    const vertices: number[] = [];

    for (const [abbr, constellation] of Object.entries(constelations)) {
      const base = abbr.replace(/[12]$/, '');
      if (!VISIBLE_CONSTELLATIONS.has(abbr) && !VISIBLE_CONSTELLATIONS.has(base)) continue;

      const { stars: hrs } = constellation;
      for (let i = 0; i < hrs.length - 1; i++) {
        const a = hrToLinePos.get(hrs[i]);
        const b = hrToLinePos.get(hrs[i + 1]);
        if (a && b) {
          vertices.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: 0x5588cc,
        transparent: true,
        opacity: 0.45,
        depthTest: false,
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

  return <lineSegments geometry={geometry} material={material} renderOrder={-1} />;
}
