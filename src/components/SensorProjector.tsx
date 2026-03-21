import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { sensorScreenPos } from '../core/sensorState';

// Module-level scratch vector — avoids allocation in useFrame
const _v = new THREE.Vector3();

/**
 * Runs inside Canvas. Projects the selected object's world position
 * to screen coordinates and writes to sensorScreenPos (module-level ref
 * read by the SensorReadout DOM overlay).
 */
export function SensorProjector() {
  useFrame(({ camera, size }) => {
    const state = useAppStore.getState();
    const target = state.cameraTarget;
    if (!target || !state.selectedPlanet) {
      sensorScreenPos.valid = false;
      return;
    }
    _v.copy(target.position);
    _v.project(camera);

    // Behind camera check
    if (_v.z > 1) {
      sensorScreenPos.valid = false;
      return;
    }

    sensorScreenPos.x = ((_v.x + 1) / 2) * size.width;
    sensorScreenPos.y = ((1 - _v.y) / 2) * size.height;
    sensorScreenPos.valid = true;
  });

  return null;
}
