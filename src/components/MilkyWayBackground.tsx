import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useDispose } from '../hooks/useDispose';

const _cameraPos = new THREE.Vector3();

export function MilkyWayBackground() {
  const meshRef = useRef<THREE.Mesh>(null);

  const geometry = useMemo(() => new THREE.BoxGeometry(5500, 5500, 5500), []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: 0x050510, side: THREE.BackSide }),
    [],
  );

  useDispose(geometry);
  useDispose(material);

  useFrame(({ camera }) => {
    if (meshRef.current) {
      _cameraPos.copy(camera.position);
      meshRef.current.position.copy(_cameraPos);
    }
  });

  return <mesh ref={meshRef} geometry={geometry} material={material} renderOrder={-2} />;
}
