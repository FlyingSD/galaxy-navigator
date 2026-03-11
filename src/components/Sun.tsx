import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useDisposeAll } from '../hooks/useDispose';

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);

  const geometry = useMemo(() => new THREE.SphereGeometry(SUN_DATA.radius, 32, 32), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: 0xfdb813 }), []);

  useDisposeAll([geometry, material]);

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.002;
    }
  });

  return (
    <group>
      {/* Sun lighting for planets */}
      <pointLight color="#FDB813" intensity={200} distance={200} decay={1} />
      <pointLight color="#ff8800" intensity={50} distance={100} decay={2} />

      {/* Sun mesh */}
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  );
}
