import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';
import { VISIBLE_CONSTELLATIONS, CONSTELLATION_SKY_RADIUS } from '../data/constellationNames';
import { worldOffset } from '../core/floatingOrigin';
import vertexShader from '../shaders/constellationLine.vert.glsl';
import fragmentShader from '../shaders/constellationLine.frag.glsl';

// Build lookup: HR → real 3D position (proportional scale, direction preserved)
const hrToStar = new Map<number, { x: number; y: number; z: number }>();
for (const star of stars) {
  if (star.hr > 0) {
    hrToStar.set(star.hr, { x: star.x, y: star.y, z: star.z });
  }
}

// Pre-compute line segment pairs [HR_A, HR_B]
const segments: [number, number][] = [];
for (const [abbr, constellation] of Object.entries(constelations)) {
  const base = abbr.replace(/[12]$/, '');
  if (!VISIBLE_CONSTELLATIONS.has(abbr) && !VISIBLE_CONSTELLATIONS.has(base)) continue;
  const { stars: hrs } = constellation;
  for (let i = 0; i < hrs.length - 1; i++) {
    if (hrToStar.has(hrs[i]) && hrToStar.has(hrs[i + 1])) {
      segments.push([hrs[i], hrs[i + 1]]);
    }
  }
}

// Pre-build star positions array (uploaded once to GPU, never changes)
const starPositions = new Float32Array(segments.length * 6);
for (let i = 0; i < segments.length; i++) {
  const [hrA, hrB] = segments[i];
  const a = hrToStar.get(hrA)!;
  const b = hrToStar.get(hrB)!;
  starPositions[i * 6] = a.x;
  starPositions[i * 6 + 1] = a.y;
  starPositions[i * 6 + 2] = a.z;
  starPositions[i * 6 + 3] = b.x;
  starPositions[i * 6 + 4] = b.y;
  starPositions[i * 6 + 5] = b.z;
}

/**
 * Constellation lines — GPU-projected onto a fixed-radius sky sphere.
 *
 * Rendered OUTSIDE WorldGroup → centered on camera (always at origin).
 * Vertex shader: direction from camera (u_worldOffset) to each real 3D star,
 * normalized to u_skyRadius. Zero JS work per frame.
 */
const _uniforms = {
  u_worldOffset: { value: new THREE.Vector3() },
  u_skyRadius: { value: CONSTELLATION_SKY_RADIUS },
  u_color: { value: new THREE.Color(0x5588cc) },
  u_opacity: { value: 0.45 },
};

export function ConstellationLines() {
  const linesRef = useRef<THREE.LineSegments>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    // 'position' is required by Three.js but the vertex shader ignores it —
    // actual positions come from 'starPosition' attribute
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(segments.length * 6), 3),
    );
    geo.setAttribute('starPosition', new THREE.BufferAttribute(starPositions, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: _uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Copy worldOffset + smooth fade out beyond solar system
  const fadeRef = useRef(0.45);
  useFrame((_, delta) => {
    _uniforms.u_worldOffset.value.copy(worldOffset);
    const dist = worldOffset.length();
    // Target opacity: full inside solar system, fade beyond Neptune
    const target = dist < 100 ? 0.45 : dist > 300 ? 0 : 0.45 * (1 - (dist - 100) / 200);
    // Smooth lerp — frame-rate independent
    const speed = 1 - Math.pow(0.001, delta);
    fadeRef.current += (target - fadeRef.current) * speed;
    _uniforms.u_opacity.value = fadeRef.current;
  });

  return (
    <lineSegments
      ref={linesRef}
      geometry={geometry}
      material={material}
      renderOrder={-1}
      frustumCulled={false}
    />
  );
}
