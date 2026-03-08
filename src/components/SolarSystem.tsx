import { Suspense, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { Satellites } from './Satellites';
import { PLANETS } from '../data/planets';
import type { PlanetData } from '../data/planets';

interface SolarSystemProps {
  onSelectPlanet: (planet: PlanetData) => void;
  selectedPlanet: PlanetData | null;
}

function Scene({ onSelectPlanet, selectedPlanet }: SolarSystemProps) {
  const controlsRef = useRef<any>(null!);

  return (
    <>
      <Stars radius={200} depth={100} count={2000} factor={4} saturation={0} fade speed={1} />
      <ambientLight intensity={0.4} />
      <Sun />

      {PLANETS.map((planet) => (
        <OrbitRing key={`orbit-${planet.name}`} distance={planet.distance} />
      ))}

      {PLANETS.map((planet) => (
        <Planet
          key={planet.name}
          data={planet}
          onSelect={onSelectPlanet}
          isSelected={selectedPlanet?.name === planet.name}
        />
      ))}

      {/* <Satellites /> temporarily disabled — testing GPU stability */}
      <CameraController controlsRef={controlsRef} />

      <OrbitControls
        ref={controlsRef}
        enablePan
        enableZoom
        enableRotate
        minDistance={1}
        maxDistance={150}
        zoomSpeed={0.8}
      />
    </>
  );
}

export function SolarSystem({ onSelectPlanet, selectedPlanet }: SolarSystemProps) {
  return (
    <Canvas
      camera={{ position: [0, 30, 60], fov: 50, near: 0.1, far: 500 }}
      style={{ width: '100%', height: '100%' }}
      dpr={1}
      gl={{
        powerPreference: 'low-power',
        antialias: false,
        stencil: false,
        depth: true,
      }}
    >
      <Suspense fallback={null}>
        <Scene onSelectPlanet={onSelectPlanet} selectedPlanet={selectedPlanet} />
      </Suspense>
    </Canvas>
  );
}
