import { create } from 'zustand';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';
import type { FlyTarget, CanvasScene } from '../core/types';
import { captureCanvas } from '../core/canvasSnapshot';
import { saveGalaxyCamera, restoreGalaxyCamera, isGalaxyCameraSaved } from '../core/floatingOrigin';

interface CameraTarget {
  position: THREE.Vector3;
  radius: number;
}

interface AppState {
  selectedPlanet: PlanetData | null;
  cameraTarget: CameraTarget | null;
  flyTarget: FlyTarget | null;
  focusedConstellation: string | null; // arrived at, showing "Explore" button
  viewingConstellation: string | null; // in detail view
  viewingStar: string | null; // in star system detail view
  returnToConstellation: string | null; // restore camera here after exiting detail
  sceneFading: boolean;
  showOctree: boolean;
  webglLost: boolean;

  // Canvas swap system
  activeScene: CanvasScene;
  transitionSnapshot: string | null;
  transitionReady: boolean;

  toggleOctree: () => void;
  selectPlanet: (planet: PlanetData | null) => void;
  setCameraTarget: (position: THREE.Vector3, radius: number) => void;
  clearCameraTarget: () => void;
  setFlyTarget: (target: FlyTarget | null) => void;
  setFocusedConstellation: (abbr: string | null) => void;
  setViewingConstellation: (abbr: string | null) => void;
  setViewingStar: (systemId: string | null) => void;
  setReturnToConstellation: (abbr: string | null) => void;
  setSceneFading: (fading: boolean) => void;
  setWebGLLost: (lost: boolean) => void;

  // Canvas swap actions
  swapToStarSystem: (systemId: string) => void;
  swapToGalaxy: () => void;
  setTransitionReady: () => void;
  clearTransition: () => void;
}

// Module-level scratch vector — reused in setCameraTarget to avoid allocations
const _scratchVec3 = new THREE.Vector3();

export const useAppStore = create<AppState>((set) => ({
  selectedPlanet: null,
  cameraTarget: null,
  flyTarget: null,
  focusedConstellation: null,
  viewingConstellation: null,
  viewingStar: null,
  returnToConstellation: null,
  sceneFading: false,
  showOctree: false,
  webglLost: false,

  // Canvas swap system
  activeScene: { type: 'galaxy' } as CanvasScene,
  transitionSnapshot: null,
  transitionReady: false,

  selectPlanet: (planet) => {
    set({ selectedPlanet: planet });
    if (!planet) {
      set({ cameraTarget: null });
    }
  },

  setCameraTarget: (position, radius) => {
    _scratchVec3.copy(position);
    set({
      cameraTarget: { position: _scratchVec3.clone(), radius },
    });
  },

  clearCameraTarget: () => {
    set({ cameraTarget: null });
  },

  setFlyTarget: (target) => {
    set({ flyTarget: target });
  },

  setFocusedConstellation: (abbr) => {
    set({ focusedConstellation: abbr });
  },

  setViewingConstellation: (abbr) => {
    set({ viewingConstellation: abbr, focusedConstellation: null });
  },

  setViewingStar: (systemId) => {
    set({ viewingStar: systemId });
  },

  setReturnToConstellation: (abbr) => {
    set({ returnToConstellation: abbr });
  },

  setSceneFading: (fading) => {
    set({ sceneFading: fading });
  },

  toggleOctree: () => {
    set((s) => ({ showOctree: !s.showOctree }));
  },

  setWebGLLost: (lost) => {
    set({ webglLost: lost });
  },

  // --- Canvas swap actions ---
  swapToStarSystem: (systemId) => {
    const snapshot = captureCanvas();
    const state = useAppStore.getState();
    // Save galaxy camera if coming from galaxy and not already saved
    // (CameraController pre-saves before fly-to; direct swaps save here)
    if (state.activeScene.type === 'galaxy' && !isGalaxyCameraSaved()) {
      saveGalaxyCamera();
    }
    set({
      transitionSnapshot: snapshot,
      transitionReady: false,
      activeScene: { type: 'star-detail', systemId },
      flyTarget: null,
      selectedPlanet: null,
      cameraTarget: null,
      focusedConstellation: null,
      viewingStar: systemId,
      sceneFading: false, // clear warp effect
    });
  },

  swapToGalaxy: () => {
    const snapshot = captureCanvas();
    restoreGalaxyCamera();
    set({
      transitionSnapshot: snapshot,
      transitionReady: false,
      activeScene: { type: 'galaxy' },
      flyTarget: null,
      selectedPlanet: null,
      cameraTarget: null,
      viewingStar: null,
      sceneFading: false, // clear warp effect if active
    });
  },

  setTransitionReady: () => {
    set({ transitionReady: true });
  },

  clearTransition: () => {
    set({ transitionSnapshot: null, transitionReady: false });
  },
}));
