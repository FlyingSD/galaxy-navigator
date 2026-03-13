import { Suspense, useCallback } from 'react';
import { Canvas, type RootState } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { WorldGroup } from './WorldGroup';
import { SpaceBackdrop } from './SpaceBackdrop';
import { ConstellationDetail } from './ConstellationDetail';
import { StarDetail } from './StarDetail';
import { OctreeVisualization } from './OctreeVisualization';
import { WarpParticles } from './WarpParticles';
import { PLANETS } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { textureManager } from '../lib/TextureManager';

const GL_CONFIG = {
  powerPreference: 'high-performance' as const,
  antialias: false,
  stencil: false,
  depth: true,
  toneMapping: 4, // ACESFilmicToneMapping
  toneMappingExposure: 1.0,
};

/** Solar system content — Sun, planets, orbit rings */
function GalaxyContent() {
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
 * Scene content dispatcher — decides what's inside WorldGroup.
 * SpaceBackdrop + CameraController + WarpParticles are ALWAYS mounted.
 * Only the "local" content swaps: galaxy stuff vs star detail vs constellation.
 */
function SceneContent() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const activeScene = useAppStore((s) => s.activeScene);

  // Constellation detail has its own background (2D projection)
  if (viewingConstellation) {
    return <ConstellationDetail abbr={viewingConstellation} />;
  }

  // Star system detail — star + exoplanets at origin
  if (activeScene.type === 'star-detail') {
    return (
      <>
        <SpaceBackdrop
          showSunBeacon={false}
          showStarLabels={false}
          showConstellationLabels={false}
        />
        <WorldGroup>
          <StarDetail systemId={activeScene.systemId} />
        </WorldGroup>
        <WarpParticles />
      </>
    );
  }

  // Default: galaxy view — solar system + backdrop
  return (
    <>
      <SpaceBackdrop showSunBeacon={false} />
      <WorldGroup>
        <GalaxyContent />
      </WorldGroup>
      <WarpParticles />
    </>
  );
}

/** Single Canvas — one WebGL context, seamless transitions */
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
      camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 10000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={[0.5, 1]}
      gl={GL_CONFIG}
      onCreated={handleCreated}
    >
      <CameraController />
      <Suspense fallback={null}>
        <SceneContent />
      </Suspense>
      <EffectComposer>
        <Bloom intensity={1.5} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
