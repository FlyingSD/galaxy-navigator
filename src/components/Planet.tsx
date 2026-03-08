import { useRef, useState } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';
import { MOON_DATA } from '../data/planets';
import { cameraStore } from '../stores/cameraStore';

interface PlanetProps {
  data: PlanetData;
  onSelect: (planet: PlanetData) => void;
  isSelected: boolean;
}

export function Planet({ data, onSelect, isSelected }: PlanetProps) {
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const [hovered, setHovered] = useState(false);

  const texturePaths = [
    data.texture,
    ...(data.name === 'Earth' ? [MOON_DATA.texture] : []),
    ...(data.ring ? [data.ring.texture] : []),
  ];
  const textures = useLoader(THREE.TextureLoader, texturePaths);
  const texture = textures[0];
  const moonTexture = data.name === 'Earth' ? textures[1] : null;
  const ringTexture = data.ring ? textures[textures.length - 1] : null;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      groupRef.current.position.x = Math.cos(t * data.orbitSpeed * 10) * data.distance;
      groupRef.current.position.z = Math.sin(t * data.orbitSpeed * 10) * data.distance;

      // Write position to shared store when selected
      if (isSelected) {
        groupRef.current.getWorldPosition(cameraStore.targetPosition);
        cameraStore.hasTarget = true;
        cameraStore.targetRadius = data.radius;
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

  const handleClick = (e: THREE.Event) => {
    e.stopPropagation();
    onSelect(data);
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
        <sphereGeometry args={[data.radius, 32, 32]} />
        <meshLambertMaterial
          map={texture}
          emissive={hovered ? '#334' : '#000'}
          emissiveIntensity={hovered ? 0.3 : 0}
        />
      </mesh>

      {(hovered || isSelected) && (
        <Html position={[0, data.radius + 0.5, 0]} center distanceFactor={20}>
          <div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-white text-sm whitespace-nowrap border border-white/20">
            {data.nameBg}
          </div>
        </Html>
      )}

      {data.ring && ringTexture && (
        <mesh rotation={[Math.PI / 2 + data.tilt, 0, 0]}>
          <ringGeometry args={[data.ring.innerRadius, data.ring.outerRadius, 32]} />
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
          <sphereGeometry args={[MOON_DATA.radius, 32, 32]} />
          <meshLambertMaterial map={moonTexture} />
        </mesh>
      )}
    </group>
  );
}
