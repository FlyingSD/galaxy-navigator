import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { stars, STAR_COUNT } from '../core/starPositions';
import { galaxyUniforms } from '../core/galaxyRefs';
import { getRgbFromTemperature } from '../lib/specrend';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

// Stars projected onto a celestial sphere — acts as skybox
// Camera is always at (0,0,0) via floating origin, so no need to follow
const SKY_RADIUS = 4500;

// B-V color index → effective temperature (Ballesteros 2012 formula)
function bvToTemperature(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

export function Starfield() {
  const geometry = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i++) {
      const star = stars[i];

      // Normalize direction and project onto celestial sphere
      const dist = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
      const invDist = dist > 0.001 ? SKY_RADIUS / dist : 0;
      positions[i * 3] = star.x * invDist;
      positions[i * 3 + 1] = star.y * invDist;
      positions[i * 3 + 2] = star.z * invDist;
      sizes[i] = star.size;

      const temp = bvToTemperature(star.bv);
      const [r, g, b] = getRgbFromTemperature(temp);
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

  return <points geometry={geometry} material={material} renderOrder={-1} />;
}
