import { useRef, Suspense, useEffect, useState, useCallback, lazy, useSyncExternalStore, memo } from 'react';
import { SceneErrorBoundary } from './SceneErrorBoundary';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Bvh, PerformanceMonitor, AdaptiveDpr } from '@react-three/drei';
import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitRing } from './OrbitRing';
import { CameraController } from './CameraController';
import { WorldGroup } from './WorldGroup';
import { SpaceBackdrop } from './SpaceBackdrop';
import { OctreeVisualization } from './OctreeVisualization';
import { ConstellationLines } from './ConstellationLines';
import { ConstellationLabels } from './ConstellationLabels';
import { WarpParticles } from './WarpParticles';
import { SunBeacon } from './SunBeacon';
import { SunLensFlare } from './SunLensFlare';
import { PLANETS } from '../data/planets';
import { AsteroidBelt } from './AsteroidBelt';
import { Oumuamua } from './Oumuamua';
import { SpacecraftSprites } from './SpacecraftSprites';
import { SensorProjector } from './SensorProjector';
import { PreviewSphere } from './PreviewSphere';
import { HoloMinimap } from './HoloMinimap';
import { SimTimeTick } from './SimTimeTick';

// Lazy-loaded detail views — only downloaded when user navigates to them
const StarDetail = lazy(() => import('./StarDetail').then((m) => ({ default: m.StarDetail })));
const ConstellationDetail = lazy(() =>
  import('./ConstellationDetail').then((m) => ({ default: m.ConstellationDetail })),
);
const SpacecraftDetail = lazy(() =>
  import('./SpacecraftDetail').then((m) => ({ default: m.SpacecraftDetail })),
);
import { useAppStore } from '../stores/useAppStore';
import { saveSessionNow } from '../core/saveState';
import { textureManager } from '../lib/TextureManager';
import { worldOffset, loadingGate } from '../core/floatingOrigin';
import { getQuality, subscribeQuality } from '../core/gpuTier';
import { getUserSettings, subscribeSettings } from '../core/userSettings';

const GL_CONFIG = {
  powerPreference: 'high-performance' as const,
  antialias: false,
  stencil: false,
  depth: true,
  toneMapping: 4, // ACESFilmicToneMapping
  toneMappingExposure: 0.5,
};

// Solar system visibility: fades between FADE_START and FADE_END
const SOLAR_SYSTEM_FADE_START = 300;
const SOLAR_SYSTEM_FADE_END = 450;

// Per-planet orbit ring colors (subtle, tinted)
const ORBIT_COLORS: Record<string, string> = {
  Mercury: '#b0b0b0',
  Venus: '#e8cda0',
  Earth: '#4488aa',
  Mars: '#cc6644',
  Jupiter: '#cc9955',
  Saturn: '#ddc488',
  Uranus: '#66aabb',
  Neptune: '#4466aa',
};

/** Solar system content — Sun, planets, orbit rings (hidden when far away or in star-detail) */
const GalaxyContent = memo(function GalaxyContent() {
  const showOctree = useAppStore((s) => s.showOctree);
  const solarSystemRef = useRef<THREE.Group>(null);

  // Fade Sun/planets/orbits when camera is far from origin OR in star-detail
  useFrame(() => {
    if (!solarSystemRef.current) return;
    const { activeScene } = useAppStore.getState();
    const dist = worldOffset.length();

    if (activeScene.type !== 'galaxy' || dist > SOLAR_SYSTEM_FADE_END) {
      solarSystemRef.current.visible = false;
      return;
    }

    solarSystemRef.current.visible = true;

    // Smooth scale fade between FADE_START and FADE_END
    if (dist > SOLAR_SYSTEM_FADE_START) {
      const t = 1 - (dist - SOLAR_SYSTEM_FADE_START) / (SOLAR_SYSTEM_FADE_END - SOLAR_SYSTEM_FADE_START);
      solarSystemRef.current.scale.setScalar(t);
    } else {
      solarSystemRef.current.scale.setScalar(1);
    }
  });

  return (
    <>
      <group ref={solarSystemRef}>
        <ambientLight intensity={0.3} />
        <Sun />
        {PLANETS.map((planet) => (
          <OrbitRing
            key={`orbit-${planet.name}`}
            distance={planet.distance}
            eccentricity={planet.eccentricity}
            color={ORBIT_COLORS[planet.name] ?? '#555566'}
          />
        ))}
        {PLANETS.map((planet) => (
          <Planet key={planet.name} data={planet} />
        ))}
        <AsteroidBelt />
        <Suspense fallback={null}>
          <SpacecraftSprites />
        </Suspense>
        <Oumuamua />
      </group>
      <OctreeVisualization visible={showOctree} />
    </>
  );
});

