import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Camera-relative ambient star shell — creates the illusion of infinite space.
 * ~6000 dim stars on a large sphere that always surrounds the camera.
 * Uses sizeAttenuation: false so stars stay fixed screen-space size.
 * Purely decorative — not interactive.
 */

import { AMBIENT_SHELL_RADIUS } from '../core/scaleConstants';

const AMBIENT_COUNT = 60000;
const SHELL_RADIUS = AMBIENT_SHELL_RADIUS;

// Deterministic pseudo-random (same stars every session)
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Pre-compute positions and colors at module level (no GC in render)
const ambientPositions = new Float32Array(AMBIENT_COUNT * 3);
const ambientColors = new Float32Array(AMBIENT_COUNT * 3);
const ambientSizes = new Float32Array(AMBIENT_COUNT);

for (let i = 0; i < AMBIENT_COUNT; i++) {
  // Uniform sphere distribution via rejection-free method
  const theta = seededRandom(i * 2) * Math.PI * 2;
  const phi = Math.acos(2 * seededRandom(i * 2 + 1) - 1);

  ambientPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * SHELL_RADIUS;
  ambientPositions[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * SHELL_RADIUS;
  ambientPositions[i * 3 + 2] = Math.cos(phi) * SHELL_RADIUS;

  // Subtle color variation: mostly cool white/blue, some warm
  const temp = seededRandom(i * 3 + 100);
  if (temp > 0.85) {
    // Warm orange/red stars (~15%)
    ambientColors[i * 3] = 0.9 + seededRandom(i * 5) * 0.1;
    ambientColors[i * 3 + 1] = 0.6 + seededRandom(i * 7) * 0.2;
    ambientColors[i * 3 + 2] = 0.4 + seededRandom(i * 9) * 0.2;
  } else {
    // Cool white/blue stars (~85%)
    ambientColors[i * 3] = 0.7 + seededRandom(i * 5) * 0.3;
    ambientColors[i * 3 + 1] = 0.7 + seededRandom(i * 7) * 0.3;
    ambientColors[i * 3 + 2] = 0.8 + seededRandom(i * 9) * 0.2;
  }

  // Random size: most are tiny (0.5-1px), few are brighter (1-2px)
  const mag = seededRandom(i * 4 + 50);
  ambientSizes[i] = mag < 0.85 ? 0.6 + mag * 0.8 : 1.2 + mag * 1.5;
}

export function AmbientStars() {
  const pointsRef = useRef<THREE.Points>(null!);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ambientPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(ambientColors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(ambientSizes, 1));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 2.5,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  // Follow camera every frame — one vec3 copy, zero GC
  useFrame(({ camera }) => {
    if (pointsRef.current) {
      pointsRef.current.position.copy(camera.position);
    }
  });

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <points ref={pointsRef} geometry={geometry} material={material} />;
}
