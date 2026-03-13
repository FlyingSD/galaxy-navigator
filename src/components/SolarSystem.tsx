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
import { PLANETS } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { textureManager } from '../lib/TextureManager';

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
 * Scene dispatcher.
 * SpaceBackdrop is ALWAYS mounted (never disposed/recreated on scene switch).
 * Only the scene-specific content swaps in/out.
 * ConstellationDetail has its own background (2D projection) so it's fully self-contained.
 */
function Scene() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const viewingStar = useAppStore((s) => s.viewingStar);

  // ConstellationDetail is fully self-contained (own 2D star projection + background)
  if (viewingConstellation) {
    return <ConstellationDetail abbr={viewingConstellation} />;
  }

  // SpaceBackdrop stays mounted for both MainScene and StarDetail — no VRAM spike
  return (
    <>
      <SpaceBackdrop showSunBeacon={!!viewingStar} />
      {viewingStar ? <StarDetail systemId={viewingStar} /> : <MainSceneContent />}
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
      camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 10000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={[0.5, 1]}
      gl={{
        powerPreference: 'high-performance',
        antialias: false,
        stencil: false,
        depth: true,
        toneMapping: 4, // ACESFilmicToneMapping
        toneMappingExposure: 1.0,
      }}
      onCreated={handleCreated}
    >
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      <EffectComposer>
        <Bloom
          intensity={1.5}
          luminanceThreshold={0.6}
          luminanceSmoothing={0.3}
          mipmapBlur
        />
      </EffectComposer>
    </Canvas>
  );
}
