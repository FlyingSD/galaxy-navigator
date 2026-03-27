/**
 * HoloMinimap — Holographic navigation globe with recursive drill-down.
 *
 * VoronoiShell: plates ARE the sphere (no separate sphere mesh).
 * CameraControls for rotation + animated fly-to on drill.
 * SpaceNode tree drives data at every level.
 */
import { useRef, useCallback, useEffect, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Hud, PerspectiveCamera, CameraControls, Html } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { useMinimapStore } from '../stores/useMinimapStore';
import { usePanelStore, type SelectedObject } from '../stores/usePanelStore';
import { VoronoiShell } from './VoronoiShell';
import { getGalaxyTree, resolveNode, type SpaceNode } from '../core/spaceTree';
import {
  flyToConstellation,
  flyToBrightStar,
} from '../core/navigationHandlers';
import { flyToTarget } from '../core/flyTo';
import { BRIGHT_STARS } from '../data/brightStars';
import { HR_TO_SYSTEM } from '../data/starSystems';
import { PLANETS } from '../data/planets';
import { planetPositions } from '../core/planetPositions';

// ── Constants ────────────────────────────────────────────────────────────

const DEFAULT_CAM_POS: [number, number, number] = [0, 0, 15];
const GLOBE_CENTER: [number, number, number] = [0, 0, 0];
const GLOBE_RADIUS = 5.0;

// ── Scratch ──────────────────────────────────────────────────────────────

const _scale = new THREE.Vector3();
const _plateDir = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();

// ── Derive "you are here" from app state ─────────────────────────────────

/**
 * Maps the 3D scene state → SpaceNode id at a given drill level.
 * Returns the id of the node the user is currently "inside" on the globe.
 *
 * Drill level 0 (galaxy children): solar-system | constellation abbr
 * Drill level 1 (constellation/system children): system id | star id | planet id
 * Drill level 2+ (system children): planet id | star id
 */
function getCurrentLocationId(drillPath: string[]): string | null {
  const { activeScene, selectedPlanet, focusedConstellation, viewingConstellation, viewingStar } =
    useAppStore.getState();
  const depth = drillPath.length - 1; // 0 = galaxy level

  if (depth === 0) {
    // Galaxy level — which top-level child are we in?
    if (activeScene.type === 'star-detail') return activeScene.systemId;
    if (activeScene.type === 'constellation-detail') return activeScene.abbr;
    if (viewingStar) return viewingStar;
    if (viewingConstellation) return viewingConstellation;
    if (focusedConstellation) return focusedConstellation;
    return 'solar-system'; // default — we're in the solar system
  }

  if (depth === 1) {
    // Inside a constellation or solar-system — which child?
    const parentId = drillPath[1]; // e.g. 'solar-system' or 'Ori'
    if (parentId === 'solar-system' && selectedPlanet) {
      return `planet-${selectedPlanet.name}`;
    }
    if (activeScene.type === 'star-detail') return activeScene.systemId;
    if (viewingStar) return viewingStar;
    return null;
  }

  if (depth >= 2) {
    // Inside a star system — which planet/star?
    if (selectedPlanet) return `planet-${selectedPlanet.name}`;
    return null;
  }

  return null;
}

// ── Entry point ──────────────────────────────────────────────────────────

export function HoloMinimap() {
  const visible = useMinimapStore((s) => s.visible);
  if (!visible) return null;
  return <HoloMinimapInner />;
}

// ── Main component ───────────────────────────────────────────────────────

