import { Suspense, useCallback, useRef, useEffect } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import type * as THREE from 'three';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { SpaceBackdrop } from './SpaceBackdrop';
import { AmbientStars } from './AmbientStars';
import { MilkyWayBackground } from './MilkyWayBackground';
import { ConstellationDetail } from './ConstellationDetail';
import { StarDetail } from './StarDetail';
import { OctreeVisualization } from './OctreeVisualization';
import { PLANETS } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { textureManager } from '../lib/TextureManager';
import { CANVAS_NEAR, CANVAS_FAR } from '../core/scaleConstants';
import { setWorldGroupRef } from '../core/worldGroupRef';

/** Solar system content — Sun, planets, orbit rings */
function MainSceneContent() {
  const showOctree = useAppStore((s) => s.showOctree);
  const selectedPlanetName = useAppStore((s) => s.selectedPlanet?.name);

  return (
    <>
      <ambientLight intensity={0.4} />
      <Sun />
      {PLANETS.map((planet) => (
        <OrbitRing key={`orbit-${planet.name}`} distance={planet.distance} />
      ))}
      {PLANETS.map((planet) => {
        const show = !selectedPlanetName || selectedPlanetName === planet.name;
        return show ? <Planet key={planet.name} data={planet} /> : null;
      })}
      <OctreeVisualization visible={showOctree} />
    </>
  );
}

/**
 * Sky shell — elements that always surround the camera.
 * Mounted OUTSIDE the world group so floating origin doesn't shift them.
 */
function SkyShell() {
  return (
    <>
      <MilkyWayBackground />
      <AmbientStars />
    </>
  );
}

/**
 * Scene dispatcher.
 * World content (real 3D positions) → inside world group (floating origin).
 * Sky shell (MilkyWay, constellations, ambient) → outside world group (follows camera).
 * CameraController → outside world group.
 */
function Scene() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const worldGroupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    setWorldGroupRef(worldGroupRef.current);
    return () => setWorldGroupRef(null);
  }, []);

  if (viewingConstellation) {
    return (
      <>
        <group ref={worldGroupRef}>
          <ConstellationDetail abbr={viewingConstellation} />
        </group>
        <SkyShell />
        <CameraController />
      </>
    );
  }

  return (
    <>
      <group ref={worldGroupRef}>
        <SpaceBackdrop showSunBeacon={!!viewingStar} />
        {viewingStar ? <StarDetail systemId={viewingStar} /> : <MainSceneContent />}
      </group>
      <SkyShell />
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
      camera={{ position: [0, 30, 80], fov: 60, near: CANVAS_NEAR, far: CANVAS_FAR }}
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
