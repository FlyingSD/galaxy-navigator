import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { worldOffset } from '../core/floatingOrigin';

/**
 * World group — applies floating origin offset.
 * All non-skybox content is wrapped in this group.
 * Position = -worldOffset (world moves opposite to camera's virtual position).
 */
export function WorldGroup({ children, visible = true }: { children: React.ReactNode; visible?: boolean }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.position.set(-worldOffset.x, -worldOffset.y, -worldOffset.z);
    }
  });

  return <group ref={groupRef} visible={visible}>{children}</group>;
}
