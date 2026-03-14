import { create } from 'zustand';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';
import type { FlyTarget, CanvasScene } from '../core/types';
import {
  worldOffset,
  cameraQuat,
  saveGalaxyCamera,
  restoreGalaxyCamera,
  isGalaxyCameraSaved,
  lastFlightDirection,
} from '../core/floatingOrigin';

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

  // Scene system
  activeScene: CanvasScene;
  pendingScene: CanvasScene | null; // pre-mounted off-screen for shader compilation
  pendingSceneReady: boolean; // compileAsync finished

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

  // Scene swap: two-phase (pre-mount → compile → commit)
  setPendingScene: (scene: CanvasScene | null) => void;
  setPendingSceneReady: () => void;
  swapToStarSystem: (systemId: string) => void;
  swapToGalaxy: () => void;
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

  activeScene: { type: 'galaxy' } as CanvasScene,
  pendingScene: null,
  pendingSceneReady: false,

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

  // --- Pre-mount phase: mount scene off-screen for shader compilation ---
  setPendingScene: (scene) => {
    set({ pendingScene: scene, pendingSceneReady: false });
  },

  setPendingSceneReady: () => {
    set({ pendingSceneReady: true });
  },

  // --- Commit phase: activate the pre-compiled scene ---
  swapToStarSystem: (systemId) => {
    // Save galaxy camera for return (if not already saved by CameraController)
    const state = useAppStore.getState();
    if (state.activeScene.type === 'galaxy' && !isGalaxyCameraSaved()) {
      saveGalaxyCamera();
    }

    // Place camera FAR from the system along arrival direction.
    // Then fly-to a close viewing position → approach animation.
    const dir = lastFlightDirection.clone();
    const hasMeaningfulDir = dir.lengthSq() > 0.01;

    const farDist = 400; // start far away
    const nearDist = 60; // end at comfortable viewing distance

    if (hasMeaningfulDir) {
      worldOffset.copy(dir).negate().multiplyScalar(farDist);
      worldOffset.y += farDist * 0.15;
    } else {
      worldOffset.set(0, farDist * 0.2, farDist);
    }

    // Look toward origin (the star system)
    const lookDir = worldOffset.clone().negate().normalize();
    const lookMat = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      lookDir,
      new THREE.Vector3(0, 1, 0),
    );
    cameraQuat.setFromRotationMatrix(lookMat);

    // Compute near position (same direction, closer)
    const nearPos = new THREE.Vector3();
    if (hasMeaningfulDir) {
      nearPos.copy(dir).negate().multiplyScalar(nearDist);
      nearPos.y += nearDist * 0.25;
    } else {
      nearPos.set(0, nearDist * 0.3, nearDist);
    }

    set({
      activeScene: { type: 'star-detail', systemId },
      pendingScene: null,
      pendingSceneReady: false,
      flyTarget: {
        position: nearPos,
        label: '',
        isApproach: true,
      },
      selectedPlanet: null,
      cameraTarget: null,
      focusedConstellation: null,
      viewingStar: systemId,
      sceneFading: false,
    });
  },

  swapToGalaxy: () => {
    restoreGalaxyCamera();
    set({
      activeScene: { type: 'galaxy' },
      pendingScene: null,
      pendingSceneReady: false,
      selectedPlanet: null,
      cameraTarget: null,
      viewingStar: null,
      sceneFading: false,
    });
  },
}));
