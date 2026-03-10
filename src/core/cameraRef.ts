import type { CameraControls } from '@react-three/drei';

/** Global ref to CameraControls — set by CameraController, read by UI for fly-to actions. */
export let cameraControlsRef: CameraControls | null = null;

export function setCameraControlsRef(controls: CameraControls | null) {
  cameraControlsRef = controls;
}
