import * as THREE from 'three';

/**
 * Floating Origin system.
 *
 * Camera is ALWAYS at (0,0,0). Instead of moving the camera,
 * we move the entire world in the opposite direction.
 * This prevents float32 precision issues at large distances.
 *
 * worldOffset = where the camera "would be" in world coordinates.
 * All world objects are rendered at (their real position - worldOffset).
 */

// World offset — the camera's "virtual" position in world space
export const worldOffset = new THREE.Vector3(0, 30, 80);

// Camera look direction (quaternion for smooth rotation)
export const cameraQuat = new THREE.Quaternion();

// Initialize looking toward origin from starting position
const _initDir = new THREE.Vector3(0, -30, -80).normalize();
cameraQuat.setFromUnitVectors(new THREE.Vector3(0, 0, -1), _initDir);
