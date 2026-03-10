import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useManagedTexture } from '../hooks/useTexture';

import bgVertexShader from '../shaders/background.vert.glsl';

// Scratch vector — reused every frame
const _camPos = new THREE.Vector3();

// Custom fragment shader for background sphere
const bgFragmentShader = /* glsl */ `
  uniform sampler2D u_map;
  uniform float u_opacity;
  uniform vec3 u_color;
  varying vec2 vUv;

  void main() {
    vec4 texColor = texture2D(u_map, vUv);
    // If texture not loaded yet, use fallback color
    vec3 color = mix(u_color, texColor.rgb, texColor.a);
    gl_FragColor = vec4(color, u_opacity);
  }
`;

export function MilkyWayBackground() {
  const meshRef = useRef<THREE.Mesh>(null);
  const texture = useManagedTexture('/textures/stars_1k.ktx2');

  const geometry = useMemo(() => new THREE.SphereGeometry(1800, 32, 16), []);

  // Fallback 1x1 transparent texture (until KTX2 loads)
  const fallbackTex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          u_map: { value: fallbackTex },
          u_opacity: { value: 1.0 },
          u_color: { value: new THREE.Color(0x0a0a1a) },
        },
        vertexShader: bgVertexShader,
        fragmentShader: bgFragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
      }),
    [fallbackTex],
  );

  // Apply texture when loaded — via ref to avoid ESLint hook-immutability
  useEffect(() => {
    if (texture && meshRef.current) {
      const mat = meshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.u_map.value = texture;
    }
  }, [texture]);

  // Follow camera position every frame
  useFrame(({ camera }) => {
    if (!meshRef.current) return;
    _camPos.copy(camera.position);
    meshRef.current.position.copy(_camPos);
  });

  // Dispose on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      fallbackTex.dispose();
    };
  }, [geometry, material, fallbackTex]);

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      renderOrder={-2}
      frustumCulled={false}
    />
  );
}
