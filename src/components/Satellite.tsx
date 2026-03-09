import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, Html } from '@react-three/drei';
import * as THREE from 'three';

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

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current && parentRef?.current) {
      // Orbit around parent planet
      const parentPos = new THREE.Vector3();
      parentRef.current.getWorldPosition(parentPos);

      groupRef.current.position.set(
        parentPos.x + Math.cos(t * orbitSpeed) * orbitRadius,
        parentPos.y + Math.sin(t * orbitSpeed * 0.3) * orbitRadius * 0.2,
        parentPos.z + Math.sin(t * orbitSpeed) * orbitRadius,
      );

      groupRef.current.rotation.y += 0.01;
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={scene.clone()} scale={scale} />
      <Html position={[0, 0.5, 0]} center distanceFactor={15}>
        <div className="bg-black/70 backdrop-blur px-2 py-0.5 rounded-full text-white text-xs whitespace-nowrap border border-white/20">
          {nameBg}
        </div>
      </Html>
    </group>
  );
}
