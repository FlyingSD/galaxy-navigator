/**
 * VoronoiShell — The globe IS the plates.
 *
 * IcosahedronGeometry faces clustered by nearest SpaceNode seed point (Voronoi).
 * Each cluster = one curved surface plate with EdgesGeometry borders.
 * Hover: plate pops out, color floods from bottom. Click: drill or select.
 * Single useFrame for all plates. No separate sphere underneath.
 *
 * Visual hierarchy: cool→warm temperature shift per drill depth.
 * Idle edges use LEVEL color, hover reveals NODE TYPE identity color.
 */
import { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { easing } from 'maath';
import type { SpaceNode } from '../core/spaceTree';

// ── Constants ────────────────────────────────────────────────────────────

const GLOBE_RADIUS = 5.0;

const TYPE_SYMBOLS: Record<string, string> = {
  constellation: '⟡', system: '✦', star: '★', planet: '●',
  nebula: '◈', dso: '◇', info: '◎', galaxy: '☉',
};

// ── Module-level scratch (zero allocation in useFrame) ───────────────────

const _targetPos = new THREE.Vector3();
const _hoverColor = new THREE.Color();
const _levelColor = new THREE.Color();
const _labelDir = new THREE.Vector3();
const _camDirV = new THREE.Vector3();

// ── Visual hierarchy: cool→warm temperature shift per drill depth ────────

// Level palette: idle edge color + glow settings per drill depth
// L0 Galaxy = cool blue (vast, distant)
// L1 Constellation = teal (transitional)
// L2+ System/Planet = warm amber (intimate, detailed)
interface LevelPalette {
  edgeColor: THREE.Color;    // idle edge color for this level
  edgeOpacity: number;       // idle edge opacity
  faceColor: number;         // idle face hex color
  faceOpacity: number;       // idle face opacity
  hoverFaceFlood: number;    // how much category color floods face on hover (0..1)
  tooltipRgb: string;        // tooltip border/text color
}

const LEVEL_PALETTES: LevelPalette[] = [
  // L0 — Galaxy: cool blue, subtle glow
  {
    edgeColor: new THREE.Color('#3B7EC8'),
    edgeOpacity: 0.55,
    faceColor: 0x020510,
    faceOpacity: 0.85,
    hoverFaceFlood: 0.35,
    tooltipRgb: '59, 126, 200',
  },
  // L1 — Constellation: teal, medium glow
  {
    edgeColor: new THREE.Color('#5BC0BE'),
    edgeOpacity: 0.65,
    faceColor: 0x040810,
    faceOpacity: 0.85,
    hoverFaceFlood: 0.4,
    tooltipRgb: '91, 192, 190',
  },
  // L2+ — System/Planet: warm amber, strong glow
  {
    edgeColor: new THREE.Color('#D89840'),
    edgeOpacity: 0.7,
    faceColor: 0x080808,
    faceOpacity: 0.85,
    hoverFaceFlood: 0.45,
    tooltipRgb: '216, 152, 64',
  },
];

// Node type → identity color (revealed on hover, matches MainHUD categories)
const TYPE_COLORS: Record<string, THREE.Color> = {
  constellation: new THREE.Color(232 / 255, 168 / 255, 64 / 255),  // amber — Съзвездия
  system:        new THREE.Color(62 / 255, 218 / 255, 224 / 255),  // cyan  — Слънчева система
  star:          new THREE.Color(232 / 255, 168 / 255, 64 / 255),  // amber — stars within constellations
  planet:        new THREE.Color(74 / 255, 222 / 255, 128 / 255),  // green — планети
  nebula:        new THREE.Color(224 / 255, 96 / 255, 85 / 255),   // red   — Дълбок космос
  dso:           new THREE.Color(224 / 255, 96 / 255, 85 / 255),   // red   — Дълбок космос
  galaxy:        new THREE.Color(62 / 255, 218 / 255, 224 / 255),  // cyan
  info:          new THREE.Color(62 / 255, 218 / 255, 224 / 255),  // cyan
};
const DEFAULT_TYPE_COLOR = new THREE.Color(0.5, 0.5, 0.6);

// ── Types ────────────────────────────────────────────────────────────────

interface PlateData {
  nodeIndex: number;
  geometry: THREE.BufferGeometry;
  edgesGeometry: THREE.BufferGeometry;
  centroid: THREE.Vector3;
  identityColor: THREE.Color; // node type color (revealed on hover)
}

interface VoronoiShellProps {
  nodes: SpaceNode[];
  selectedId: string | null;
  highlightedId: string | null;
  currentLocationId: string | null;
  /** Ref written by VoronoiShell with the centroid of the currentLocation plate */
  locationCentroidRef: React.RefObject<THREE.Vector3 | null>;
  drillDepth: number;
  onClick: (node: SpaceNode) => void;
  onFly: (node: SpaceNode) => void;
}

// ── Voronoi tessellation algorithm ───────────────────────────────────────

function buildPlates(nodes: SpaceNode[], radius: number): PlateData[] {
  if (nodes.length === 0) return [];

  // Choose subdivision based on node count
  const subdivision = nodes.length <= 20 ? 2 : nodes.length <= 100 ? 3 : 4;

  // Step 1: Create icosahedron and extract non-indexed faces
  const icoGeo = new THREE.IcosahedronGeometry(radius, subdivision);
  const nonIndexed = icoGeo.toNonIndexed();
  const posAttr = nonIndexed.getAttribute('position');
  const faceCount = posAttr.count / 3;

  // Step 2: Compute face centroids
  const faceCentroids: THREE.Vector3[] = [];
  const faceVertices: THREE.Vector3[][] = [];

  for (let i = 0; i < faceCount; i++) {
    const i3 = i * 3;
    const vA = new THREE.Vector3().fromBufferAttribute(posAttr, i3);
    const vB = new THREE.Vector3().fromBufferAttribute(posAttr, i3 + 1);
    const vC = new THREE.Vector3().fromBufferAttribute(posAttr, i3 + 2);
    const centroid = new THREE.Vector3().addVectors(vA, vB).add(vC).divideScalar(3);
    faceCentroids.push(centroid);
    faceVertices.push([vA, vB, vC]);
  }

  // Step 3: Fibonacci spiral seeds (uniform distribution → honeycomb-like cells)
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const count = nodes.length;
  const seeds: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * i / Math.max(1, count - 1));
    const r = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    seeds.push(new THREE.Vector3(
      Math.cos(theta) * r * radius,
      y * radius,
      Math.sin(theta) * r * radius,
    ));
  }

  // Step 4: Assign each face to nearest seed (Voronoi clustering)
  const clusters: number[][] = seeds.map(() => []);
  for (let f = 0; f < faceCount; f++) {
    let bestIdx = 0;
    let bestDot = -Infinity;
    const cNorm = faceCentroids[f].clone().normalize();
    for (let s = 0; s < seeds.length; s++) {
      const sNorm = seeds[s].clone().normalize();
      const dot = cNorm.dot(sNorm);
      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = s;
      }
    }
    clusters[bestIdx].push(f);
  }

  // Step 5: Build plate geometries
  const plates: PlateData[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const faceIndices = clusters[i];
    if (faceIndices.length === 0) continue;

    // Collect vertices
    const verts: number[] = [];
    let cx = 0, cy = 0, cz = 0;

    for (const fi of faceIndices) {
      const [vA, vB, vC] = faceVertices[fi];
      verts.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
      const fc = faceCentroids[fi];
      cx += fc.x; cy += fc.y; cz += fc.z;
    }

    cx /= faceIndices.length;
    cy /= faceIndices.length;
    cz /= faceIndices.length;
    const centroid = new THREE.Vector3(cx, cy, cz);

    // Create geometry centered at origin (position set via group)
    const geo = new THREE.BufferGeometry();
    const posArray = new Float32Array(verts);
    geo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    geo.computeVertexNormals();

    // Edges
    const edgesGeo = new THREE.EdgesGeometry(geo, 15);

    // Identity color = node type (revealed on hover)
    const identityColor = (TYPE_COLORS[nodes[i].type] ?? DEFAULT_TYPE_COLOR).clone();

    plates.push({ nodeIndex: i, geometry: geo, edgesGeometry: edgesGeo, centroid, identityColor });
  }

  // Cleanup source geometry
  icoGeo.dispose();
  nonIndexed.dispose();

  return plates;
}


