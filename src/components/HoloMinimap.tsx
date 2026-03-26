/**
 * HoloMinimap — Holographic navigation globe with recursive drill-down.
 *
 * VoronoiShell: plates ARE the sphere (no separate sphere mesh).
 * CameraControls for rotation + animated fly-to on drill.
 * SpaceNode tree drives data at every level.
 */
import { useRef, useCallback, useEffect, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Hud, PerspectiveCamera, CameraControls } from '@react-three/drei';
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

// ── Constants ────────────────────────────────────────────────────────────

const DEFAULT_CAM_POS: [number, number, number] = [0, 0, 15];
const GLOBE_CENTER: [number, number, number] = [0, 0, 0];
const DRILL_CAM_DIST = 15; // same distance as overview — globe stays same size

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
  const highlightedId = useMinimapStore((s) => s.highlightedId);
  const drillDepth = drillPath.length - 1;

  // Resolve current node from tree
  const tree = useMemo(() => getGalaxyTree(), []);
  const currentNode = useMemo(() => resolveNode(tree, drillPath), [tree, drillPath]);

  // Staggered shell appear on drill change
  const [shellVisible, setShellVisible] = useState(true);
  const drillKey = drillPath.join('/');
  useEffect(() => {
    setShellVisible(false);
    const t = setTimeout(() => setShellVisible(true), 120);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillKey]);

  // ── Scale animation (expand from 0 on mount) ──────────────────────────

  useFrame((_, dt) => {
    if (!groupRef.current) return;
    scaleProgress.current = Math.min(1, scaleProgress.current + dt * 2.5);
    const eased = 1 - Math.pow(1 - scaleProgress.current, 3);
    _scale.setScalar(eased);
    groupRef.current.scale.copy(_scale);
  });

  useEffect(() => { scaleProgress.current = 0; }, []);

  // ── Camera: initial position ───────────────────────────────────────────

  useEffect(() => {
    if (!controlsRef.current) return;
    void controlsRef.current.setLookAt(
      DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
      GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
      false,
    );
  }, []);

  // ── Camera: fly-to on drill change ─────────────────────────────────────

  useEffect(() => {
    if (!controlsRef.current) return;
    if (drillDepth > 0) {
      // Find drilled child's position on parent sphere → fly camera there
      const parentNode = drillDepth >= 2 ? resolveNode(tree, drillPath.slice(0, -1)) : tree;
      const childId = drillPath[drillPath.length - 1];
      const child = parentNode.children.find((c) => c.id === childId);
      const [px, py, pz] = child?.position ?? [0, 0, 1];
      const dir = new THREE.Vector3(px, py, pz).normalize();

      void controlsRef.current.setLookAt(
        dir.x * DRILL_CAM_DIST, dir.y * DRILL_CAM_DIST, dir.z * DRILL_CAM_DIST,
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true,
      );
    } else {
      void controlsRef.current.setLookAt(
        DEFAULT_CAM_POS[0], DEFAULT_CAM_POS[1], DEFAULT_CAM_POS[2],
        GLOBE_CENTER[0], GLOBE_CENTER[1], GLOBE_CENTER[2],
        true,
      );
    }
  }, [drillPath, drillDepth, tree]);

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

  const handleDblClick = useCallback((node: SpaceNode) => {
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
        onControlStart={() => useMinimapStore.getState().setGlobeInteracting(true)}
        onControlEnd={() => useMinimapStore.getState().setGlobeInteracting(false)}
      />

      <group ref={groupRef} position={GLOBE_CENTER} scale={[0, 0, 0]}>
        {/* The Voronoi plates ARE the globe */}
        {shellVisible && (
          <VoronoiShell
            nodes={currentNode.children}
            selectedId={selectedId}
            highlightedId={highlightedId}
            drillDepth={drillDepth}
            onClick={handleClick}
            onDoubleClick={handleDblClick}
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
