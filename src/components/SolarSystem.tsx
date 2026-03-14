import { useRef, Suspense, useCallback, useEffect } from 'react';
import { Canvas, useThree, useFrame, type RootState } from '@react-three/fiber';
import type * as THREE from 'three';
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
 * Scene content — both galaxy and star-detail stay mounted, swap via visible.
 * Visibility is toggled in useFrame (refs), NOT React state, so it changes
 * in the same frame as worldOffset — no 1-frame flash.
 */
function SceneContent() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const activeScene = useAppStore((s) => s.activeScene);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const galaxyRef = useRef<THREE.Group>(null!);
  const starRef = useRef<THREE.Group>(null!);

  // Sync visibility via useFrame — same frame as worldOffset changes.
  // React state updates 1 frame late; refs update immediately.
  useFrame(() => {
    const scene = useAppStore.getState().activeScene;
    const showGalaxy = scene.type === 'galaxy';
    if (galaxyRef.current) galaxyRef.current.visible = showGalaxy;
    if (starRef.current) starRef.current.visible = !showGalaxy;
  });

  // Constellation detail has its own background (2D projection)
  if (viewingConstellation) {
    return <ConstellationDetail abbr={viewingConstellation} />;
  }

  const isGalaxy = activeScene.type === 'galaxy';

  return (
    <>
      {/* Shared backdrop — labels only in galaxy view */}
      <SpaceBackdrop
        showSunBeacon={false}
        showStarLabels={isGalaxy}
        showConstellationLabels={isGalaxy}
      />

      {/* Galaxy — always mounted, visibility controlled by useFrame ref */}
      <group ref={galaxyRef}>
        <WorldGroup>
          <GalaxyContent />
        </WorldGroup>
      </group>

      {/* Star detail — mounted when viewingStar set, starts hidden */}
      {viewingStar && (
        <group ref={starRef} visible={false}>
          <WorldGroup>
            <StarDetail systemId={viewingStar} />
          </WorldGroup>
        </group>
      )}

      <WarpParticles />
    </>
  );
}

/**
 * Pre-compiles shaders when a new star system mounts (invisible).
 * compile() uses traverse() (not traverseVisible), so visible={false}
 * groups still get their shaders compiled.
 */
function SceneCompiler() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const viewingStar = useAppStore((s) => s.viewingStar);

  useEffect(() => {
    if (!viewingStar) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void gl.compileAsync(scene, camera);
      });
    });
  }, [viewingStar, gl, scene, camera]);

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
