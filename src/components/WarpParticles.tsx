import { useRef, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { flightState, flightQuat } from '../core/floatingOrigin';
import { stars, STAR_COUNT } from '../core/starPositions';
import { getRgbFromTemperature } from '../lib/specrend';

function bvToTemp(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}
function bvToColor(bv: number): [number, number, number] {
  return getRgbFromTemperature(bvToTemp(bv));
}

// Fewer lines → visible gaps, you can see through the tunnel
const HYG_COUNT = Math.min(STAR_COUNT, 1500);
const FILLER_COUNT = 800;
const TOTAL = HYG_COUNT + FILLER_COUNT;

const CYLINDER_RADIUS = 60; // wider → bigger hole in center
const MIN_RADIUS = 8; // inner gap → visible tunnel hole
const CYLINDER_AHEAD = 500; // how far ahead particles spawn
const CYLINDER_BEHIND = 300; // how far behind (visible when looking back)
const CYLINDER_TOTAL = CYLINDER_AHEAD + CYLINDER_BEHIND;

// Slower ramp: gentle start, full tunnel only after ~12s
const BASE_SPEED = 20;
const MAX_SPEED = 1000;

// --- Pre-compute per-particle data (module level, zero allocs in render) ---
const _speeds = new Float32Array(TOTAL);
const _angles = new Float32Array(TOTAL);
const _radii = new Float32Array(TOTAL);
const _zPositions = new Float32Array(TOTAL);
const _zPrev = new Float32Array(TOTAL); // previous Z for line start
const _starColors = new Float32Array(TOTAL * 3);
const _starSizes = new Float32Array(TOTAL); // magnitude-based brightness
const _isHyg = new Uint8Array(TOTAL);

// Sample HYG stars: evenly spaced from catalog
const step = Math.max(1, Math.floor(STAR_COUNT / HYG_COUNT));
for (let i = 0; i < HYG_COUNT; i++) {
  const star = stars[Math.min(i * step, STAR_COUNT - 1)];

  _angles[i] = Math.random() * Math.PI * 2;
  _radii[i] = MIN_RADIUS + Math.sqrt(Math.random()) * (CYLINDER_RADIUS - MIN_RADIUS);
  _zPositions[i] = -CYLINDER_AHEAD + Math.random() * CYLINDER_TOTAL;
  _zPrev[i] = _zPositions[i];
  _speeds[i] = 0.3 + Math.random() * 1.7;
  _isHyg[i] = 1;

  const [r, g, b] = bvToColor(star.bv);
  _starColors[i * 3] = r;
  _starColors[i * 3 + 1] = g;
  _starColors[i * 3 + 2] = b;

  _starSizes[i] = Math.max(0.3, 1.2 - star.mag * 0.1);
}

// Filler particles: dimmer, random B-V colors
for (let i = HYG_COUNT; i < TOTAL; i++) {
  _angles[i] = Math.random() * Math.PI * 2;
  _radii[i] = MIN_RADIUS + Math.sqrt(Math.random()) * (CYLINDER_RADIUS - MIN_RADIUS);
  _zPositions[i] = -CYLINDER_AHEAD + Math.random() * CYLINDER_TOTAL;
  _zPrev[i] = _zPositions[i];
  _speeds[i] = 0.3 + Math.random() * 1.7;
  _isHyg[i] = 0;

  const rnd = Math.random();
  let bv: number;
  if (rnd < 0.1) bv = -0.1 + Math.random() * 0.4;
  else if (rnd < 0.3) bv = 0.3 + Math.random() * 0.4;
  else if (rnd < 0.6) bv = 0.7 + Math.random() * 0.4;
  else bv = 1.1 + Math.random() * 0.5;

  const [r, g, b] = bvToColor(bv);
  _starColors[i * 3] = r;
  _starColors[i * 3 + 1] = g;
  _starColors[i * 3 + 2] = b;

  _starSizes[i] = 0.15 + Math.random() * 0.4;
}

// --- Geometry: LineSegments (2 vertices per line = prev→current) ---
// Interleaved layout: [startX, startY, startZ, endX, endY, endZ, ...]
const _initPositions = new Float32Array(TOTAL * 6);
const _initColors = new Float32Array(TOTAL * 6);

const _geo = new LineSegmentsGeometry();
_geo.setPositions(_initPositions);
_geo.setColors(_initColors);

// Direct access to internal interleaved buffers (avoid new allocs per frame)
const _posBuffer = (_geo.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute).data;
const _posArr = _posBuffer.array as Float32Array;

const _colBuffer = (_geo.getAttribute('instanceColorStart') as THREE.InterleavedBufferAttribute)
  .data;
const _colArr = _colBuffer.array as Float32Array;

// Material: fat lines with additive blending and per-vertex colors
const _mat = new LineMaterial({
  vertexColors: true,
  transparent: true,
  linewidth: 2,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
_mat.toneMapped = false;

/**
 * Warp speed lines — 3D perspective tunnel effect.
 *
 * Like the HTML canvas demo: each particle has a 3D position moving toward camera.
 * Line = prev position → current position. Perspective projection makes the tunnel.
 *
 * Progressive buildup over ~8 seconds:
 * - 0-3s: round dots (short lines, low speed)
 * - 3-6s: growing streaks (medium lines, accelerating)
 * - 6-8s+: full hyperspace tunnel (long lines from center, max speed)
 *
 * HYG star colors for realism, fillers for density at peak.
 */
export function WarpParticles() {
  const lineRef = useRef<THREE.Object3D>(null!);
  const lineObj = useMemo(() => new LineSegments2(_geo, _mat), []);
  const smoothIntensity = useRef(0);
  const warpTime = useRef(0);

  useEffect(() => {
    smoothIntensity.current = 0;
    warpTime.current = 0;
    for (let i = 0; i < TOTAL; i++) {
      _zPositions[i] = -CYLINDER_AHEAD + Math.random() * CYLINDER_TOTAL;
      _zPrev[i] = _zPositions[i];
    }
  }, []);

  useFrame((state, dt) => {
    const line = lineRef.current;
    if (!line) return;

    // Update resolution for LineMaterial screen-space width
    _mat.resolution.set(state.size.width, state.size.height);

    const target = flightState.intensity;

    // Intensity: fast ramp (controls visibility/activation)
    const rate = target > smoothIntensity.current ? 3 : 5;
    smoothIntensity.current += (target - smoothIntensity.current) * Math.min(1, rate * dt);
    if (smoothIntensity.current < 0.01) smoothIntensity.current = 0;

    const intensity = smoothIntensity.current;

    if (intensity <= 0) {
      line.visible = false;
      warpTime.current = 0;
      return;
    }
    line.visible = true;

    // Progressive warp time: accumulates while flying, resets on stop
    if (intensity > 0.3) {
      warpTime.current += dt;
    }
    // 0→1 over ~12 seconds = the stretch factor
    const stretchFactor = Math.min(1, warpTime.current / 12.0);

    // Movement speed: BASE at start (dots), MAX at peak (long lines)
    const moveSpeed = BASE_SPEED + stretchFactor * (MAX_SPEED - BASE_SPEED);

    // Line width: subtle, not too thick
    _mat.linewidth = 1.0 + stretchFactor * 1.5;

    // Orient cylinder along flight direction (fixed, not camera)
    line.quaternion.copy(flightQuat);

    // Activate particles progressively
    const hygActive = Math.floor(HYG_COUNT * Math.max(0.1, intensity));
    const fillerActive = Math.floor(FILLER_COUNT * Math.max(0, (intensity - 0.4) / 0.6));

    for (let i = 0; i < TOTAL; i++) {
      const i6 = i * 6;
      const i3 = i * 3;
      const isActive = i < HYG_COUNT ? i < hygActive : i - HYG_COUNT < fillerActive;

      if (isActive) {
        // Save previous position, then advance
        _zPrev[i] = _zPositions[i];
        _zPositions[i] += _speeds[i] * moveSpeed * dt;

        // Past the back end → respawn at the front
        if (_zPositions[i] > CYLINDER_BEHIND) {
          _zPositions[i] = -CYLINDER_AHEAD;
          _zPrev[i] = _zPositions[i];
          _angles[i] = Math.random() * Math.PI * 2;
          _radii[i] = MIN_RADIUS + Math.sqrt(Math.random()) * (CYLINDER_RADIUS - MIN_RADIUS);
        }

        const x = Math.cos(_angles[i]) * _radii[i];
        const y = Math.sin(_angles[i]) * _radii[i];

        // Line segment: previous position → current position
        _posArr[i6] = x;
        _posArr[i6 + 1] = y;
        _posArr[i6 + 2] = _zPrev[i];
        _posArr[i6 + 3] = x;
        _posArr[i6 + 4] = y;
        _posArr[i6 + 5] = _zPositions[i];

        // Brightness: fade at both ends of the tunnel
        const z = _zPositions[i];
        const zNorm = z < 0 ? Math.abs(z) / CYLINDER_AHEAD : z / CYLINDER_BEHIND;
        const distFade = 1 - zNorm * zNorm;
        const hygBoost = _isHyg[i] ? 1.0 : 0.5;
        const brightness = intensity * distFade * _starSizes[i] * hygBoost;

        // Per-vertex color (same for start and end)
        const r = _starColors[i3] * brightness;
        const g = _starColors[i3 + 1] * brightness;
        const b = _starColors[i3 + 2] * brightness;
        _colArr[i6] = r;
        _colArr[i6 + 1] = g;
        _colArr[i6 + 2] = b;
        _colArr[i6 + 3] = r;
        _colArr[i6 + 4] = g;
        _colArr[i6 + 5] = b;
      } else {
        // Inactive: zero-length line far away
        _posArr[i6] = 0;
        _posArr[i6 + 1] = 0;
        _posArr[i6 + 2] = -CYLINDER_AHEAD * 3;
        _posArr[i6 + 3] = 0;
        _posArr[i6 + 4] = 0;
        _posArr[i6 + 5] = -CYLINDER_AHEAD * 3;
        _colArr[i6] = 0;
        _colArr[i6 + 1] = 0;
        _colArr[i6 + 2] = 0;
        _colArr[i6 + 3] = 0;
        _colArr[i6 + 4] = 0;
        _colArr[i6 + 5] = 0;
      }
    }

    _posBuffer.needsUpdate = true;
    _colBuffer.needsUpdate = true;
  });

  return <primitive ref={lineRef} object={lineObj} frustumCulled={false} />;
}
