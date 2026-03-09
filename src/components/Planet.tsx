import { useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { MOON_DATA, type PlanetData } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { useManagedTexture } from '../hooks/useTexture';

// Module-level scratch vector for getWorldPosition — avoids allocation in useFrame
const _worldPos = new THREE.Vector3();

interface PlanetProps {
  data: PlanetData;
}

export function Planet({ data }: PlanetProps) {
  const isSelected = useAppStore((s) => s.selectedPlanet?.name === data.name);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const segments = isSelected && zoomLevel >= 4 ? 32 : 16;
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const [hovered, setHovered] = useState(false);

  const useHighRes = isSelected && zoomLevel >= 3;
  const texPath = useHighRes ? data.textures.high : data.textures.low;
  const texture = useManagedTexture(texPath);
  const moonTexPath =
    data.name === 'Earth' ? (useHighRes ? MOON_DATA.textures.high : MOON_DATA.textures.low) : '';
  const moonTexture = useManagedTexture(moonTexPath);
  const ringTexPath = data.ring
    ? useHighRes
      ? data.ring.textures.high
      : data.ring.textures.low
    : '';
  const ringTexture = useManagedTexture(ringTexPath);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      groupRef.current.position.x = Math.cos(t * data.orbitSpeed * 10) * data.distance;
      groupRef.current.position.z = Math.sin(t * data.orbitSpeed * 10) * data.distance;

      // Write position to store when selected
      if (isSelected) {
        groupRef.current.getWorldPosition(_worldPos);
        useAppStore.getState().setCameraTarget(_worldPos, data.radius);
      }
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += data.rotationSpeed * 0.1;
    }

    if (moonRef.current) {
      moonRef.current.position.x = Math.cos(t * MOON_DATA.orbitSpeed * 10) * MOON_DATA.distance;
      moonRef.current.position.z = Math.sin(t * MOON_DATA.orbitSpeed * 10) * MOON_DATA.distance;
      moonRef.current.rotation.y += MOON_DATA.rotationSpeed * 0.1;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useAppStore.getState().selectPlanet(data);
  };

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        rotation={[data.tilt, 0, 0]}
        onClick={handleClick}
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'default';
        }}
      >
        <sphereGeometry args={[data.radius, segments, segments]} />
        <meshLambertMaterial
          key={texture?.id}
          map={texture}
          emissive={hovered ? '#334' : '#000'}
          emissiveIntensity={hovered ? 0.3 : 0}
        />
      </mesh>

      {(isSelected || (hovered && zoomLevel >= 3)) && (
        <Html position={[0, data.radius + 0.5, 0]} center distanceFactor={20}>
          <div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-white text-sm whitespace-nowrap border border-white/20">
            {data.nameBg}
          </div>
        </Html>
      )}

      {data.ring && ringTexture && (
        <mesh rotation={[Math.PI / 2 + data.tilt, 0, 0]}>
          <ringGeometry args={[data.ring.innerRadius, data.ring.outerRadius, segments]} />
          <meshLambertMaterial
            map={ringTexture}
            side={THREE.DoubleSide}
            transparent
            opacity={0.8}
          />
        </mesh>
      )}

      {data.name === 'Earth' && moonTexture && (
        <mesh ref={moonRef}>
          <sphereGeometry args={[MOON_DATA.radius, 16, 16]} />
          <meshLambertMaterial map={moonTexture} />
        </mesh>
      )}
    </group>
  );
}
