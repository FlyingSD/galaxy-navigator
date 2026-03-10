import { Suspense, useCallback } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { Starfield } from './Starfield';
import { ConstellationLines } from './ConstellationLines';
import { MilkyWayBackground } from './MilkyWayBackground';
import { StarLabels } from './StarLabels';
import { SunBeacon } from './SunBeacon';
import { PLANETS } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { textureManager } from '../lib/TextureManager';

function Scene() {
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const selectedPlanetName = useAppStore((s) => s.selectedPlanet?.name);

  return (
    <>
      <MilkyWayBackground />
      <group scale={3}>
        <Starfield />
        {zoomLevel <= 1 && <ConstellationLines zoomLevel={zoomLevel} />}
        <StarLabels visible={zoomLevel <= 1} />
      </group>
      {zoomLevel <= 1 && <SunBeacon />}
      <ambientLight intensity={0.4} />
      {zoomLevel >= 2 && <Sun />}

      {zoomLevel >= 2 &&
        PLANETS.map((planet) => (
          <OrbitRing key={`orbit-${planet.name}`} distance={planet.distance} />
        ))}

      {PLANETS.map((planet) => {
        const show =
          zoomLevel >= 2 &&
          (zoomLevel <= 3 || !selectedPlanetName || selectedPlanetName === planet.name);
        return show ? <Planet key={planet.name} data={planet} /> : null;
      })}

      <CameraController />
    </>
  );
}

export function SolarSystem() {
  const handleCreated = useCallback((state: RootState) => {
    textureManager.initKTX2(state.gl);

    const canvas = state.gl.domElement;

    const onLost = (e: Event) => {
      e.preventDefault();
      useAppStore.getState().setWebGLLost(true);
    };

    const onRestored = () => {
      useAppStore.getState().setWebGLLost(false);
    };

    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
  }, []);

  return (
    <Canvas
      camera={{ position: [0, 100, 300], fov: 50, near: 1, far: 3000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={[0.5, 1]}
      gl={{
        powerPreference: 'high-performance',
        antialias: false,
        stencil: false,
        depth: true,
      }}
      onCreated={handleCreated}
    >
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </Canvas>
  );
}
