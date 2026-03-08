import * as THREE from 'three';

// Simple shared store (no state management lib needed)
// Planet writes here every frame, CameraController reads it
export const cameraStore = {
  targetPosition: new THREE.Vector3(),
  hasTarget: false,
  targetRadius: 1,
};
