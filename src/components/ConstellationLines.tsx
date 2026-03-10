import { useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { visibleStars } from 'three-starmap/src/data/visibleStarsFormatted.js';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';

// Earth's axial tilt: 23.5° around Z axis (same as Starfield)
const EARTH_TILT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  (23.5 * Math.PI) / 180,
);

interface ConstellationLinesProps {
  zoomLevel: number;
}

/** Build constellation line geometry at a given radius scale */
function buildConstLineGeo(
  hrMap: Map<number, [number, number, number]>,
  scale: number,
): THREE.BufferGeometry {
  const vertices: number[] = [];

  for (const constellation of Object.values(constelations)) {
    const { stars } = constellation;
    for (let i = 0; i < stars.length - 1; i += 2) {
      const a = hrMap.get(stars[i]);
      const b = hrMap.get(stars[i + 1]);
      if (a && b) {
        vertices.push(
          a[0] * scale,
          a[1] * scale,
          a[2] * scale,
          b[0] * scale,
          b[1] * scale,
          b[2] * scale,
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  return geo;
}

export function ConstellationLines({ zoomLevel }: ConstellationLinesProps) {
  const lineRef = useRef<THREE.LineSegments>(null);

  // Build HR → position lookup once
  const hrMap = useMemo(() => {
    const map = new Map<number, [number, number, number]>();
    for (const star of visibleStars) {
      map.set(star.hr, [star.x, star.y, star.z]);
    }
    return map;
  }, []);

  // Two geometries: projected (r=200, L0) and spatial (r=150, L1)
  const { projectedGeo, spatialGeo } = useMemo(() => {
    return {
      projectedGeo: buildConstLineGeo(hrMap, 1.0),
      spatialGeo: buildConstLineGeo(hrMap, 0.75),
    };
  }, [hrMap]);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: 0xd1d9e6,
        opacity: 0.15,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  );

  // Swap geometry based on zoom level
  useEffect(() => {
    if (!lineRef.current) return;
    lineRef.current.geometry = zoomLevel === 0 ? projectedGeo : spatialGeo;
  }, [zoomLevel, projectedGeo, spatialGeo]);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      projectedGeo.dispose();
      spatialGeo.dispose();
      material.dispose();
    };
  }, [projectedGeo, spatialGeo, material]);

  return (
    <lineSegments
      ref={lineRef}
      geometry={projectedGeo}
      material={material}
      quaternion={EARTH_TILT}
    />
  );
}
