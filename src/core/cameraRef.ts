import type * as THREE from 'three';

/** Global ref to camera — set by CameraController, read by UI for fly-to actions. */
export let cameraRef: THREE.Camera | null = null;

export function setCameraRef(cam: THREE.Camera | null) {
  cameraRef = cam;
}
