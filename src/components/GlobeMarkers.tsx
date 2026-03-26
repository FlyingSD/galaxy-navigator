/**
 * GlobeMarkers — InstancedMesh hex EDGE markers on the holographic globe.
 *
 * Each marker is a hexagonal RING (edges only, no fill).
 * Color by distance from solar system: amber(near) → cyan(mid) → blue(far).
 * Depth offset: near hexes at r=5.05, far at r=4.95 (topographic effect).
 * ONE draw call. Single useFrame for dot-product culling.
 */
import { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { SpaceNode } from '../core/spaceTree';
import { useDispose } from '../hooks/useDispose';

// ── Constants ────────────────────────────────────────────────────────────

const HEX_OUTER = 0.45;
const HEX_INNER = 0.38; // thin ring = edge-only hex
const HEX_SEGMENTS = 6;
const GLOBE_R_NEAR = 5.08;  // close to solar system — "pops out"
const GLOBE_R_FAR = 4.92;   // far from solar system — "sinks in"

// ── Scratch (module-level, zero alloc in useFrame) ───────────────────────

const _dummy = new THREE.Object3D();
const _camPos = new THREE.Vector3();
const _globeCenter = new THREE.Vector3();
const _color = new THREE.Color();

// Distance-based colors
const COLOR_NEAR = new THREE.Color('#ff9920'); // amber
const COLOR_MID = new THREE.Color('#00e5ff');  // cyan
const COLOR_FAR = new THREE.Color('#2244aa');  // deep blue

const TYPE_SYMBOLS: Record<string, string> = {
  constellation: '⟡', system: '✦', star: '★', planet: '●',
  nebula: '◈', dso: '◇', info: '◎', galaxy: '☉',
};

// ── Types ────────────────────────────────────────────────────────────────

interface GlobeMarkersProps {
  nodes: SpaceNode[];
  selectedId: string | null;
  onClick: (node: SpaceNode) => void;
  onDoubleClick: (node: SpaceNode) => void;
}

// ── Component ────────────────────────────────────────────────────────────

export function GlobeMarkers({ nodes, selectedId, onClick, onDoubleClick }: GlobeMarkersProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const count = nodes.length;

  // Hex RING geometry — edges only, no fill
  const geo = useMemo(() => new THREE.RingGeometry(HEX_INNER, HEX_OUTER, HEX_SEGMENTS), []);
  useDispose(geo);

  // Material — additive glow, NO fill
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), []);
  useDispose(mat);

  // Pre-compute: position (with depth offset), normal, distance, color
  const instanceData = useMemo(() => {
    const solarNode = nodes.find((n) => n.id === 'solar-system');
    const solarDir = solarNode
      ? new THREE.Vector3(...solarNode.position).normalize()
      : new THREE.Vector3(0, 0, 1);

    return nodes.map((node) => {
      const [px, py, pz] = node.position;
      const dir = new THREE.Vector3(px, py, pz).normalize();

      // Distance from solar system on unit sphere (0..2)
      const dist = dir.distanceTo(solarDir);
      const t = Math.min(1, dist / 1.8); // normalize to 0..1

      // Depth offset: near = pops out, far = sinks in
      const r = THREE.MathUtils.lerp(GLOBE_R_NEAR, GLOBE_R_FAR, t);
      const pos = dir.clone().multiplyScalar(r);
      const normal = dir.clone();

      // Color by distance
      if (t < 0.5) {
        _color.copy(COLOR_NEAR).lerp(COLOR_MID, t * 2);
      } else {
        _color.copy(COLOR_MID).lerp(COLOR_FAR, (t - 0.5) * 2);
      }
      const color = _color.clone();

      return { pos, normal, color, r };
    });
  }, [nodes]);

  // Set initial transforms + colors
  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      const { pos, color } = instanceData[i];
      _dummy.position.copy(pos);
      _dummy.lookAt(0, 0, 0); // tangent to sphere
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dummy.matrix);
      meshRef.current.setColorAt(i, color);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  }, [count, instanceData]);

  // ── useFrame: dot-product culling ──────────────────────────────────────

  useFrame(({ camera }) => {
    if (!meshRef.current) return;

    // Direction from globe center to camera
    _camPos.copy(camera.position);
    _globeCenter.set(0, 0, 0); // globe group is at this position in Hud local space
    _camPos.sub(_globeCenter).normalize();

    let needsColorUpdate = false;

    for (let i = 0; i < count; i++) {
      const { pos, normal, color } = instanceData[i];

      // Front-facing: normal aligns with camera direction
      const dot = normal.dot(_camPos);
      const visible = dot > 0.05;

      _dummy.position.copy(pos);
      _dummy.lookAt(0, 0, 0);

      if (!visible) {
        _dummy.scale.setScalar(0.001);
      } else {
        const isSelected = nodes[i].id === selectedId;
        const isHovered = i === hoveredIdx;
        let s = 1;
        if (isSelected) s = 1.3 + Math.sin(Date.now() * 0.004) * 0.1;
        else if (isHovered) s = 1.5;
        _dummy.scale.setScalar(s);

        // Highlight color on hover/select
        if (isHovered) {
          meshRef.current.setColorAt(i, new THREE.Color('#ffffff'));
          needsColorUpdate = true;
        } else if (isSelected) {
          meshRef.current.setColorAt(i, new THREE.Color('#ffaa00'));
          needsColorUpdate = true;
        } else {
          meshRef.current.setColorAt(i, color);
        }
      }

      _dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dummy.matrix);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (needsColorUpdate && meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  });

  // ── Pointer handlers ───────────────────────────────────────────────────

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId != null) {
      setHoveredIdx(e.instanceId);
      document.body.style.cursor = 'pointer';
    }
  }, []);

  const handlePointerOut = useCallback(() => {
    setHoveredIdx(null);
    document.body.style.cursor = 'default';
  }, []);

  const handleClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId != null && e.instanceId < nodes.length) {
      onClick(nodes[e.instanceId]);
    }
  }, [nodes, onClick]);

  const handleDblClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId != null && e.instanceId < nodes.length) {
      onDoubleClick(nodes[e.instanceId]);
    }
  }, [nodes, onDoubleClick]);

  // ── Tooltip ────────────────────────────────────────────────────────────

  const hoveredNode = hoveredIdx != null ? nodes[hoveredIdx] : null;
  const hoveredPos = hoveredIdx != null ? instanceData[hoveredIdx]?.pos : null;

  return (
    <>
      <instancedMesh
        ref={meshRef}
        args={[geo, mat, count]}
        onClick={handleClick}
        onDoubleClick={handleDblClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />

      {hoveredNode && hoveredPos && (
        <Html
          position={[hoveredPos.x * 1.1, hoveredPos.y * 1.1 + 0.4, hoveredPos.z * 1.1]}
          center
          distanceFactor={14}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div style={{
            background: 'rgba(6, 10, 18, 0.92)',
            border: '1px solid rgba(68, 204, 221, 0.35)',
            borderRadius: 3,
            padding: '4px 10px',
            whiteSpace: 'nowrap',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
            fontWeight: 600,
            color: '#44ccdd',
            textShadow: '0 0 8px rgba(68, 204, 221, 0.5)',
            letterSpacing: '0.04em',
          }}>
            {TYPE_SYMBOLS[hoveredNode.type] ?? '·'} {hoveredNode.nameBg}
            {hoveredNode.children.length > 0 ? ` (${hoveredNode.children.length})` : ''}
          </div>
        </Html>
      )}
    </>
  );
}
