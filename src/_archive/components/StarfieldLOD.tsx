import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { starOctreeLoader, type LoadedChunk } from '../core/StarOctreeLoader';
import { floatingOrigin } from '../core/FloatingOrigin';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';
import { galaxyUniforms } from '../core/galaxyRefs';

/**
 * LOD starfield — streams octree chunks around the camera.
 * Each chunk is a separate Points object with a u_chunkOffset uniform
 * that positions it correctly relative to the floating origin.
 *
 * Stars are at REAL parsec positions (1 pc = 1 world unit).
 * Floating origin keeps the camera at (0,0,0) for Float32 precision.
 */

interface ChunkPoints {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  chunkId: string;
  center: [number, number, number];
}

// Shared material template — cloned per chunk for individual u_chunkOffset
function createChunkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_opacity: galaxyUniforms.starOpacity,
      u_chunkOffset: { value: new THREE.Vector3() },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
  });
}

export function StarfieldLOD() {
  const [chunks, setChunks] = useState<Map<string, LoadedChunk>>(new Map());
  const pointsMapRef = useRef<Map<string, ChunkPoints>>(new Map());
  const groupRef = useRef<THREE.Group>(null);
  const initRef = useRef(false);

  // Initialize loader
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void starOctreeLoader.init();
  }, []);

  // Subscribe to chunk updates
  const handleChunkUpdate = useCallback((newChunks: Map<string, LoadedChunk>) => {
    setChunks(new Map(newChunks));
  }, []);

  useEffect(() => {
    return starOctreeLoader.onChange(handleChunkUpdate);
  }, [handleChunkUpdate]);

  // Create/dispose GPU resources when chunks change
  useEffect(() => {
    const currentMap = pointsMapRef.current;
    const newIds = new Set(chunks.keys());

    // Dispose chunks that are no longer loaded
    for (const [id, cp] of currentMap) {
      if (!newIds.has(id)) {
        cp.geometry.dispose();
        cp.material.dispose();
        currentMap.delete(id);
      }
    }

    // Create GPU resources for new chunks
    for (const [id, chunk] of chunks) {
      if (currentMap.has(id)) continue;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(chunk.positions, 3));
      geo.setAttribute('size', new THREE.BufferAttribute(chunk.sizes, 1));
      geo.setAttribute('color', new THREE.BufferAttribute(chunk.colors, 3));

      const mat = createChunkMaterial();

      currentMap.set(id, {
        geometry: geo,
        material: mat,
        chunkId: id,
        center: [chunk.meta.cx, chunk.meta.cy, chunk.meta.cz],
      });
    }
  }, [chunks]);

  // Cleanup all on unmount
  useEffect(() => {
    return () => {
      for (const cp of pointsMapRef.current.values()) {
        cp.geometry.dispose();
        cp.material.dispose();
      }
      pointsMapRef.current.clear();
    };
  }, []);

  // Per-frame: update loader + chunk offsets
  useFrame(() => {
    const real = floatingOrigin.realPosition;

    // Update loader with camera position
    starOctreeLoader.update(real.x, real.y, real.z);

    // Update each chunk's offset uniform
    for (const cp of pointsMapRef.current.values()) {
      const offset = cp.material.uniforms.u_chunkOffset.value as THREE.Vector3;
      // Chunk center in world space, shifted by floating origin
      // Stars are relative to chunk center, so:
      // worldPos = chunkCenter + relativePos - cameraRealPos
      // But floating origin already shifts the world group by -realPos,
      // so we just need: chunkCenter (absolute)
      offset.set(cp.center[0], cp.center[1], cp.center[2]);
    }
  });

  // Render all chunk Points
  const pointsList = useMemo(() => {
    return Array.from(pointsMapRef.current.values());
  }, [chunks]); // re-render when chunks change

  return (
    <group ref={groupRef}>
      {pointsList.map((cp) => (
        <points key={cp.chunkId} geometry={cp.geometry} material={cp.material} />
      ))}
    </group>
  );
}
