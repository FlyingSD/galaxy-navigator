import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { stars, STAR_COUNT, PARSEC_TO_UNIT } from '../core/starPositions';
import { galaxyUniforms } from '../core/galaxyRefs';
import { getRgbFromTemperature } from '../lib/specrend';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

// Stars at real 3D proportional positions (from starPositions.ts).
// Inside WorldGroup — flying toward stars creates natural parallax.
// No sphere projection — stars are scattered in 3D space.

// B-V color index → effective temperature (Ballesteros 2012 formula)
function bvToTemperature(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

export function Starfield() {
  const geometry = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    const absMags = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i++) {
      const star = stars[i];

      positions[i * 3] = star.x;
      positions[i * 3 + 1] = star.y;
      positions[i * 3 + 2] = star.z;
      absMags[i] = star.absMag;

      const temp = bvToTemperature(star.bv);
      const [r, g, b] = getRgbFromTemperature(temp);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('absMag', new THREE.BufferAttribute(absMags, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Explicit bounding sphere — camera is always inside it, prevents frustum cull
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 250_000);

    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          u_opacity: galaxyUniforms.starOpacity,
          u_parsecToUnit: { value: PARSEC_TO_UNIT },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <points geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />;
}
