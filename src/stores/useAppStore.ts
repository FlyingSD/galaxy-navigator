import { create } from 'zustand';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';
import type { FlyTarget } from '../core/types';

interface CameraTarget {
  position: THREE.Vector3;
  radius: number;
}

interface AppState {
  selectedPlanet: PlanetData | null;
  cameraTarget: CameraTarget | null;
  flyTarget: FlyTarget | null;
  showOctree: boolean;
  webglLost: boolean;

  toggleOctree: () => void;
  selectPlanet: (planet: PlanetData | null) => void;
  setCameraTarget: (position: THREE.Vector3, radius: number) => void;
  clearCameraTarget: () => void;
  setFlyTarget: (target: FlyTarget | null) => void;
  setWebGLLost: (lost: boolean) => void;
}

// Module-level scratch vector — reused in setCameraTarget to avoid allocations
const _scratchVec3 = new THREE.Vector3();

export const useAppStore = create<AppState>((set) => ({
  selectedPlanet: null,
  cameraTarget: null,
  flyTarget: null,
  showOctree: false,
  webglLost: false,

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

  toggleOctree: () => {
    set((s) => ({ showOctree: !s.showOctree }));
  },

  setWebGLLost: (lost) => {
    set({ webglLost: lost });
  },
}));
