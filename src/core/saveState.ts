import { worldOffset, cameraQuat } from './floatingOrigin';
import { useAppStore } from '../stores/useAppStore';
import type { CanvasScene } from './types';

const SAVE_KEY = 'galactic-navigator:save';

/** Module-level flag: set when camera was restored from save, consumed by CameraController */
export let restoredFromSave = false;

export function clearRestoredFlag(): void {
  restoredFromSave = false;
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

/** Restore camera position from saved state */
export function restoreCameraFromSave(save: SavedState): void {
  worldOffset.set(save.offset[0], save.offset[1], save.offset[2]);
  cameraQuat.set(save.quat[0], save.quat[1], save.quat[2], save.quat[3]);
  restoredFromSave = true;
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
