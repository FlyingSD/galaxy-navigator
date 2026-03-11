import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { stars, STAR_COUNT } from '../core/starPositions';
import { galaxyUniforms } from '../core/galaxyRefs';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

function bvToRgb(bv: number): [number, number, number] {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  let r: number, g: number, b: number;
  if (t >= 6600) {
    r = 1;
    g = Math.max(0, Math.min(1, 0.39 * Math.log(t / 100 - 60) - 0.634));
    b = 1;
  } else {
    r = Math.max(0, Math.min(1, 1.29 * Math.log(t / 100) - 4.17));
    g = Math.max(0, Math.min(1, 0.39 * Math.log(t / 100) - 0.634));
    b = Math.max(0, Math.min(1, (t - 1000) / 5000));
  }
  return [Math.max(0.4, r), Math.max(0.4, g), Math.max(0.5, b)];
}

export function Starfield() {
  const geometry = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i++) {
      const star = stars[i];
      positions[i * 3] = star.x;
      positions[i * 3 + 1] = star.y;
      positions[i * 3 + 2] = star.z;
      sizes[i] = star.size;

      const [r, g, b] = bvToRgb(star.bv);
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

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <points geometry={geometry} material={material} />;
}
