import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useManagedTexture } from '../hooks/useTexture';

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);
  const texture = useManagedTexture(SUN_DATA.texture);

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
        <sphereGeometry args={[SUN_DATA.radius, 24, 24]} />
        <meshBasicMaterial key={texture?.id} map={texture} />
      </mesh>
    </group>
  );
}
