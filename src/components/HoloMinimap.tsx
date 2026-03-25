/**
 * HoloMinimap — Holographic navigation globe rendered in a drei <Hud> layer.
 *
 * Transparent layered hologram: outer wireframe, inner wireframe, glow core, equatorial ring.
 * No solid back sphere — purely holographic, see-through.
 * 2 zoom levels: constellations (cyan) → star systems (amber).
 * easing.damp() transitions for color/opacity on zoom change.
 */
import { useRef, useMemo, useCallback, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Hud, PerspectiveCamera, CameraControls } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import * as THREE from 'three';
import { easing } from 'maath';
import { useAppStore } from '../stores/useAppStore';
import { useMinimapStore } from '../stores/useMinimapStore';
import { usePanelStore } from '../stores/usePanelStore';
import { useDispose } from '../hooks/useDispose';
import { MinimapMarkers } from './MinimapMarkers';
import { GLOBE_RADIUS, type FlyData } from '../core/minimapData';
import {
  flyToConstellation,
  flyToBrightStar,
  flyToSystem,
} from '../core/navigationHandlers';
import { flyToTarget } from '../core/flyTo';

// ── Constants ────────────────────────────────────────────────────────────

const OUTER_WIRE_SEGMENTS = 48;
const INNER_WIRE_SEGMENTS = 32;
const INNER_WIRE_R = GLOBE_RADIUS * 0.84;
const CORE_R = GLOBE_RADIUS * 0.25;
const RING_R_INNER = GLOBE_RADIUS * 0.98;
const RING_R_OUTER = GLOBE_RADIUS * 1.01;
const GLOW_SPHERE_R = GLOBE_RADIUS * 1.06;

// Zoom color targets
const COLOR_ZOOM1 = new THREE.Color('#3edae0'); // cyan — overview
const COLOR_ZOOM2 = new THREE.Color('#e8a840'); // amber — deep dive

// ── Scratch ──────────────────────────────────────────────────────────────

const _scale = new THREE.Vector3();
const _currentColor = new THREE.Color();

// ── Component ────────────────────────────────────────────────────────────

export function HoloMinimap() {
  const minimapVisible = useMinimapStore((s) => s.visible);
  if (!minimapVisible) return null;
  return <HoloMinimapInner />;
}

// Default overview camera position (globe center = [0, -3, 0])
const DEFAULT_CAM_POS: [number, number, number] = [0, 4, 24];
const GLOBE_CENTER: [number, number, number] = [0, -3, 0];

