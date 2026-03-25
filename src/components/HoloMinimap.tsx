/**
 * HoloMinimap — Holographic navigation globe with recursive drill-down.
 *
 * One sphere, rebuilt on drill. SpaceNode tree drives data.
 * CameraControls for rotation + animated fly-to on drill.
 * GlobeMaterial shader: fresnel rim, grid, scanlines.
 * GlobeBackdrop: dark vignette for scene separation.
 */
import { useRef, useMemo, useCallback, useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Hud, PerspectiveCamera, CameraControls } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { useMinimapStore } from '../stores/useMinimapStore';
import { usePanelStore } from '../stores/usePanelStore';
import { useDispose } from '../hooks/useDispose';
import { GlobeMaterial } from './GlobeMaterial';
import { GlobeBackdrop } from './GlobeBackdrop';
import { GlobeMarkers } from './GlobeMarkers';
import { getGalaxyTree, resolveNode, type SpaceNode } from '../core/spaceTree';
import {
  flyToConstellation,
  flyToBrightStar,
} from '../core/navigationHandlers';
import { flyToTarget } from '../core/flyTo';
import { BRIGHT_STARS } from '../data/brightStars';
import { HR_TO_SYSTEM } from '../data/starSystems';

// ── Constants ────────────────────────────────────────────────────────────

const GLOBE_RADIUS = 5;
const GLOBE_SEGMENTS = 64;
const DEFAULT_CAM_POS: [number, number, number] = [0, 4, 15];
const GLOBE_CENTER: [number, number, number] = [0, -3, 0];

// ── Scratch ──────────────────────────────────────────────────────────────

const _scale = new THREE.Vector3();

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

  const drillPath = useMinimapStore((s) => s.drillPath);
  const selectedId = useMinimapStore((s) => s.selectedId);
  const drillDepth = drillPath.length - 1;

  // Resolve current node from tree
  const tree = useMemo(() => getGalaxyTree(), []);
  const currentNode = useMemo(() => resolveNode(tree, drillPath), [tree, drillPath]);

  // Staggered marker appear — brief delay on drill change
  const [markersVisible, setMarkersVisible] = useState(true);
  const drillKey = drillPath.join('/');
  useEffect(() => {
    setMarkersVisible(false);
    const t = setTimeout(() => setMarkersVisible(true), 150);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillKey]);

  // Sphere geometry (reused)
  const sphereGeo = useMemo(() => new THREE.SphereGeometry(GLOBE_RADIUS, GLOBE_SEGMENTS, GLOBE_SEGMENTS), []);
  useDispose(sphereGeo);

  // ── Scale animation (expand from 0) ────────────────────────────────────

  useFrame((_, dt) => {
    if (!groupRef.current) return;
    scaleProgress.current = Math.min(1, scaleProgress.current + dt * 2.5);
    const eased = 1 - Math.pow(1 - scaleProgress.current, 3);
    _scale.setScalar(eased);
    groupRef.current.scale.copy(_scale);
  });

  useEffect(() => { scaleProgress.current = 0; }, []);

  // ── Camera fly-to on drill ─────────────────────────────────────────────

  useEffect(() => {
    if (!controlsRef.current) return;
    void controlsRef.current.setLookAt(
      DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
      GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
      false,
    );
  }, []);

  // Find the drilled child's position and fly camera there
  useEffect(() => {
    if (!controlsRef.current) return;
    if (drillDepth > 0) {
      // Find position of the last drilled node on its parent sphere
      const parentNode = drillDepth >= 2 ? resolveNode(tree, drillPath.slice(0, -1)) : tree;
      const childId = drillPath[drillPath.length - 1];
      const child = parentNode.children.find((c) => c.id === childId);
      const [px, py, pz] = child?.position ?? [0, 0, 1];

      // Camera moves toward the marker — globe nearly fills screen
      // Edges touch left panel + codex boundaries
      const zoomDist = 15;
      const camX = GLOBE_CENTER[0] + px * zoomDist;
      const camY = GLOBE_CENTER[1] + py * zoomDist;
      const camZ = GLOBE_CENTER[2] + pz * zoomDist;
      void controlsRef.current.setLookAt(
        camX, camY, camZ,
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true,
      );
    } else {
      // Overview
      void controlsRef.current.setLookAt(
        DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true,
      );
    }
  }, [drillPath, drillDepth, tree]);

  // Auto-collapse on flight
  const flyTarget = useAppStore((s) => s.flyTarget);
  useEffect(() => {
    if (flyTarget) useMinimapStore.getState().collapse();
  }, [flyTarget]);

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleMarkerClick = useCallback((node: SpaceNode) => {
    if (node.children.length > 0) {
      // Has children → drill in
      useMinimapStore.getState().drillIn(node.id);
    } else {
      // Leaf node → select for Codex
      useMinimapStore.getState().select(node.id);
    }
    usePanelStore.getState().open('atlas');
  }, []);

  const handleMarkerDblClick = useCallback((node: SpaceNode) => {
    useMinimapStore.getState().collapse();
    // Navigate in 3D scene based on node type
    flyToNode(node);
  }, []);

  // Determine node type for shader
  const nodeType = currentNode.type === 'galaxy' ? 'galaxy' : currentNode.type;

  return (
    <Hud renderPriority={3}>
      <PerspectiveCamera makeDefault position={[0, 4, 15]} fov={40} />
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

      <group ref={groupRef} position={GLOBE_CENTER} scale={[0, 0, 0]}>
        {/* Dark backdrop — scene separation */}
        <GlobeBackdrop radius={GLOBE_RADIUS} />

        {/* Holographic sphere */}
        <mesh geometry={sphereGeo} raycast={() => null}>
          <GlobeMaterial depth={drillDepth} nodeType={nodeType} />
        </mesh>

        {/* Instanced hex markers — 1 draw call */}
        {markersVisible && (
          <GlobeMarkers
            nodes={currentNode.children}
            selectedId={selectedId}
            onClick={handleMarkerClick}
            onDoubleClick={handleMarkerDblClick}
          />
        )}
      </group>
    </Hud>
  );
}

// ── Fly to node in 3D scene ──────────────────────────────────────────────

function flyToNode(node: SpaceNode): void {
  if (node.type === 'constellation') {
    flyToConstellation(node.id);
  } else if (node.type === 'system') {
    // Find HR for this system to use flyToBrightStar
    const hr = Object.entries(HR_TO_SYSTEM).find(([, sysId]) => sysId === node.id)?.[0];
    if (hr) {
      const star = BRIGHT_STARS.find((s) => s.hr === Number(hr));
      if (star) {
        flyToBrightStar(star.position, star.hr);
        return;
      }
    }
    flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: node.nameBg });
  } else if (node.id === 'solar-system') {
    flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце' });
  }
}
