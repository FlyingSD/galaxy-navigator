import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { visibleStars } from 'three-starmap/src/data/visibleStarsFormatted.js';
import { bvToRgb } from '../lib/starColors';
import { galaxyUniforms } from '../core/galaxyRefs';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

// Earth's axial tilt: 23.5° around Z axis
const EARTH_TILT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  (23.5 * Math.PI) / 180,
);

export function Starfield() {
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
          starMin: { value: 3.0 },
          starMax: { value: 16.0 },
          u_opacity: galaxyUniforms.starOpacity,
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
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

  return <points geometry={geometry} material={material} quaternion={EARTH_TILT} />;
}
