import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cameraQuat, flightState } from '../core/floatingOrigin';

const PARTICLE_COUNT = 800;
const CYLINDER_RADIUS = 25;
const CYLINDER_LENGTH = 200;

// Pre-compute initial random positions (module-level, no allocations in render)
const _initPositions = new Float32Array(PARTICLE_COUNT * 3);
const _velocities = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  const angle = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * CYLINDER_RADIUS;
  _initPositions[i * 3] = Math.cos(angle) * r;
  _initPositions[i * 3 + 1] = Math.sin(angle) * r;
  _initPositions[i * 3 + 2] = -(Math.random() * CYLINDER_LENGTH);
  _velocities[i] = 0.5 + Math.random() * 1.5;
}

// Module-level geometry + material (shared across mounts, disposed manually)
const _positions = new Float32Array(PARTICLE_COUNT * 3);
_positions.set(_initPositions);

const _geometry = new THREE.BufferGeometry();
_geometry.setAttribute('position', new THREE.BufferAttribute(_positions, 3));

const _material = new THREE.PointsMaterial({
  color: 0xaabbff,
  size: 1.5,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  sizeAttenuation: true,
});

/**
 * Warp speed particles — fake streaks around the camera during fly-to travel.
 * Uses THREE.Points with additive blending for a hyperspace effect.
 *
 * Intensity is driven by CameraController via flightState.intensity (0→1→0):
 * - Alignment phase: 0 (no particles)
 * - Flight ramp-up (0-30%): 0→1
 * - Flight cruise (30-80%): 1
 * - Flight ramp-down (80-100%): 1→0
 */
export function WarpParticles() {
  const pointsRef = useRef<THREE.Points>(null!);
  const smoothIntensity = useRef(0);

  // Reset positions on mount (fresh start per canvas)
  useEffect(() => {
    _positions.set(_initPositions);
    _material.opacity = 0;
    smoothIntensity.current = 0;
    const attr = _geometry.getAttribute('position');
    if (attr) attr.needsUpdate = true;
  }, []);

  useFrame((_state, dt) => {
    const points = pointsRef.current;
    if (!points) return;

    const target = flightState.intensity;

    // Smooth the intensity to avoid popping
    const speed = target > smoothIntensity.current ? 4 : 6; // faster fade-out
    smoothIntensity.current += (target - smoothIntensity.current) * Math.min(1, speed * dt);

    // Snap to zero when very small
    if (smoothIntensity.current < 0.01) {
      smoothIntensity.current = 0;
    }

    const intensity = smoothIntensity.current;

    // Skip if invisible
    if (intensity <= 0) {
      _material.opacity = 0;
      return;
    }

    _material.opacity = intensity * 0.6;
    _material.size = 1.0 + intensity * 1.5; // particles grow with speed

    // Orient particles along camera forward direction
    points.quaternion.copy(cameraQuat);

    // Animate particles: move backward along Z (camera-local)
    // Speed scales with intensity — slow streaks at edges, fast at peak
    const moveSpeed = intensity * 150;

    // Only animate a fraction of particles at low intensity (fewer streaks)
    const activeCount = Math.floor(PARTICLE_COUNT * Math.max(0.05, intensity));

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;

      if (i < activeCount) {
        _positions[i3 + 2] += _velocities[i] * moveSpeed * dt;

        // Respawn ahead if particle went behind camera
        if (_positions[i3 + 2] > 30) {
          const angle = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * CYLINDER_RADIUS;
          _positions[i3] = Math.cos(angle) * r;
          _positions[i3 + 1] = Math.sin(angle) * r;
          _positions[i3 + 2] = -(Math.random() * CYLINDER_LENGTH);
        }
      } else {
        // Inactive particles: push far away (invisible)
        _positions[i3 + 2] = -CYLINDER_LENGTH * 2;
      }
    }

    const attr = _geometry.getAttribute('position');
    if (attr) attr.needsUpdate = true;
  });

  return <points ref={pointsRef} geometry={_geometry} material={_material} />;
}
