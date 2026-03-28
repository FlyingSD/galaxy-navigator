import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { octree } from '../core/starPositions';
import { boxEdges, type OctreeNode } from '../core/Octree';
import { useDispose } from '../hooks/useDispose';

interface OctreeVisualizationProps {
  visible: boolean;
}

const QUERY_RADIUS = 150;
const MAX_ACTIVE_VERTS = 200_000;
const scratchActiveArr = new Float32Array(MAX_ACTIVE_VERTS * 3);

export function OctreeVisualization({ visible }: OctreeVisualizationProps) {
  const allNodes = useMemo(() => octree?.allNodes() ?? [], []);

  const inactiveGeo = useMemo(() => {
    const allEdges: number[] = [];
    for (const node of allNodes) {
      const edges = boxEdges(node.cx, node.cy, node.cz, node.half);
      for (let j = 0; j < edges.length; j++) {
        allEdges.push(edges[j]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(allEdges, 3));
    return geo;
  }, [allNodes]);

  const activeGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(scratchActiveArr, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setDrawRange(0, 0);
    return geo;
  }, []);

  const activeGeoRef = useRef<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    activeGeoRef.current = activeGeo;
  }, [activeGeo]);

  useDispose(inactiveGeo);
  useDispose(activeGeo);

  useFrame(({ camera }) => {
    if (!visible || !activeGeoRef.current) return;

    if (!octree) return;
    const activeNodes = octree.queryRadius(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      QUERY_RADIUS,
    );

    const activeSet = new Set<OctreeNode>(activeNodes);
    let vi = 0;

    for (const node of allNodes) {
      if (!activeSet.has(node)) continue;
      const edges = boxEdges(node.cx, node.cy, node.cz, node.half);
      for (let j = 0; j < edges.length; j++) {
        if (vi < scratchActiveArr.length) {
          scratchActiveArr[vi++] = edges[j];
        }
      }
    }

    const geo = activeGeoRef.current;
    geo.setDrawRange(0, vi / 3);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  });

  if (!visible) return null;

  return (
    <group>
      <lineSegments geometry={inactiveGeo}>
        <lineBasicMaterial color={0x334488} transparent opacity={0.04} depthWrite={false} />
      </lineSegments>
      <lineSegments geometry={activeGeo}>
        <lineBasicMaterial color={0x44ff66} transparent opacity={0.3} depthWrite={false} />
      </lineSegments>
    </group>
  );
}
