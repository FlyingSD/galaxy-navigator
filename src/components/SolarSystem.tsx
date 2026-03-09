import { Suspense, useRef, useCallback } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { PLANETS } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';

function Scene() {
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null!);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const selectedPlanetName = useAppStore((s) => s.selectedPlanet?.name);

  return (
    <>
      {zoomLevel === 2 && (
        <Stars radius={200} depth={100} count={2000} factor={4} saturation={0} fade speed={1} />
      )}
      <ambientLight intensity={0.4} />
      {zoomLevel >= 2 && <Sun />}

      {zoomLevel >= 2 &&
        PLANETS.map((planet) => (
          <OrbitRing key={`orbit-${planet.name}`} distance={planet.distance} />
        ))}

      {PLANETS.map((planet) => {
        const show = zoomLevel <= 3 || selectedPlanetName === planet.name;
        return show ? <Planet key={planet.name} data={planet} /> : null;
      })}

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

export function SolarSystem() {
  const handleCreated = useCallback((state: RootState) => {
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
      camera={{ position: [0, 30, 60], fov: 50, near: 0.1, far: 500 }}
      style={{ width: '100%', height: '100%' }}
      dpr={1}
      gl={{
        powerPreference: 'low-power',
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
