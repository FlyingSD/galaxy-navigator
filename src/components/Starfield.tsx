import { useMemo, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { visibleStars } from 'three-starmap/src/data/visibleStarsFormatted.js';
import { bvToRgb } from '../lib/starColors';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

// Earth's axial tilt: 23.5° around Z axis
const EARTH_TILT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  (23.5 * Math.PI) / 180,
);

export function Starfield() {
  const geometryRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const count = visibleStars.length;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const star = visibleStars[i];
      positions[i * 3] = star.x;
      positions[i * 3 + 1] = star.y;
      positions[i * 3 + 2] = star.z;
      sizes[i] = star.mag;

      const [r, g, b] = bvToRgb(star.ci);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          attenuation: { value: false },
          starMin: { value: 0.5 },
          starMax: { value: 5.0 },
          starFadeDactor: { value: 0.0 },
          starMinBrightnes: { value: 6.5 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  );

  // Dispose on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return (
    <points
      ref={(mesh) => {
        if (mesh) {
          geometryRef.current = mesh.geometry as THREE.BufferGeometry;
          materialRef.current = mesh.material as THREE.ShaderMaterial;
        }
      }}
      geometry={geometry}
      material={material}
      quaternion={EARTH_TILT}
    />
  );
}