/** Spacecraft detail view — isolated selectors */
function SpacecraftViewGate() {
  const viewingSpacecraft = useAppStore((s) => s.viewingSpacecraft);
  const sceneType = useAppStore((s) => s.activeScene.type);
  if (!viewingSpacecraft || sceneType !== 'spacecraft-detail') return null;
  return (
    <SceneErrorBoundary name="SpacecraftDetail">
      <Suspense fallback={null}>
        <SpacecraftDetail spacecraftId={viewingSpacecraft} />
      </Suspense>
    </SceneErrorBoundary>
  );
}

/** Constellation detail view — isolated selectors */
function ConstellationViewGate() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneType = useAppStore((s) => s.activeScene.type);
  if (!viewingConstellation) return null;
  return (
    <WorldGroup visible={sceneType === 'constellation-detail'}>
      <SceneErrorBoundary name="ConstellationDetail">
        <Suspense fallback={null}>
          <ConstellationDetail abbr={viewingConstellation} />
        </Suspense>
      </SceneErrorBoundary>
      <SunBeacon />
    </WorldGroup>
  );
}

/** Constellation lines + labels — isolated selector, outside WorldGroup */
function ConstellationLinesGate() {
  const showConstellations = useAppStore((s) => s.showConstellations);
  const sceneType = useAppStore((s) => s.activeScene.type);
  const userConst = useSyncExternalStore(subscribeSettings, getUserSettings).constellationLines;
  if (
    !showConstellations ||
    !userConst ||
    sceneType === 'constellation-detail' ||
    sceneType === 'spacecraft-detail'
  )
    return null;
  return (
    <>
      <ConstellationLines />
      <ConstellationLabels />
    </>
  );
}

/**
 * Scene content — single WorldGroup, shared backdrop.
 *
 * SpaceBackdrop (starfield, labels, constellations) is ALWAYS visible inside WorldGroup.
 * GalaxyContent (Sun, planets) is hidden when in star-detail.
 * StarDetail is placed at the star's GALAXY position inside the SAME WorldGroup.
 * This gives automatic parallax — same as flying through the galaxy.
 */
function SceneContent() {
  const activeScene = useAppStore((s) => s.activeScene);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const viewingStarGalaxyPos = useAppStore((s) => s.viewingStarGalaxyPos);
  const pendingStarSystem = useAppStore((s) => s.pendingStarSystem);
  const pendingStarGalaxyPos = useAppStore((s) => s.pendingStarGalaxyPos);
  const showStarLabels = useSyncExternalStore(subscribeSettings, getUserSettings).starLabels;
  const isConstellation = activeScene.type === 'constellation-detail';
  const isSpacecraft = activeScene.type === 'spacecraft-detail';

  // Reset cursor on every scene swap — prevents stuck 'pointer' when
  // components unmount without firing onPointerOut (BUG #11)
  useEffect(() => {
    document.body.style.cursor = 'default';
  }, [activeScene.type]);

  return (
    <>
      <ConstellationLinesGate />

      <WorldGroup>
        {!isConstellation && !isSpacecraft && (
          <SpaceBackdrop showSunBeacon={true} showStarLabels={showStarLabels} />
        )}

        {/* Galaxy content — Sun, planets, orbits. Hidden in spacecraft detail. */}
        {!isSpacecraft && (
          <Bvh firstHitOnly>
            <GalaxyContent />
          </Bvh>
        )}

        {/* Star detail slot A — placed at star's GALAXY position.
            WorldGroup shifts by -worldOffset → StarDetail appears at
            (galaxyPos - worldOffset) ≈ (0,0,0) from camera.
            visible=false during pre-mount (shader compilation), true after swap. */}
        {viewingStar && viewingStarGalaxyPos && (
          <group
            position={viewingStarGalaxyPos}
            visible={activeScene.type === 'star-detail' && activeScene.systemId === viewingStar}
          >
            <SceneErrorBoundary name="StarDetail-A">
              <Suspense fallback={null}>
                <StarDetail key={viewingStar} systemId={viewingStar} />
              </Suspense>
            </SceneErrorBoundary>
          </group>
        )}

        {/* Star detail slot B — for star-to-star hops (double buffer) */}
        {pendingStarSystem && pendingStarGalaxyPos && (
          <group
            position={pendingStarGalaxyPos}
            visible={
              activeScene.type === 'star-detail' && activeScene.systemId === pendingStarSystem
            }
          >
            <SceneErrorBoundary name="StarDetail-B">
              <Suspense fallback={null}>
                <StarDetail key={pendingStarSystem} systemId={pendingStarSystem} />
              </Suspense>
            </SceneErrorBoundary>
          </group>
        )}
      </WorldGroup>

      <ConstellationViewGate />

      <SpacecraftViewGate />

      <WarpParticles />
    </>
  );
}