function HoloMinimapInner() {
  const groupRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<CameraControlsImpl>(null);
  const scaleProgress = useRef(0);
  const locationCentroidRef = useRef<THREE.Vector3 | null>(null);
  /** True while slerp animation is running toward target quaternion */
  const isAnimating = useRef(false);

  const drillPath = useMinimapStore((s) => s.drillPath);
  const selectedId = useMinimapStore((s) => s.selectedId);
  const highlightedId = useMinimapStore((s) => s.highlightedId);
  const trackingState = useMinimapStore((s) => s.trackingState);
  const drillDepth = drillPath.length - 1;

  // Subscribe to app state changes that affect "you are here"
  const activeScene = useAppStore((s) => s.activeScene);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const viewingStar = useAppStore((s) => s.viewingStar);

  // Resolve current node from tree
  const tree = useMemo(() => getGalaxyTree(), []);
  const currentNode = useMemo(() => resolveNode(tree, drillPath), [tree, drillPath]);

  // Derive "you are here" node id at current drill level
  const currentLocationId = useMemo(
    () => getCurrentLocationId(drillPath),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drillPath, activeScene, selectedPlanet, focusedConstellation, viewingConstellation, viewingStar],
  );

  // Find the "you are here" node among current children
  const locationNode = useMemo(
    () => currentNode.children.find((c) => c.id === currentLocationId) ?? null,
    [currentNode.children, currentLocationId],
  );

  // Staggered shell appear on drill change (skip on first mount)
  const [shellVisible, setShellVisible] = useState(true);
  const drillKey = drillPath.join('/');
  const isFirstMount = useRef(true);
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return; // don't stagger on first mount — need VoronoiShell to write centroid immediately
    }
    const t1 = setTimeout(() => setShellVisible(false), 0);
    const t2 = setTimeout(() => setShellVisible(true), 120);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [drillKey]);

  // ── Scale animation + event-driven auto-rotate ─────────────────────────

  useFrame((_state, dt) => {
    if (!groupRef.current) return;

    // Scale-in animation
    scaleProgress.current = Math.min(1, scaleProgress.current + dt * 2.5);
    const eased = 1 - Math.pow(1 - scaleProgress.current, 3);
    _scale.setScalar(eased);
    groupRef.current.scale.copy(_scale);

    // Auto-rotate ONLY in tracking mode and while animation is active
    if (trackingState !== 'tracking' || !isAnimating.current) return;

    const centroid = locationCentroidRef.current;
    if (!centroid) return;

    // Direction from globe center to the actual plate centroid (local space)
    _plateDir.copy(centroid).normalize();

    // Use the KNOWN rest camera direction, NOT state.camera.position.
    // CameraControls animates the camera to DEFAULT_CAM_POS asynchronously,
    // so state.camera.position may be mid-transition and yield a wrong direction.
    // DEFAULT_CAM_POS is [0, 0, 15] → normalized = (0, 0, 1).
    _camDir.set(0, 0, 1);

    // Target rotation that aligns plate centroid → camera direction
    _targetQuat.setFromUnitVectors(_plateDir, _camDir);

    // Snap instantly while globe is still scaling in (first ~200ms)
    if (scaleProgress.current < 0.5) {
      groupRef.current.quaternion.copy(_targetQuat);
      return;
    }

    // Slerp toward target (~300ms convergence)
    groupRef.current.quaternion.slerp(_targetQuat, 1 - Math.pow(0.001, dt));

    // Stop animating when close enough (dot product ≈ 1)
    const dot = groupRef.current.quaternion.dot(_targetQuat);
    if (dot > 0.9995) {
      groupRef.current.quaternion.copy(_targetQuat);
      isAnimating.current = false;
    }
  });

  useEffect(() => { scaleProgress.current = 0; }, []);

  // ── Trigger tracking animation on open ─────────────────────────────────

  useEffect(() => {
    if (!controlsRef.current) return;
    void controlsRef.current.setLookAt(
      DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
      GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
      false,
    );
    isAnimating.current = true;
  }, []);

  // ── Trigger tracking animation on location change ──────────────────────
  // Navigation event overrides FREE_LOOK (user flew somewhere, they care about the destination)

  const prevLocationId = useRef(currentLocationId);
  useEffect(() => {
    if (currentLocationId !== prevLocationId.current) {
      // Location actually changed → override free_look, snap to new plate
      prevLocationId.current = currentLocationId;
      useMinimapStore.getState().setTrackingState('tracking');
      isAnimating.current = true;
      // Reset camera to default position so group quaternion aligns correctly
      if (controlsRef.current) {
        void controlsRef.current.setLookAt(
          DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
          GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
          true,
        );
      }
    } else if (trackingState === 'tracking') {
      isAnimating.current = true;
      // Recenter button pressed → also reset camera to default position
      if (controlsRef.current) {
        void controlsRef.current.setLookAt(
          DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
          GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
          true,
        );
      }
    }
  }, [currentLocationId, trackingState]);

  // ── Trigger tracking animation on drill change ─────────────────────────

  useEffect(() => {
    if (!controlsRef.current) return;
    void controlsRef.current.setLookAt(
      DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
      GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
      true,
    );
    // Re-engage tracking on drill (user chose to explore within the globe)
    useMinimapStore.getState().setTrackingState('tracking');
    isAnimating.current = true;
  }, [drillPath, drillDepth]);

  // ── Auto-collapse on flight ────────────────────────────────────────────

  const flyTarget = useAppStore((s) => s.flyTarget);
  useEffect(() => {
    if (flyTarget) useMinimapStore.getState().collapse();
  }, [flyTarget]);

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleClick = useCallback((node: SpaceNode) => {
    if (node.children.length > 0) {
      useMinimapStore.getState().drillIn(node.id);
    } else {
      useMinimapStore.getState().select(node.id);
    }
    // Open Codex with node info (map SpaceNode type → SelectedObject type)
    const typeMap: Record<string, SelectedObject['type']> = {
      constellation: 'constellation', system: 'star', star: 'star',
      planet: 'planet', nebula: 'dso', dso: 'dso', info: 'dso', galaxy: 'dso',
    };
    const rgbMap: Record<string, [number, number, number]> = {
      constellation: [232, 168, 64], system: [62, 218, 224], star: [232, 168, 64],
      planet: [74, 222, 128], nebula: [224, 96, 85], dso: [224, 96, 85],
      info: [62, 218, 224], galaxy: [62, 218, 224],
    };
    usePanelStore.getState().selectObject({
      label: node.nameBg,
      type: typeMap[node.type] ?? 'dso',
      rgb: rgbMap[node.type] ?? [62, 218, 224],
    });
    usePanelStore.getState().open('codex');
  }, []);

  const handleFly = useCallback((node: SpaceNode) => {
    useMinimapStore.getState().collapse();
    flyToNode(node);
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <Hud renderPriority={3}>
      <PerspectiveCamera makeDefault position={DEFAULT_CAM_POS} fov={40} />
      <ambientLight intensity={0.15} />

      <CameraControls
        ref={controlsRef}
        makeDefault
        dollySpeed={0}
        truckSpeed={0}
        azimuthRotateSpeed={0.5}
        polarRotateSpeed={0.5}
        smoothTime={0.3}
        onControlStart={() => {
          useMinimapStore.getState().setTrackingState('free_look');
          isAnimating.current = false;
          useMinimapStore.getState().setGlobeInteracting(true);
        }}
        onControlEnd={() => {
          useMinimapStore.getState().setGlobeInteracting(false);
        }}
      />

      {/* Breadcrumb above globe — outside group so it doesn't rotate */}
      {drillDepth > 0 && <GlobeBreadcrumb drillPath={drillPath} tree={tree} />}

      <group ref={groupRef} position={GLOBE_CENTER} scale={[0, 0, 0]}>
        {/* The Voronoi plates ARE the globe */}
        {shellVisible && (
          <VoronoiShell
            nodes={currentNode.children}
            selectedId={selectedId}
            highlightedId={highlightedId}
            currentLocationId={currentLocationId}
            locationCentroidRef={locationCentroidRef}
            drillDepth={drillDepth}
            onClick={handleClick}
            onFly={handleFly}
          />
        )}

        {/* "You are here" marker — positioned at actual plate centroid */}
        {locationNode && <YouAreHereMarker centroidRef={locationCentroidRef} />}

      </group>

      {/* Recenter button — fixed screen position, outside rotating group */}
      {trackingState === 'free_look' && <RecenterButton />}
    </Hud>
  );
}

