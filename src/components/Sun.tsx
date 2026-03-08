import { useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);
  const texture = useLoader(THREE.TextureLoader, SUN_DATA.texture);

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.002;
    }
  });

  return (
    <group>
      {/* Sun glow */}
      <pointLight color="#FDB813" intensity={200} distance={200} decay={1} />
      <pointLight color="#ff8800" intensity={50} distance={100} decay={2} />

      {/* Sun mesh */}
      <mesh ref={meshRef}>
        <sphereGeometry args={[SUN_DATA.radius, 32, 32]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}
