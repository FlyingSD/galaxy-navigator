import { worldOffset, cameraQuat } from './floatingOrigin';
import { useAppStore } from '../stores/useAppStore';
import type { CanvasScene } from './types';

const SAVE_KEY = 'galactic-navigator:save';

/**
 * Pending restore offset — CameraController consumes on first intro frame.
 * Fly-in animates around this position instead of origin.
 */
let _pendingOffset: [number, number, number] | null = null;

export function consumePendingRestore(): [number, number, number] | null {
  if (!_pendingOffset) return null;
  const result = _pendingOffset;
  _pendingOffset = null;
  return result;
}

/** Serializable snapshot of session state */
export interface SavedState {
  // Camera (floating origin)
  offset: [number, number, number];
  quat: [number, number, number, number];
  // Scene
  activeScene: CanvasScene;
  // Selection
  selectedPlanetName: string | null;
  viewingStar: string | null;
  viewingStarGalaxyPos: [number, number, number] | null;
  viewingConstellation: string | null;
  showConstellations: boolean;
  // Meta
  timestamp: number;
}

/** Save current session state to localStorage */
export function saveSession(
  activeScene: CanvasScene,
  opts: {
    selectedPlanetName: string | null;
    viewingStar: string | null;
    viewingStarGalaxyPos: [number, number, number] | null;
    viewingConstellation: string | null;
    showConstellations: boolean;
  },
): void {
  const state: SavedState = {
    offset: [worldOffset.x, worldOffset.y, worldOffset.z],
    quat: [cameraQuat.x, cameraQuat.y, cameraQuat.z, cameraQuat.w],
    activeScene,
    selectedPlanetName: opts.selectedPlanetName,
    viewingStar: opts.viewingStar,
    viewingStarGalaxyPos: opts.viewingStarGalaxyPos,
    viewingConstellation: opts.viewingConstellation,
    showConstellations: opts.showConstellations,
    timestamp: Date.now(),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // localStorage full or unavailable — silently ignore
  }
}

/** Load saved session from localStorage (null if none or corrupt) */
export function loadSession(): SavedState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedState;
    // Basic validation
    if (!parsed.activeScene || !parsed.offset || !parsed.quat) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Check if a saved session exists */
export function hasSavedSession(): boolean {
  return localStorage.getItem(SAVE_KEY) != null;
}

/** Stage camera restore — consumed by CameraController intro animation */
export function restoreCameraFromSave(save: SavedState): void {
  _pendingOffset = [...save.offset];
}

/** Force immediate save from current store + camera state */
export function saveSessionNow(): void {
  const s = useAppStore.getState();
  saveSession(s.activeScene, {
    selectedPlanetName: s.selectedPlanet?.name ?? null,
    viewingStar: s.viewingStar,
    viewingStarGalaxyPos: s.viewingStarGalaxyPos,
    viewingConstellation: s.viewingConstellation,
    showConstellations: s.showConstellations,
  });
}