// ── "You Are Here" marker ────────────────────────────────────────────────

const _markerPos = new THREE.Vector3();

function YouAreHereMarker({ centroidRef }: { centroidRef: React.RefObject<THREE.Vector3 | null> }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current || !centroidRef.current) return;
    _markerPos.copy(centroidRef.current).normalize().multiplyScalar(GLOBE_RADIUS + 0.4);
    groupRef.current.position.copy(_markerPos);
  });

  return (
    <group ref={groupRef}>
      <Html
        center
        style={{ pointerEvents: 'none', whiteSpace: 'nowrap' }}
        zIndexRange={[20, 0]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%',
            background: '#3edae0',
            boxShadow: '0 0 8px rgba(62,218,224,0.6), 0 0 16px rgba(62,218,224,0.3)',
            animation: 'neon-pulse 2s ease-in-out infinite',
          }} />
          <span style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '0.12em',
            color: '#3edae0', textTransform: 'uppercase',
            fontFamily: "'JetBrains Mono', monospace",
            textShadow: '0 0 8px rgba(62,218,224,0.5)',
          }}>ВИЕ СТЕ ТУК</span>
        </div>
      </Html>
    </group>
  );
}

// ── Globe breadcrumb (visible when drilled in) ──────────────────────────

function GlobeBreadcrumb({ drillPath, tree }: { drillPath: string[]; tree: SpaceNode }) {
  // Build display segments from drill path
  const segments = useMemo(() => {
    const result: { id: string; label: string; pathIndex: number }[] = [];
    let node = tree;
    for (let i = 0; i < drillPath.length; i++) {
      if (i === 0) {
        result.push({ id: 'galaxy', label: 'Галактика', pathIndex: 0 });
      } else {
        const child = node.children.find((c) => c.id === drillPath[i]);
        if (child) {
          result.push({ id: child.id, label: child.nameBg, pathIndex: i });
          node = child;
        }
      }
    }
    return result;
  }, [drillPath, tree]);

  const handleClick = useCallback((pathIndex: number) => {
    // Navigate to this level by setting drillPath to path[0..pathIndex]
    const newPath = useMinimapStore.getState().drillPath.slice(0, pathIndex + 1);
    // Use goHome for root, or manually set for other levels
    if (pathIndex === 0) {
      useMinimapStore.getState().goHome();
    } else {
      // Drill out to specific level — set drillPath directly
      // We need to go to the path up to pathIndex
      const store = useMinimapStore.getState();
      const currentPath = store.drillPath;
      if (newPath.length < currentPath.length) {
        // Pop levels until we reach the target
        let pops = currentPath.length - newPath.length;
        while (pops-- > 0) store.drillOut();
      }
    }
  }, []);

  return (
    <Html
      position={[0, GLOBE_RADIUS + 1.5, 0]}
      center
      zIndexRange={[40, 0]}
      style={{ pointerEvents: 'auto' }}
    >
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 10,
        whiteSpace: 'nowrap',
      }}>
        {segments.map((seg, i) => {
          const isLast = i === segments.length - 1;
          return (
            <span key={seg.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {i > 0 && <span style={{ color: 'rgba(255,255,255,0.2)' }}>›</span>}
              {isLast ? (
                <span style={{
                  color: 'rgba(62, 218, 224, 0.9)',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                }}>{seg.label}</span>
              ) : (
                <span
                  onClick={() => handleClick(seg.pathIndex)}
                  style={{
                    color: 'rgba(62, 218, 224, 0.5)',
                    fontWeight: 500,
                    letterSpacing: '0.06em',
                    cursor: 'pointer',
                    transition: 'color 0.15s',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(62, 218, 224, 0.9)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(62, 218, 224, 0.5)'; }}
                >{seg.label}</span>
              )}
            </span>
          );
        })}
      </div>
    </Html>
  );
}

// ── Recenter button (visible in FREE_LOOK) ───────────────────────────────

// Fixed screen position: always at viewport center-bottom regardless of camera rotation
const recenterCalcPos = (_el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }) => {
  void camera; // unused but required by signature
  return [size.width / 2, size.height * 0.92];
};

