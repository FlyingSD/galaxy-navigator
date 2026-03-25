/**
 * GlobeMarkers — InstancedMesh hex markers on the holographic globe.
 *
 * ONE draw call for ALL markers. Hex geometry (CircleGeometry 6 segments).
 * Per-instance: position on sphere, scale (dot-product culling), color (distance from origin).
 * Single useFrame for all instances. Single Html tooltip for hovered instance.
 */
import { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { SpaceNode } from '../core/spaceTree';
import { useDispose } from '../hooks/useDispose';

// ── Constants ────────────────────────────────────────────────────────────

const HEX_RADIUS = 0.35;
const HEX_SEGMENTS = 6; // hexagon
const GLOBE_R = 5.02; // slightly above sphere surface

// ── Scratch objects (module-level, zero allocation in useFrame) ──────────

const _dummy = new THREE.Object3D();
const _camDir = new THREE.Vector3();
const _color = new THREE.Color();

// Colors by distance from origin (solar system)
const COLOR_NEAR = new THREE.Color('#ffd740'); // amber — close
const COLOR_MID = new THREE.Color('#00e5ff');  // cyan — medium
const COLOR_FAR = new THREE.Color('#304060');  // dark blue — far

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

  // Hex geometry — flat hexagon
  const geo = useMemo(() => {
    const g = new THREE.CircleGeometry(HEX_RADIUS, HEX_SEGMENTS);
    return g;
  }, []);
  useDispose(geo);

  // Material — additive, transparent
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexColors: true,
  }), []);
  useDispose(mat);

  // Pre-compute per-instance data: positions on sphere, normals, distance from origin
  const instanceData = useMemo(() => {
    // Solar system position on unit sphere (for distance calc)
    const solarPos = nodes.find((n) => n.id === 'solar-system')?.position ?? [0, 0, 1];
    const solarVec = new THREE.Vector3(...solarPos);

    return nodes.map((node) => {
      const [px, py, pz] = node.position;
      const pos = new THREE.Vector3(px * GLOBE_R, py * GLOBE_R, pz * GLOBE_R);
      const normal = new THREE.Vector3(px, py, pz).normalize();
      // Distance from solar system on unit sphere (0 = same position, 2 = opposite)
      const dist = new THREE.Vector3(px, py, pz).distanceTo(solarVec);
      return { pos, normal, dist };
    });
  }, [nodes]);

  // Color buffer for per-instance colors
  const colorArray = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = Math.min(1, instanceData[i].dist / 2); // 0=near, 1=far
      _color.copy(COLOR_NEAR).lerp(t < 0.5 ? COLOR_MID : COLOR_FAR, t < 0.5 ? t * 2 : (t - 0.5) * 2);
      arr[i * 3] = _color.r;
      arr[i * 3 + 1] = _color.g;
      arr[i * 3 + 2] = _color.b;
    }
    return arr;
  }, [count, instanceData]);

  // Set instance colors
  useEffect(() => {
    if (!meshRef.current) return;
    const colorAttr = new THREE.InstancedBufferAttribute(colorArray, 3);
    meshRef.current.instanceColor = colorAttr;
    meshRef.current.instanceColor.needsUpdate = true;
  }, [colorArray, mat]);

  // Set initial transforms
  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      const { pos } = instanceData[i];
      _dummy.position.copy(pos);
      // Orient hex tangent to sphere (face outward)
      _dummy.lookAt(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [count, instanceData]);

  // ── useFrame: dot-product culling + selected pulse ─────────────────────

  useFrame(({ camera }) => {
    if (!meshRef.current) return;

    // Camera direction (from camera toward globe center)
    _camDir.set(0, 0, -1).applyQuaternion(camera.quaternion);

    for (let i = 0; i < count; i++) {
      const { pos, normal: nrm } = instanceData[i];

      // Dot product: front-facing > 0, back-facing < 0
      const dot = nrm.dot(_camDir);
      const visible = dot < -0.05; // negative means facing camera (normal points outward, cam looks inward)

      _dummy.position.copy(pos);
      _dummy.lookAt(0, 0, 0);

      if (!visible) {
        _dummy.scale.setScalar(0.001); // hide
      } else {
        // Scale: selected = pulse, hovered = bigger, normal = 1
        const isSelected = nodes[i].id === selectedId;
        const isHovered = i === hoveredIdx;
        let s = 1;
        if (isSelected) s = 1.2 + Math.sin(Date.now() * 0.004) * 0.15;
        else if (isHovered) s = 1.4;
        _dummy.scale.setScalar(s);
      }

      _dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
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

  // ── Tooltip for hovered instance ───────────────────────────────────────

  const hoveredNode = hoveredIdx != null ? nodes[hoveredIdx] : null;
  const hoveredPos = hoveredIdx != null ? instanceData[hoveredIdx]?.pos : null;

  const TYPE_SYMBOLS: Record<string, string> = {
    constellation: '⟡', system: '✦', star: '★', planet: '●',
    nebula: '◈', dso: '◇', info: '◎', galaxy: '☉',
  };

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

      {/* Single tooltip for hovered marker */}
      {hoveredNode && hoveredPos && (
        <Html
          position={[hoveredPos.x, hoveredPos.y + HEX_RADIUS + 0.3, hoveredPos.z]}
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
