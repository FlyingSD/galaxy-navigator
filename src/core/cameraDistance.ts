import { worldOffset } from './floatingOrigin';

/**
 * Module-level camera distance from origin (Sun).
 * Updated by a rAF loop in App.tsx. Read by useZoomLevel via useSyncExternalStore.
 */
let _distance = worldOffset.length();
let _version = 0;
const _listeners = new Set<() => void>();

export function getCameraDistance(): number {
  return _distance;
}

export function getCameraDistanceVersion(): number {
  return _version;
}

/** Called from App.tsx rAF loop — updates the module-level distance. */
export function updateCameraDistance(): void {
  const d = worldOffset.length();
  // Only notify if changed meaningfully (avoids spurious re-renders)
  if (Math.abs(d - _distance) > 0.5) {
    _distance = d;
    _version++;
    for (const fn of _listeners) fn();
  }
}

export function subscribeCameraDistance(listener: () => void): () => void {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}
