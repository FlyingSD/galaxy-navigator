import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { cameraQuat } from '../core/floatingOrigin';

const PARTICLE_COUNT = 800;
const CYLINDER_RADIUS = 25;
const CYLINDER_LENGTH = 200;
const FADE_DURATION = 0.5; // seconds to fade out after flight ends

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
 * Active ONLY during fly-to, fades out on stop.
 */
export function WarpParticles() {
  const pointsRef = useRef<THREE.Points>(null!);
  const wasFlying = useRef(false);
  const fadeAlpha = useRef(0);

  // Reset positions on mount (fresh start per canvas)
  useEffect(() => {
    _positions.set(_initPositions);
    _material.opacity = 0;
    fadeAlpha.current = 0;
    const attr = _geometry.getAttribute('position');
    if (attr) attr.needsUpdate = true;
  }, []);

  useFrame((_state, dt) => {
    const points = pointsRef.current;
    if (!points) return;

    const flyTarget = useAppStore.getState().flyTarget;
    const isFlying = flyTarget !== null;

    // Track flying state for fade
    if (isFlying && !wasFlying.current) {
      fadeAlpha.current = 0;
    }
    wasFlying.current = isFlying;

    // Update fade alpha
    if (isFlying) {
      fadeAlpha.current = Math.min(1, fadeAlpha.current + dt * 3);
    } else {
      fadeAlpha.current = Math.max(0, fadeAlpha.current - dt / FADE_DURATION);
    }

    // Skip if invisible
    if (fadeAlpha.current <= 0) {
      _material.opacity = 0;
      return;
    }

    _material.opacity = fadeAlpha.current * 0.6;

    // Orient particles along camera forward direction
    points.quaternion.copy(cameraQuat);

    // Animate particles: move backward along Z (camera-local)
    const speed = isFlying ? 150 : 50;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      _positions[i3 + 2] += _velocities[i] * speed * dt;

      // Respawn ahead if particle went behind camera
      if (_positions[i3 + 2] > 30) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * CYLINDER_RADIUS;
        _positions[i3] = Math.cos(angle) * r;
        _positions[i3 + 1] = Math.sin(angle) * r;
        _positions[i3 + 2] = -(Math.random() * CYLINDER_LENGTH);
      }
    }

    const attr = _geometry.getAttribute('position');
    if (attr) attr.needsUpdate = true;
  });

  return <points ref={pointsRef} geometry={_geometry} material={_material} />;
}
