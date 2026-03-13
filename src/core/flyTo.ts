import { useAppStore } from '../stores/useAppStore';
import type { FlyTarget } from './types';

/**
 * Fly camera to a FlyTarget.
 * Sets flyTarget in store — CameraController picks it up in useFrame
 * and animates worldOffset via floating origin.
 */
export function flyToTarget(target: FlyTarget): void {
  useAppStore.getState().setFlyTarget(target);
}

/**
 * Cancel any in-progress flight.
 */
export function cancelFlight(): void {
  useAppStore.getState().setFlyTarget(null);
}
