import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useDisposeAll } from '../hooks/useDispose';
import { starLUT } from '../lib/starLUT';
import vertexShader from '../shaders/sun.vert.glsl';
import fragmentShader from '../shaders/sun.frag.glsl';

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);

  const geometry = useMemo(() => new THREE.SphereGeometry(SUN_DATA.radius, 48, 48), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          starColor: { value: new THREE.Color(1.0, 0.72, 0.075) }, // warm yellow-orange
          time: { value: 0 },
          lut: { value: starLUT },
        },
        vertexShader,
        fragmentShader,
      }),
    [],
  );

  useDisposeAll([geometry, material]);

  useFrame((_, dt) => {
    const mat = meshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (mat) mat.uniforms.time.value += dt;
  });

  return (
    <group>
      {/* Sun lighting for planets */}
      <pointLight color="#FDB813" intensity={500} distance={600} decay={1.2} />
      <pointLight color="#ff8800" intensity={100} distance={400} decay={1.5} />

      {/* Procedural star mesh */}
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  );
}
