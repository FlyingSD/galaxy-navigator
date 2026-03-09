import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, Clone, Html } from '@react-three/drei';
import * as THREE from 'three';

// Module-level scratch vector — avoids allocation in useFrame
const _parentPos = new THREE.Vector3();

interface SatelliteProps {
  modelPath: string;
  name: string;
  nameBg: string;
  parentRef: React.RefObject<THREE.Group>;
  orbitRadius: number;
  orbitSpeed: number;
  scale: number;
}

export function Satellite({
  modelPath,
  nameBg,
  parentRef,
  orbitRadius,
  orbitSpeed,
  scale,
}: SatelliteProps) {
  const groupRef = useRef<THREE.Group>(null!);
  const { scene } = useGLTF(modelPath);

  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();

    if (groupRef.current && parentRef?.current) {
      // Orbit around parent planet
      parentRef.current.getWorldPosition(_parentPos);

      groupRef.current.position.set(
        _parentPos.x + Math.cos(t * orbitSpeed) * orbitRadius,
        _parentPos.y + Math.sin(t * orbitSpeed * 0.3) * orbitRadius * 0.2,
        _parentPos.z + Math.sin(t * orbitSpeed) * orbitRadius,
      );

      groupRef.current.rotation.y += dt * 0.6;
    }
  });

  return (
    <group ref={groupRef}>
      <Clone object={scene} scale={scale} />
      <Html position={[0, 0.5, 0]} center distanceFactor={15}>
        <div className="bg-black/70 backdrop-blur px-2 py-0.5 rounded-full text-white text-xs whitespace-nowrap border border-white/20">
          {nameBg}
        </div>
      </Html>
    </group>
  );
}