function HoloMinimapInner() {
  const groupRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<CameraControlsImpl>(null);

  const drillLevel = useMinimapStore((s) => s.drillLevel);
  const selectedConstellation = useMinimapStore((s) => s.selectedConstellation);
  const selectedSystem = useMinimapStore((s) => s.selectedSystem);
  const cameraTarget = useMinimapStore((s) => s.cameraTarget);

  // ── Holographic layers (geometry + material) ───────────────────────────

  // Layer 1: Outer wireframe — primary holographic grid
  const outerWireGeo = useMemo(() => new THREE.SphereGeometry(GLOBE_RADIUS, OUTER_WIRE_SEGMENTS, OUTER_WIRE_SEGMENTS), []);
  useDispose(outerWireGeo);
  const outerWireMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLOR_ZOOM1.clone(),
        wireframe: true,
        transparent: true,
        opacity: 0.06,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(outerWireMat);

  // Layer 2: Inner wireframe — depth layer, coarser grid
  const innerWireGeo = useMemo(() => new THREE.SphereGeometry(INNER_WIRE_R, INNER_WIRE_SEGMENTS, INNER_WIRE_SEGMENTS), []);
  useDispose(innerWireGeo);
  const innerWireMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLOR_ZOOM1.clone(),
        wireframe: true,
        transparent: true,
        opacity: 0.02,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(innerWireMat);

  // Layer 3: Glow core — warm inner light
  const coreGeo = useMemo(() => new THREE.SphereGeometry(CORE_R, 16, 16), []);
  useDispose(coreGeo);
  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLOR_ZOOM1.clone(),
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(coreMat);

  // Layer 4: Equatorial ring
  const ringGeo = useMemo(() => new THREE.RingGeometry(RING_R_INNER, RING_R_OUTER, 64), []);
  useDispose(ringGeo);
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLOR_ZOOM1.clone(),
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(ringMat);

  // Layer 5: Outer glow atmosphere
  const glowGeo = useMemo(() => new THREE.SphereGeometry(GLOW_SPHERE_R, 32, 32), []);
  useDispose(glowGeo);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLOR_ZOOM1.clone(),
        transparent: true,
        opacity: 0.015,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(glowMat);

  // ── Refs to materials for useFrame mutation ─────────────────────────────

  const outerWireMatRef = useRef(outerWireMat);
  const innerWireMatRef = useRef(innerWireMat);
  const coreMatRef = useRef(coreMat);
  const ringMatRef = useRef(ringMat);
  const glowMatRef = useRef(glowMat);

  // ── Zoom transition state ─────────────────────────────────────────────

  const zoomColorRef = useRef({ r: COLOR_ZOOM1.r, g: COLOR_ZOOM1.g, b: COLOR_ZOOM1.b });
  const outerOpacityRef = useRef(0.06);
  const innerOpacityRef = useRef(0.02);
  const pulseRef = useRef(0);

  // ── Scale animation (expand from 0 on mount) ──────────────────────────

  const scaleProgress = useRef(0);

  // ── Main useFrame — scale, color transition, pulse ─────────────────────

  useFrame((_, dt) => {
    if (!groupRef.current) return;

    // Scale animation (mount)
    scaleProgress.current = Math.min(1, scaleProgress.current + dt * 2.5);
    const eased = 1 - Math.pow(1 - scaleProgress.current, 3);
    _scale.setScalar(eased);
    groupRef.current.scale.copy(_scale);

    // Target color based on drill level
    const targetColor = drillLevel === 'overview' ? COLOR_ZOOM1 : COLOR_ZOOM2;

    // Damp color transition
    easing.damp(zoomColorRef.current, 'r', targetColor.r, 0.4, dt);
    easing.damp(zoomColorRef.current, 'g', targetColor.g, 0.4, dt);
    easing.damp(zoomColorRef.current, 'b', targetColor.b, 0.4, dt);
    _currentColor.setRGB(zoomColorRef.current.r, zoomColorRef.current.g, zoomColorRef.current.b);

    // Apply color to all holographic layers (via refs to avoid hook immutability)
    outerWireMatRef.current.color.copy(_currentColor);
    innerWireMatRef.current.color.copy(_currentColor);
    coreMatRef.current.color.copy(_currentColor);
    ringMatRef.current.color.copy(_currentColor);
    glowMatRef.current.color.copy(_currentColor);

    // Damp opacity transitions — outer fades on drill, inner brightens
    const outerTarget = drillLevel === 'overview' ? 0.06 : 0.025;
    const innerTarget = drillLevel === 'overview' ? 0.02 : 0.05;
    easing.damp(outerOpacityRef, 'current', outerTarget, 0.3, dt);
    easing.damp(innerOpacityRef, 'current', innerTarget, 0.3, dt);
    outerWireMatRef.current.opacity = outerOpacityRef.current;
    innerWireMatRef.current.opacity = innerOpacityRef.current;

    // Pulse on zoom change (decays to 0)
    if (pulseRef.current > 0.01) {
      pulseRef.current *= Math.pow(0.01, dt); // fast decay
      outerWireMatRef.current.opacity += pulseRef.current * 0.15;
      innerWireMatRef.current.opacity += pulseRef.current * 0.1;
      ringMatRef.current.opacity = 0.1 + pulseRef.current * 0.2;
    }
  });

  // Reset scale on re-mount
  useEffect(() => {
    scaleProgress.current = 0;
  }, []);

  // Trigger pulse on drill level change
  useEffect(() => {
    pulseRef.current = 1;
  }, [drillLevel]);

  // Set initial camera look-at on mount
  useEffect(() => {
    if (controlsRef.current) {
      void controlsRef.current.setLookAt(
        DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        false, // no animation on mount
      );
    }
  }, []);

  // Fly camera to target on drill change
  useEffect(() => {
    if (!controlsRef.current) return;
    if (cameraTarget && drillLevel !== 'overview') {
      // Camera flies to 2x the target position (slightly behind the point on globe)
      const [tx, ty, tz] = cameraTarget;
      // Offset position: globe center + direction to target * zoom factor
      const camX = GLOBE_CENTER[0] + tx * 1.8;
      const camY = GLOBE_CENTER[1] + ty * 1.8;
      const camZ = GLOBE_CENTER[2] + tz * 1.8;
      void controlsRef.current.setLookAt(
        camX, camY, camZ,
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true, // animated
      );
    } else {
      // Back to overview
      void controlsRef.current.setLookAt(
        DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true,
      );
    }
  }, [cameraTarget, drillLevel]);

  // Auto-collapse minimap when flight starts
  const flyTarget = useAppStore((s) => s.flyTarget);
  useEffect(() => {
    if (flyTarget) useMinimapStore.getState().collapse();
  }, [flyTarget]);

  // ── Marker interaction handlers ────────────────────────────────────────

  const handleMarkerSelect = useCallback(
    (id: string, type: 'constellation' | 'system' | 'solar', pos: [number, number, number]) => {
      const mStore = useMinimapStore.getState();
      if (type === 'constellation') {
        mStore.drillToConstellation(id.replace('const-', ''), pos);
      } else if (type === 'system') {
        mStore.drillToSystem(id.replace('sys-', ''), pos);
      }
      usePanelStore.getState().open('atlas');
    },
    [],
  );

  const handleMarkerDoubleClick = useCallback((flyData: FlyData) => {
    useMinimapStore.getState().toggle();

    switch (flyData.kind) {
      case 'solar':
        flyToTarget({
          position: new THREE.Vector3(0, 5, 20),
          label: 'Слънце',
        });
        break;
      case 'constellation':
        flyToConstellation(flyData.abbr);
        break;
      case 'bright-star':
        flyToBrightStar(flyData.position, flyData.hr);
        break;
      case 'system':
        flyToSystem(flyData.system);
        break;
    }
  }, []);

  return (
    <Hud renderPriority={3}>
      <PerspectiveCamera makeDefault position={[0, 4, 24]} fov={40} />
      <ambientLight intensity={0.1} />

      <CameraControls
        ref={controlsRef}
        makeDefault
        dollySpeed={0}
        truckSpeed={0}
        azimuthRotateSpeed={0.5}
        polarRotateSpeed={0.5}
        smoothTime={0.3}
        onControlStart={() => useMinimapStore.getState().setGlobeInteracting(true)}
        onControlEnd={() => useMinimapStore.getState().setGlobeInteracting(false)}
      />

      {/* Globe — holographic layered sphere at bottom-center */}
      <group ref={groupRef} position={[0, -3, 0]} scale={[0, 0, 0]}>

        {/* Layer 1: Outer wireframe — no raycast (markers need clicks) */}
        <mesh geometry={outerWireGeo} material={outerWireMat} renderOrder={6} raycast={() => null} />

        {/* Layer 2: Inner wireframe */}
        <mesh geometry={innerWireGeo} material={innerWireMat} renderOrder={5} raycast={() => null} />

        {/* Layer 3: Glow core */}
        <mesh geometry={coreGeo} material={coreMat} renderOrder={3} raycast={() => null} />

        {/* Layer 4: Equatorial ring */}
        <mesh geometry={ringGeo} material={ringMat} rotation={[Math.PI / 2, 0, 0]} renderOrder={7} raycast={() => null} />

        {/* Layer 5: Outer glow atmosphere */}
        <mesh geometry={glowGeo} material={glowMat} renderOrder={2} raycast={() => null} />

        {/* Surface markers */}
        <MinimapMarkers
          drillLevel={drillLevel}
          selectedId={selectedConstellation ?? selectedSystem}
          onSelect={handleMarkerSelect}
          onDoubleClick={handleMarkerDoubleClick}
        />
      </group>
    </Hud>
  );
}
