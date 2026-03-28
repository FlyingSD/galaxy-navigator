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

interface BuildResult {
  plates: PlateData[];
  /** Adjacency graph: nodeIndex → Set of neighbor nodeIndices */
  adjacency: Map<number, Set<number>>;
}

interface VoronoiShellProps {
  nodes: SpaceNode[];
  selectedId: string | null;
  highlightedId: string | null;
  currentLocationId: string | null;
  /** Ref written by VoronoiShell with the centroid of the currentLocation plate */
  locationCentroidRef: React.RefObject<THREE.Vector3 | null>;
  /** Fog of war: set of visited node ids */
  visitedNodes: Set<string>;
  drillDepth: number;
  onClick: (node: SpaceNode) => void;
}

// ── Voronoi tessellation algorithm ───────────────────────────────────────

function buildPlates(nodes: SpaceNode[], radius: number): BuildResult {
  if (nodes.length === 0) return { plates: [], adjacency: new Map() };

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

  // Step 4b: Compute adjacency — face-to-cluster lookup + shared-vertex neighbor detection
  const faceToCluster = new Int32Array(faceCount);
  for (let s = 0; s < clusters.length; s++) {
    for (const fi of clusters[s]) faceToCluster[fi] = s;
  }
  const adjacency = new Map<number, Set<number>>();
  for (let i = 0; i < count; i++) adjacency.set(i, new Set());

  // Two clusters are neighbors if any of their faces share a vertex position
  // Build vertex → cluster set map (quantized vertex positions as keys)
  const EPSILON = 0.001;
  const vtxKey = (v: THREE.Vector3) =>
    `${Math.round(v.x / EPSILON)},${Math.round(v.y / EPSILON)},${Math.round(v.z / EPSILON)}`;

  const vtxToClusters = new Map<string, Set<number>>();
  for (let f = 0; f < faceCount; f++) {
    const ci = faceToCluster[f];
    for (const v of faceVertices[f]) {
      const k = vtxKey(v);
      let s = vtxToClusters.get(k);
      if (!s) { s = new Set(); vtxToClusters.set(k, s); }
      s.add(ci);
    }
  }
  for (const clusterSet of vtxToClusters.values()) {
    if (clusterSet.size < 2) continue;
    const arr = [...clusterSet];
    for (let a = 0; a < arr.length; a++) {
      for (let b = a + 1; b < arr.length; b++) {
        adjacency.get(arr[a])!.add(arr[b]);
        adjacency.get(arr[b])!.add(arr[a]);
      }
    }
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

  return { plates, adjacency };
}


// ── VoronoiShell component ───────────────────────────────────────────────

export function VoronoiShell({ nodes, selectedId, highlightedId, currentLocationId, locationCentroidRef, visitedNodes, drillDepth: _drillDepth, onClick }: VoronoiShellProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const plateRefs = useRef<(THREE.Group | null)[]>([]);
  const edgeRefs = useRef<(THREE.LineSegments | null)[]>([]);
  const faceRefs = useRef<(THREE.Mesh | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Animation state per plate
  const animState = useRef<{ posT: number; opacityT: number }[]>([]);

  // Build plates + adjacency graph (recomputes when nodes change)
  const { plates, adjacency } = useMemo(() => buildPlates(nodes, GLOBE_RADIUS), [nodes]);

  // Compute BFS hop distance from current location plate for spotlight effect
  const hopDistances = useMemo(() => {
    const dist = new Map<number, number>();
    if (!currentLocationId) return dist;
    const startIdx = nodes.findIndex((n) => n.id === currentLocationId);
    if (startIdx < 0) return dist;

    // BFS from startIdx
    dist.set(startIdx, 0);
    const queue = [startIdx];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currDist = dist.get(curr)!;
      const neighbors = adjacency.get(curr);
      if (!neighbors) continue;
      for (const nb of neighbors) {
        if (!dist.has(nb)) {
          dist.set(nb, currDist + 1);
          queue.push(nb);
        }
      }
    }
    return dist;
  }, [nodes, currentLocationId, adjacency]);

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

      // ── Spotlight + fog of war + two-channel color system ─────────
      const edgeMat = edgeSeg.material as THREE.LineBasicMaterial;
      const faceMat = faceMesh.material as THREE.MeshBasicMaterial;
      const identity = plates[i].identityColor;
      const nodeId = nodes[i]?.id;
      const isCurrentLocation = nodeId === currentLocationId;
      const isVisited = nodeId ? visitedNodes.has(nodeId) : false;
      const hops = hopDistances.get(i) ?? 999;

      // Spotlight luminance multiplier based on graph distance
      const spotlightMul = hops === 0 ? 1.0
        : hops === 1 ? 0.7
        : hops === 2 ? 0.4
        : 0.2;

      if (!isVisited && !isCurrentLocation) {
        // ── UNVISITED: wireframe only — dead silence ──────────────────
        edgeMat.color.set(0x334455);
        edgeMat.opacity = 0.12 + anim.opacityT * 0.3;
        faceMat.color.set(0x010203);
        faceMat.opacity = 0.6;
      } else {
        // ── VISITED or CURRENT: full spotlight treatment ──────────────

        // Time-based animations
        const t = state.clock.elapsedTime;

        // Edge color
        if (isCurrentLocation) {
          // Pulse: white edges breathe gently (2s cycle)
          const pulse = 0.88 + 0.12 * Math.sin(t * Math.PI); // 0.88..1.0
          _levelColor.setRGB(pulse, pulse, pulse);
          edgeMat.opacity = 0.90 + 0.10 * Math.sin(t * Math.PI);
        } else if (anim.opacityT > 0.01) {
          _levelColor.copy(identity);
          _hoverColor.setRGB(1, 1, 1);
          _levelColor.lerp(_hoverColor, anim.opacityT * 0.5);
          edgeMat.opacity = (0.3 + spotlightMul * 0.4) + anim.opacityT * 0.3;
        } else if (hops === 1) {
          // 1-hop neighbors: subtle energy shimmer on edges (4s cycle, offset by plate index)
          const shimmer = 0.08 * Math.sin(t * 1.5 + i * 1.7);
          _levelColor.copy(identity).multiplyScalar(0.7 + shimmer);
          edgeMat.opacity = 0.45 + shimmer;
        } else {
          _levelColor.copy(identity).multiplyScalar(0.5 + spotlightMul * 0.5);
          edgeMat.opacity = 0.15 + spotlightMul * 0.55;
        }
        edgeMat.color.copy(_levelColor);

        // Face fill
        const breathe = isCurrentLocation ? 0.04 * Math.sin(t * Math.PI) : 0; // gentle breathe on current
        const fillTint = (isCurrentLocation ? 0.35 : 0.06 + spotlightMul * 0.14) + breathe;
        const fillOpacity = 0.75 + spotlightMul * 0.15 + anim.opacityT * 0.07;
        faceMat.color.set(0x020408).lerp(identity, fillTint + anim.opacityT * 0.25);
        faceMat.opacity = fillOpacity;
      }
    }

    // ── Back-face culling for labels ──────────────────────────────────────
    // Get camera direction in globe-local space (globe group may be rotated)
    const globeParent = plateRefs.current[0]?.parent;
    if (globeParent) {
      _camDirV.copy(state.camera.position);
      // Transform camera pos into globe group's local space
      globeParent.worldToLocal(_camDirV);
      _camDirV.normalize();

      // Smart label culling: back-face + spotlight distance
      // At galaxy level (many plates): only show labels for current + neighbors
      // At deeper levels (few plates): show all labels
      const manyPlates = plates.length > 25;

      for (let i = 0; i < plates.length; i++) {
        const labelEl = labelRefs.current[i];
        if (!labelEl) continue;

        // Back-face check
        _labelDir.copy(plates[i].centroid).normalize();
        const dot = _labelDir.dot(_camDirV);
        if (dot < -0.1) {
          labelEl.style.opacity = '0';
          continue;
        }

        // Fog of war + spotlight label visibility
        const nodeId = nodes[i]?.id;
        const isVisited = nodeId ? visitedNodes.has(nodeId) : false;
        const isCurrent = nodeId === currentLocationId;

        if (!isVisited && !isCurrent) {
          // Unvisited: hide label entirely (fog of war)
          labelEl.style.opacity = '0';
        } else {
          const hops = hopDistances.get(i) ?? 999;
          if (manyPlates && hops > 2) {
            labelEl.style.opacity = '0.15';
          } else if (manyPlates && hops > 1) {
            labelEl.style.opacity = '0.4';
          } else {
            labelEl.style.opacity = '1';
          }
        }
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
              <meshBasicMaterial color={0x020408} transparent opacity={0.85} depthWrite={false} side={THREE.FrontSide} />
            </mesh>
            {/* Edge lines — level color at idle, identity color on hover */}
            <lineSegments
              ref={(el) => { edgeRefs.current[idx] = el; }}
              geometry={plate.edgesGeometry}
            >
              <lineBasicMaterial color={0x888888} transparent opacity={0.3} depthWrite={false} />
            </lineSegments>
          </group>
        );
      })}

      {/* Persistent labels on all plates (back-face culled in useFrame) */}
      {plates.map((plate) => {
        const node = nodes[plate.nodeIndex];
        if (!node) return null;
        const idx = plate.nodeIndex;
        const symbol = TYPE_SYMBOLS[node.type] ?? '·';
        const hasChildren = node.children.length > 0;
        const isCurrent = node.id === currentLocationId;
        const tc = plate.identityColor;
        const labelRgb = `${Math.round(tc.r * 255)}, ${Math.round(tc.g * 255)}, ${Math.round(tc.b * 255)}`;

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
                fontWeight: isCurrent ? 700 : 500,
                color: isCurrent ? '#ffffff' : `rgba(${labelRgb}, 0.7)`,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                textShadow: isCurrent
                  ? '0 0 10px rgba(255,255,255,0.5), 0 0 20px rgba(255,255,255,0.2)'
                  : `0 0 6px rgba(${labelRgb}, 0.3)`,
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
