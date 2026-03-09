import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { useManagedTexture } from '../hooks/useTexture';
import { useDisposeAll } from '../hooks/useDispose';

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const texPath = zoomLevel >= 3 ? SUN_DATA.textures.high : SUN_DATA.textures.low;
  const texture = useManagedTexture(texPath);

  const geometry = useMemo(() => new THREE.SphereGeometry(SUN_DATA.radius, 24, 24), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: texture }), [texture]);

  useDisposeAll([geometry, material]);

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
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  );
}