/**
 * Pre-compiles shaders when a new star system mounts (invisible).
 * compile() uses traverse() (not traverseVisible), so visible={false}
 * groups still get their shaders compiled.
 */
// Generation counter — prevents stale compileAsync from setting loadingGate
let _compileGen = 0;

function SceneCompiler() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const pendingStarSystem = useAppStore((s) => s.pendingStarSystem);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);

  useEffect(() => {
    if (!viewingStar && !pendingStarSystem && !viewingConstellation) return;
    const gen = ++_compileGen;
    loadingGate.ready = false;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void gl.compileAsync(scene, camera)
          .then(() => {
            if (gen === _compileGen) loadingGate.ready = true;
          })
          .catch((err: unknown) => {
            console.error('[shaders] compileAsync failed:', err);
            if (gen === _compileGen) loadingGate.ready = true;
          });
      });
    });
  }, [viewingStar, pendingStarSystem, viewingConstellation, gl, scene, camera]);

  return null;
}

/** Handles WebGL context loss/restore with proper cleanup */
function WebGLContextHandler() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    textureManager.initKTX2(gl);
    const canvas = gl.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
      saveSessionNow();
      useAppStore.getState().setWebGLLost(true);
    };
    const onRestored = () => {
      useAppStore.getState().setWebGLLost(false);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [gl]);
  return null;
}

/**
 * Warm up ALL shaders via compileAsync() while frameloop="never".
 * No frames render → no GPU stall → LandingPage stays smooth.
 * When done → switch frameloop to "always" → first frame has pre-compiled shaders.
 */
function ShaderWarmup({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onReady();
      useAppStore.getState().setSceneReady(true);
    };

    // Fallback: force-ready after 8s if compileAsync hangs
    const fallback = setTimeout(finish, 8000);

    void gl.compileAsync(scene, camera)
      .then(() => { clearTimeout(fallback); finish(); })
      .catch((err: unknown) => {
        console.error('[shaders] compileAsync failed:', err);
        clearTimeout(fallback);
        finish();
      });

    return () => clearTimeout(fallback);
  }, [gl, scene, camera, onReady]);

  return null;
}


/** Single Canvas — one WebGL context, seamless transitions */
export function SolarSystem() {
  const quality = useSyncExternalStore(subscribeQuality, getQuality);
  const userS = useSyncExternalStore(subscribeSettings, getUserSettings);

  // Start with frameloop="never" — Canvas mounts, scene populates,
  // but ZERO frames render (no GPU stall). ShaderWarmup compiles all
  // shaders in background, then flips to "always" for stutter-free rendering.
  const [frameloop, setFrameloop] = useState<'never' | 'always'>('never');
  const handleWarmupDone = useCallback(() => setFrameloop('always'), []);

  return (
    <Canvas
      camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}
      style={{ width: '100%', height: '100%' }}
      dpr={quality.dprRange}
      gl={GL_CONFIG}
      frameloop={frameloop}
    >
      <PerformanceMonitor>
        <AdaptiveDpr pixelated />
      </PerformanceMonitor>
      <WebGLContextHandler />
      <ShaderWarmup onReady={handleWarmupDone} />
      <CameraController />
      <SceneCompiler />
      <Suspense fallback={null}>
        <SceneContent />
      </Suspense>
      <SimTimeTick />
      <SunLensFlare />
      <SensorProjector />
      <PreviewSphere />
      <HoloMinimap />
      {userS.postProcessing && userS.bloom && (
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={quality.bloomIntensity}
            luminanceThreshold={quality.bloomThreshold}
            luminanceSmoothing={0.3}
            mipmapBlur
            height={300}
          />
        </EffectComposer>
      )}
    </Canvas>
  );
}