function RecenterButton() {
  const handleClick = useCallback(() => {
    useMinimapStore.getState().recenter();
  }, []);

  return (
    <Html
      position={[0, 0, 0]}
      calculatePosition={recenterCalcPos}
      zIndexRange={[30, 0]}
      style={{ pointerEvents: 'auto', transform: 'translate(-50%, -50%)' }}
    >
      <button
        onClick={handleClick}
        style={{
          background: 'rgba(6, 10, 18, 0.85)',
          border: '1px solid rgba(62, 218, 224, 0.4)',
          borderRadius: 4,
          padding: '4px 10px',
          cursor: 'pointer',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 10,
          fontWeight: 600,
          color: 'rgba(62, 218, 224, 0.9)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'rgba(62, 218, 224, 0.8)';
          e.currentTarget.style.color = '#fff';
          e.currentTarget.style.textShadow = '0 0 8px rgba(62,218,224,0.6)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'rgba(62, 218, 224, 0.4)';
          e.currentTarget.style.color = 'rgba(62, 218, 224, 0.9)';
          e.currentTarget.style.textShadow = 'none';
        }}
      >
        ⊕ Центрирай
      </button>
    </Html>
  );
}

// ── Fly to node in 3D scene ──────────────────────────────────────────────

const _flyPos = new THREE.Vector3();