/** Can this node be flown to in 3D space? */
function isFlyable(node: SpaceNode): boolean {
  return node.type === 'constellation' || node.type === 'system' || node.type === 'planet' || node.type === 'star';
}

// ── VoronoiShell component ───────────────────────────────────────────────

export function VoronoiShell({ nodes, selectedId, highlightedId, currentLocationId, locationCentroidRef, drillDepth, onClick, onFly }: VoronoiShellProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const plateRefs = useRef<(THREE.Group | null)[]>([]);
  const edgeRefs = useRef<(THREE.LineSegments | null)[]>([]);
  const faceRefs = useRef<(THREE.Mesh | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Animation state per plate
  const animState = useRef<{ posT: number; opacityT: number }[]>([]);

  // Current level palette (clamped to available palettes)
  const palette = LEVEL_PALETTES[Math.min(drillDepth, LEVEL_PALETTES.length - 1)];

  // Build plates (recomputes when nodes change)
  const plates = useMemo(() => buildPlates(nodes, GLOBE_RADIUS), [nodes]);

  // Write current location centroid to parent ref
  useEffect(() => {
    if (!currentLocationId) {
      locationCentroidRef.current = null;
      return;
    }
    const idx = nodes.findIndex((n) => n.id === currentLocationId);
    const plate = plates.find((p) => p.nodeIndex === idx);
    locationCentroidRef.current = plate?.centroid ?? null;
  }, [plates, nodes, currentLocationId, locationCentroidRef]);

  // Initialize animation state
  useEffect(() => {
    animState.current = plates.map(() => ({ posT: 0, opacityT: 0 }));
    plateRefs.current = Array.from<THREE.Group | null>({ length: plates.length }).fill(null);
    edgeRefs.current = Array.from<THREE.LineSegments | null>({ length: plates.length }).fill(null);
    faceRefs.current = Array.from<THREE.Mesh | null>({ length: plates.length }).fill(null);
    labelRefs.current = Array.from<HTMLSpanElement | null>({ length: plates.length }).fill(null);
  }, [plates]);

  // Dispose geometries when plates change
  useEffect(() => {
    return () => {
      plates.forEach((p) => {
        p.geometry.dispose();
        p.edgesGeometry.dispose();
      });
    };
  }, [plates]);

  // ── Single useFrame for all plates ─────────────────────────────────────

  useFrame((state, dt) => {
    const pal = LEVEL_PALETTES[Math.min(drillDepth, LEVEL_PALETTES.length - 1)];

    for (let i = 0; i < plates.length; i++) {
      const group = plateRefs.current[i];
      const edgeSeg = edgeRefs.current[i];
      const faceMesh = faceRefs.current[i];
      if (!group || !edgeSeg || !faceMesh) continue;

      const anim = animState.current[i];
      if (!anim) continue;

      const isHovered = i === hoveredIdx;
      const isSelected = nodes[i]?.id === selectedId;
      const isHighlighted = nodes[i]?.id === highlightedId;

      // Target values: hover > selected > highlighted > idle
      const targetPosT = isHovered ? 1 : isSelected ? 0.5 : isHighlighted ? 0.3 : 0;
      const targetOpacityT = isHovered ? 1 : isSelected ? 0.7 : isHighlighted ? 0.5 : 0;

      // Damp
      easing.damp(anim, 'posT', targetPosT, 0.15, dt);
      easing.damp(anim, 'opacityT', targetOpacityT, 0.15, dt);

      // Position: pop out along centroid direction
      const { centroid } = plates[i];
      _targetPos.copy(centroid).normalize().multiplyScalar(GLOBE_RADIUS * 0.04 * anim.posT);
      group.position.copy(_targetPos);

      // "You Are Here" — current location plate always glows its identity color
      const edgeMat = edgeSeg.material as THREE.LineBasicMaterial;
      const identity = plates[i].identityColor;
      const isCurrentLocation = nodes[i]?.id === currentLocationId;
      const idTint = isCurrentLocation ? 1.0 : 0.12; // current = full identity, others = 12% tint

      // Edge color: base = level color + identity tint, hover → full identity → white neon
      _levelColor.copy(pal.edgeColor).lerp(identity, idTint);
      _levelColor.lerp(identity, anim.opacityT * 0.7);
      _hoverColor.setRGB(1, 1, 1);
      _levelColor.lerp(_hoverColor, anim.opacityT * 0.4);
      edgeMat.color.copy(_levelColor);
      edgeMat.opacity = isCurrentLocation
        ? 0.95 + anim.opacityT * 0.05
        : pal.edgeOpacity + anim.opacityT * (1.0 - pal.edgeOpacity);

      // Face: solar-system gets a warm glow, others stay dark
      const faceMat = faceMesh.material as THREE.MeshBasicMaterial;
      const baseFaceFlood = isCurrentLocation ? 0.15 : 0.10; // all plates get 10% category tint
      faceMat.color.set(pal.faceColor).lerp(identity, baseFaceFlood + anim.opacityT * pal.hoverFaceFlood);
      faceMat.opacity = pal.faceOpacity + anim.opacityT * 0.07;
    }

    // ── Back-face culling for labels ──────────────────────────────────────
    // Get camera direction in globe-local space (globe group may be rotated)
    const globeParent = plateRefs.current[0]?.parent;
    if (globeParent) {
      _camDirV.copy(state.camera.position);
      // Transform camera pos into globe group's local space
      globeParent.worldToLocal(_camDirV);
      _camDirV.normalize();

      for (let i = 0; i < plates.length; i++) {
        const labelEl = labelRefs.current[i];
        if (!labelEl) continue;
        _labelDir.copy(plates[i].centroid).normalize();
        const dot = _labelDir.dot(_camDirV);
        // Show label only if plate faces camera (dot > -0.1)
        labelEl.style.opacity = dot > -0.1 ? '1' : '0';
      }
    }
  });

  // ── Pointer handlers (with drag threshold) ─────────────────────────────

  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const DRAG_THRESHOLD = 4; // px — movement beyond this = drag, not click

  const handlePointerOver = useCallback((idx: number) => {
    if (hoverTimeout.current) { clearTimeout(hoverTimeout.current); hoverTimeout.current = null; }
    setHoveredIdx(idx);
    document.body.style.cursor = 'pointer';
  }, []);

  const handlePointerOut = useCallback(() => {
    // Debounce: delay clearing hover so tooltip doesn't flicker
    hoverTimeout.current = setTimeout(() => {
      setHoveredIdx(null);
      document.body.style.cursor = 'default';
    }, 120);
  }, []);

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
  }, []);

  const wasDrag = useCallback((e: ThreeEvent<MouseEvent>): boolean => {
    if (!pointerDownPos.current) return false;
    const dx = e.nativeEvent.clientX - pointerDownPos.current.x;
    const dy = e.nativeEvent.clientY - pointerDownPos.current.y;
    return dx * dx + dy * dy > DRAG_THRESHOLD * DRAG_THRESHOLD;
  }, []);

  const handleClick = useCallback((idx: number, e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (wasDrag(e)) return; // was a drag, not a click
    if (idx < nodes.length) onClick(nodes[idx]);
  }, [nodes, onClick, wasDrag]);

  const handleFly = useCallback((node: SpaceNode) => {
    onFly(node);
  }, [onFly]);

  // ── Tooltip ────────────────────────────────────────────────────────────

  const hoveredNode = hoveredIdx != null ? nodes[hoveredIdx] : null;
  const hoveredCentroid = hoveredIdx != null ? plates.find((p) => p.nodeIndex === hoveredIdx)?.centroid : null;

  return (
    <>
      {plates.map((plate) => {
        const node = nodes[plate.nodeIndex];
        if (!node) return null;
        const idx = plate.nodeIndex;

        return (
          <group
            key={node.id}
            ref={(el) => { plateRefs.current[idx] = el; }}
          >
            {/* Face mesh — dark fill, identity color floods on hover */}
            <mesh
              ref={(el) => { faceRefs.current[idx] = el; }}
              geometry={plate.geometry}
              onPointerDown={handlePointerDown}
              onPointerOver={(e) => { e.stopPropagation(); handlePointerOver(idx); }}
              onPointerOut={handlePointerOut}
              onClick={(e) => handleClick(idx, e)}
            >
              <meshBasicMaterial color={palette.faceColor} transparent opacity={palette.faceOpacity} depthWrite={false} side={THREE.FrontSide} />
            </mesh>
            {/* Edge lines — level color at idle, identity color on hover */}
            <lineSegments
              ref={(el) => { edgeRefs.current[idx] = el; }}
              geometry={plate.edgesGeometry}
            >
              <lineBasicMaterial color={palette.edgeColor} transparent opacity={palette.edgeOpacity} depthWrite={false} />
            </lineSegments>
          </group>
        );
      })}

      {/* Single tooltip for hovered plate */}
      {hoveredNode && hoveredCentroid && (
        <Html
          position={[
            hoveredCentroid.x * 1.15,
            hoveredCentroid.y * 1.15 + 0.3,
            hoveredCentroid.z * 1.15,
          ]}
          center
          distanceFactor={12}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div style={{
            background: 'rgba(6, 10, 18, 0.92)',
            border: `1px solid rgba(${palette.tooltipRgb}, 0.4)`,
            borderRadius: 3,
            padding: '5px 12px',
            whiteSpace: 'nowrap',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            fontWeight: 600,
            color: `rgba(${palette.tooltipRgb}, 0.9)`,
            textShadow: `0 0 8px rgba(${palette.tooltipRgb}, 0.5)`,
            letterSpacing: '0.05em',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}>
            <span>
              {TYPE_SYMBOLS[hoveredNode.type] ?? '·'} {hoveredNode.nameBg}
              {hoveredNode.children.length > 0 ? ` (${hoveredNode.children.length})` : ''}
            </span>
            {isFlyable(hoveredNode) && (
              <button
                onClick={(e) => { e.stopPropagation(); handleFly(hoveredNode); }}
                style={{
                  background: 'rgba(62, 218, 224, 0.15)',
                  border: '1px solid rgba(62, 218, 224, 0.4)',
                  borderRadius: 3,
                  padding: '2px 8px',
                  cursor: 'pointer',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9,
                  fontWeight: 700,
                  color: '#3edae0',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  pointerEvents: 'auto',
                }}
              >▷ ПОЛЕТ</button>
            )}
          </div>
        </Html>
      )}

      {/* Persistent labels on all plates (back-face culled in useFrame) */}
      {plates.map((plate) => {
        const node = nodes[plate.nodeIndex];
        if (!node) return null;
        const idx = plate.nodeIndex;
        const symbol = TYPE_SYMBOLS[node.type] ?? '·';
        const hasChildren = node.children.length > 0;

        return (
          <Html
            key={`label-${node.id}`}
            position={[
              plate.centroid.x * 1.06,
              plate.centroid.y * 1.06,
              plate.centroid.z * 1.06,
            ]}
            center
            distanceFactor={14}
            zIndexRange={[50, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <span
              ref={(el) => { labelRefs.current[idx] = el; }}
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9,
                fontWeight: 500,
                color: `rgba(${palette.tooltipRgb}, 0.6)`,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                textShadow: `0 0 6px rgba(${palette.tooltipRgb}, 0.2)`,
                transition: 'opacity 0.15s',
              }}
            >
              {symbol} {node.nameBg}{hasChildren ? ` ${node.children.length} ▸` : ''}
            </span>
          </Html>
        );
      })}
    </>
  );
}
