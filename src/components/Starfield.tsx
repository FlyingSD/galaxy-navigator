import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { PARSEC_TO_UNIT, gpuPositions, gpuColors, gpuAbsMags } from '../core/starPositions';
import { galaxyUniforms } from '../core/galaxyRefs';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

// Load star particle sprite once at module level
const starTexture = new THREE.TextureLoader().load('/textures/starParticle.png');

export function Starfield() {
  // GPU arrays are pre-computed by the worker — zero BV→RGB math here
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(gpuPositions, 3));
    geo.setAttribute('absMag', new THREE.BufferAttribute(gpuAbsMags, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(gpuColors, 3));

    // Explicit bounding sphere — camera is always inside it, prevents frustum cull
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 250_000);

    return geo;
  }, []);

  // Star particle sprite material — uses starParticle.png for 4-ray star shape
  const spriteMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          u_opacity: galaxyUniforms.starOpacity,
          u_parsecToUnit: { value: PARSEC_TO_UNIT },
          u_starTexture: { value: starTexture },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      spriteMaterial.dispose();
    };
  }, [geometry, spriteMaterial]);

  return (
    <points geometry={geometry} material={spriteMaterial} renderOrder={-1} frustumCulled={false} />
  );
}
