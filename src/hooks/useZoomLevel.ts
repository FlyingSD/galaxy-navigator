import { useSyncExternalStore } from 'react';
import { useAppStore } from '../stores/useAppStore';
import {
  getCameraDistance,
  getCameraDistanceVersion,
  subscribeCameraDistance,
} from '../core/cameraDistance';

export type ZoomLevel = 'GALAXY' | 'SYSTEM' | 'DETAIL';

// Hysteresis thresholds to prevent flickering at boundary
const THRESHOLD_TO_SYSTEM = 500; // GALAXY → SYSTEM when distance drops below this
const THRESHOLD_TO_GALAXY = 600; // SYSTEM → GALAXY when distance rises above this

let _currentLevel: ZoomLevel = 'SYSTEM';
let _snapshotVersion = 0;
let _lastDistVersion = -1;

function getSnapshot(): ZoomLevel {
  const distVersion = getCameraDistanceVersion();
  if (distVersion === _lastDistVersion) return _currentLevel;
  _lastDistVersion = distVersion;

  const scene = useAppStore.getState().activeScene;

  // DETAIL level: non-galaxy scene types
  if (scene.type === 'star-detail' || scene.type === 'constellation-detail') {
    if (_currentLevel !== 'DETAIL') {
      _currentLevel = 'DETAIL';
      _snapshotVersion++;
    }
    return _currentLevel;
  }

  // Galaxy scene — use distance with hysteresis
  const dist = getCameraDistance();

  if (_currentLevel === 'GALAXY' && dist < THRESHOLD_TO_SYSTEM) {
    _currentLevel = 'SYSTEM';
    _snapshotVersion++;
  } else if (_currentLevel === 'SYSTEM' && dist > THRESHOLD_TO_GALAXY) {
    _currentLevel = 'GALAXY';
    _snapshotVersion++;
  } else if (_currentLevel === 'DETAIL') {
    // Returning from detail → determine by distance
    _currentLevel = dist > THRESHOLD_TO_SYSTEM ? 'GALAXY' : 'SYSTEM';
    _snapshotVersion++;
  }

  return _currentLevel;
}

function subscribe(listener: () => void): () => void {
  // Subscribe to both camera distance changes and store changes
  const unsubDist = subscribeCameraDistance(listener);
  const unsubStore = useAppStore.subscribe(listener);
  return () => {
    unsubDist();
    unsubStore();
  };
}

export function useZoomLevel(): ZoomLevel {
  return useSyncExternalStore(subscribe, getSnapshot);
}
