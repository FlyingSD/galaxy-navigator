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
import { signalReady } from '../core/canvasSnapshot';

/** Shared GL config for both canvases */
const GL_CONFIG = {
  powerPreference: 'high-performance' as const,
  antialias: false,
  stencil: false,
  depth: true,
  toneMapping: 4, // ACESFilmicToneMapping
  toneMappingExposure: 1.0,
  preserveDrawingBuffer: true, // required for snapshot on canvas swap
};

/** Solar system content — Sun, planets, orbit rings */
function MainSceneContent() {
  const showOctree = useAppStore((s) => s.showOctree);
  const selectedPlanetName = useAppStore((s) => s.selectedPlanet?.name);

  return (
    <>
      <CameraController />
      <WorldGroup>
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
      </WorldGroup>
    </>
  );
}

/**
 * Galaxy scene dispatcher.
 * SpaceBackdrop is ALWAYS mounted (never disposed/recreated on scene switch).
 * ConstellationDetail has its own background (2D projection) so it's fully self-contained.
 */
function GalaxyScene() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);

  if (viewingConstellation) {
    return <ConstellationDetail abbr={viewingConstellation} />;
  }

  return (
    <>
      <SpaceBackdrop showSunBeacon={false} />
      <MainSceneContent />
      <WarpParticles />
    </>
  );
}

/** Galaxy Canvas — main scene with solar system, constellations, stars */
function GalaxyCanvas() {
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

    // Signal transition overlay — only if a transition is active
    if (useAppStore.getState().transitionSnapshot) {
      signalReady(() => {
        useAppStore.getState().setTransitionReady();
      });
    }
  }, []);

  return (
    <Canvas
      camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 10000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={[0.5, 1]}
      gl={GL_CONFIG}
      onCreated={handleCreated}
    >
      <Suspense fallback={null}>
        <GalaxyScene />
      </Suspense>
      <EffectComposer>
        <Bloom intensity={1.5} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}

/** Star Detail Canvas — individual star system with cosmic backdrop */
function StarDetailCanvas({ systemId }: { systemId: string }) {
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

    // Signal transition overlay that this canvas is ready
    if (useAppStore.getState().transitionSnapshot) {
      signalReady(() => {
        useAppStore.getState().setTransitionReady();
      });
    }
  }, []);

  return (
    <Canvas
      camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 10000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={[0.5, 1]}
      gl={GL_CONFIG}
      onCreated={handleCreated}
    >
      <Suspense fallback={null}>
        <CameraController />
        <SpaceBackdrop showSunBeacon showStarLabels showConstellationLabels={false} />
        <WorldGroup>
          <StarDetail systemId={systemId} />
        </WorldGroup>
        <WarpParticles />
      </Suspense>
      <EffectComposer>
        <Bloom intensity={1.5} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}

/** Scene switcher — mounts the appropriate canvas based on activeScene */
export function SolarSystem() {
  const scene = useAppStore((s) => s.activeScene);

  if (scene.type === 'star-detail') {
    return <StarDetailCanvas key={scene.systemId} systemId={scene.systemId} />;
  }
  return <GalaxyCanvas />;
}
