import { Suspense, useCallback, useEffect } from 'react';
import { Canvas, useThree, type RootState } from '@react-three/fiber';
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
import { debugLog } from '../core/debugLog';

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
 * Scene content dispatcher — renders active scene + pending scene (off-screen).
 * SpaceBackdrop + CameraController + WarpParticles are ALWAYS mounted.
 * Pending scene is mounted at (0, 0, -99999) for shader pre-compilation.
 */
function SceneContent() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const activeScene = useAppStore((s) => s.activeScene);
  const pendingScene = useAppStore((s) => s.pendingScene);

  // Constellation detail has its own background (2D projection)
  if (viewingConstellation) {
    return <ConstellationDetail abbr={viewingConstellation} />;
  }

  // Active scene content
  let activeContent: React.JSX.Element;
  if (activeScene.type === 'star-detail') {
    activeContent = (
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
  } else {
    activeContent = (
      <>
        <SpaceBackdrop showSunBeacon={false} />
        <WorldGroup>
          <GalaxyContent />
        </WorldGroup>
        <WarpParticles />
      </>
    );
  }

  // Pending scene: mounted invisible for shader pre-compilation.
  // visible={false} prevents rendering/lights, but compile() still
  // collects materials via traverse() (not traverseVisible).
  let pendingContent: React.JSX.Element | null = null;
  if (pendingScene?.type === 'star-detail') {
    pendingContent = (
      <group visible={false}>
        <StarDetail systemId={pendingScene.systemId} />
      </group>
    );
  }

  return (
    <>
      {activeContent}
      {pendingContent}
    </>
  );
}

/**
 * Watches for pending scene and pre-compiles its shaders via compileAsync.
 * Uses KHR_parallel_shader_compile when available (no main-thread stall).
 */
function SceneCompiler() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const pendingScene = useAppStore((s) => s.pendingScene);

  useEffect(() => {
    if (!pendingScene) return;

    // Wait 2 frames for React to fully mount the pending content
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        debugLog('compileAsync start');
        void gl.compileAsync(scene, camera).then(() => {
          debugLog('compileAsync done');
          useAppStore.getState().setPendingSceneReady();
        });
      });
    });
  }, [pendingScene, gl, scene, camera]);

  return null;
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
      <SceneCompiler />
      <Suspense fallback={null}>
        <SceneContent />
      </Suspense>
      <EffectComposer>
        <Bloom intensity={1.5} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
