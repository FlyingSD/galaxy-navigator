import * as THREE from 'three';

/** Module-level uniforms shared between CameraController and galaxy layer components.
 * CameraController writes .value each frame; shaders read it at draw time.
 * Zero React re-renders. */
export const galaxyUniforms = {
  starOpacity: { value: 1.0 },
  u_cameraPosition: { value: new THREE.Vector3() },
};
