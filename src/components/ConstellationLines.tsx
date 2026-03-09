import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { visibleStars } from 'three-starmap/src/data/visibleStarsFormatted.js';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';

// Earth's axial tilt: 23.5° around Z axis (same as Starfield)
const EARTH_TILT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  (23.5 * Math.PI) / 180,
);

export function ConstellationLines() {
  // Build HR → position lookup and collect all line segments
  const { geometry, material } = useMemo(() => {
    // Map HR number → position
    const hrMap = new Map<number, [number, number, number]>();
    for (const star of visibleStars) {
      hrMap.set(star.hr, [star.x, star.y, star.z]);
    }

    // Collect all line segment vertices
    const vertices: number[] = [];

    for (const constellation of Object.values(constelations)) {
      const { stars } = constellation;
      // Stars array defines connected line strips: pairs of HR numbers
      for (let i = 0; i < stars.length - 1; i += 2) {
        const a = hrMap.get(stars[i]);
        const b = hrMap.get(stars[i + 1]);
        if (a && b) {
          vertices.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        }
      }
    }

    const positions = new Float32Array(vertices);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color: 0xd1d9e6,
      opacity: 0.6,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    return { geometry: geo, material: mat };
  }, []);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <lineSegments geometry={geometry} material={material} quaternion={EARTH_TILT} />;
}
