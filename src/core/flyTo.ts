import * as THREE from 'three';
import { flightDuration } from './sCurve';
import { cameraControlsRef } from './cameraRef';
import { useAppStore } from '../stores/useAppStore';
import type { FlyTarget } from './types';

// Module-level scratch vectors — reused, NO allocations in per-frame paths
const _end = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

/**
 * Fly camera to a FlyTarget.
 * Sets flyTarget in store — CameraController picks it up in useFrame.
 */
export function flyToTarget(target: FlyTarget): void {
  useAppStore.getState().setFlyTarget(target);
}

/**
 * Direct flight to a position.
 * Uses cameraControlsRef.setLookAt with smooth transition.
 */
export function flyToPosition(position: THREE.Vector3): void {
  if (!cameraControlsRef) return;

  const cam = cameraControlsRef.camera;
  _end.copy(position);

  const distance = cam.position.distanceTo(_end);
  const duration = flightDuration(distance);

  void cameraControlsRef.setLookAt(
    cam.position.x,
    cam.position.y,
    cam.position.z,
    _end.x,
    _end.y,
    _end.z,
    true,
  );

  cameraControlsRef.smoothTime = duration;
}

/**
 * Cancel any in-progress flight.
 */
export function cancelFlight(): void {
  useAppStore.getState().setFlyTarget(null);

  if (cameraControlsRef) {
    void cameraControlsRef.reset(false);
  }
}

/**
 * Rotate camera to look toward a direction (for constellations/stars).
 * Camera stays at current position — only the look-at target changes.
 */
export function flyToDirection(direction: THREE.Vector3): void {
  if (!cameraControlsRef) return;

  useAppStore.getState().selectPlanet(null);

  const cam = cameraControlsRef.camera;

  // Look at a point 200 units in the given direction from current position
  _lookTarget.copy(direction).normalize().multiplyScalar(200).add(cam.position);

  void cameraControlsRef.setLookAt(
    cam.position.x,
    cam.position.y,
    cam.position.z,
    _lookTarget.x,
    _lookTarget.y,
    _lookTarget.z,
    true,
  );
}