function flyToNode(node: SpaceNode): void {
  const store = useAppStore.getState();

  switch (node.type) {
    case 'constellation':
      flyToConstellation(node.id);
      return;

    case 'system': {
      if (node.id === 'solar-system') {
        // Fly home to solar system
        if (store.activeScene.type !== 'galaxy') store.swapToGalaxy();
        flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце' });
        return;
      }
      // Star system — find its bright star and fly there
      const hr = Object.entries(HR_TO_SYSTEM).find(([, sysId]) => sysId === node.id)?.[0];
      if (hr) {
        const star = BRIGHT_STARS.find((s) => s.hr === Number(hr));
        if (star) {
          flyToBrightStar(star.position, star.hr);
          return;
        }
      }
      flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: node.nameBg });
      return;
    }

    case 'planet': {
      // Solar system planet — fly to its live orbital position
      const planetName = node.id.replace('planet-', '');
      const planet = PLANETS.find((p) => p.name === planetName);
      if (planet) {
        const pos = planetPositions.get(planet.name);
        if (pos) {
          if (store.activeScene.type !== 'galaxy') store.swapToGalaxy();
          _flyPos.copy(pos).add(new THREE.Vector3(0, planet.radius * 3, planet.radius * 5));
          flyToTarget({
            position: _flyPos.clone(),
            lookAt: pos.clone(),
            label: planet.nameBg ?? planet.name,
          });
          store.selectPlanet(planet);
          return;
        }
      }
      return;
    }

    case 'star': {
      // Standalone bright star — find by HR number in id
      const hrMatch = node.id.match(/^star-(\d+)$/);
      if (hrMatch) {
        const star = BRIGHT_STARS.find((s) => s.hr === Number(hrMatch[1]));
        if (star) {
          flyToBrightStar(star.position, star.hr);
          return;
        }
      }
      return;
    }

    case 'nebula':
    case 'dso':
    case 'info':
      // No direct navigation for these yet — just open Codex
      return;

    default:
      return;
  }
}
