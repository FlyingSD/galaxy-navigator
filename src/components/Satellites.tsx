import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, Clone, Html } from '@react-three/drei';
import type * as THREE from 'three';
import { PLANETS } from '../data/planets';

// Configure Draco loader for compressed ISS model
useGLTF.setDecoderPath('/draco/');

interface SatelliteData {
  model: string;
  nameBg: string;
  parentPlanet: string;
  orbitRadius: number;
  orbitSpeed: number;
  scale: number;
  info: string;
}

const SATELLITES: SatelliteData[] = [
  {
    model: '/models/iss.glb',
    nameBg: 'МКС (ISS)',
    parentPlanet: 'Earth',
    orbitRadius: 2,
    orbitSpeed: 3,
    scale: 0.01,
    info: 'Международна космическа станция — обикаля Земята на 408 км височина',
  },
  {
    model: '/models/jwst.glb',
    nameBg: 'Джеймс Уеб (JWST)',
    parentPlanet: 'Earth',
    orbitRadius: 3.5,
    orbitSpeed: 0.5,
    scale: 0.3,
    info: 'Космически телескоп Джеймс Уеб — наблюдава Вселената в инфрачервен спектър',
  },
];

function SatelliteModel({ sat }: { sat: SatelliteData }) {
  const groupRef = useRef<THREE.Group>(null!);
  const { scene } = useGLTF(sat.model);

  const planet = PLANETS.find((p) => p.name === sat.parentPlanet)!;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      // Calculate parent planet position (simplified circular for satellite tracking)
      const orbSpeed = ((2 * Math.PI) / (planet.orbitalPeriodDays * 86400)) * 10 * 86400;
      const px = Math.cos(t * orbSpeed) * planet.distance;
      const pz = Math.sin(t * orbSpeed) * planet.distance;

      // Orbit around parent
      groupRef.current.position.set(
        px + Math.cos(t * sat.orbitSpeed) * sat.orbitRadius,
        Math.sin(t * sat.orbitSpeed * 0.5) * sat.orbitRadius * 0.3,
        pz + Math.sin(t * sat.orbitSpeed) * sat.orbitRadius,
      );

      groupRef.current.rotation.y += 0.005;
    }
  });

  return (
    <group ref={groupRef}>
      <Clone object={scene} scale={sat.scale} />
      <Html position={[0, 0.3, 0]} center distanceFactor={10}>
        <div className="bg-black/70 backdrop-blur px-2 py-0.5 rounded-full text-white text-[10px] whitespace-nowrap border border-white/20">
          🛰️ {sat.nameBg}
        </div>
      </Html>
    </group>
  );
}

export function Satellites() {
  return (
    <>
      {SATELLITES.map((sat) => (
        <SatelliteModel key={sat.nameBg} sat={sat} />
      ))}
    </>
  );
}
