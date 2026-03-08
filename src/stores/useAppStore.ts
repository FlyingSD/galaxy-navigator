import { create } from 'zustand';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';

type ZoomLevel = 'galaxy' | 'system' | 'planet' | 'surface';

interface CameraTarget {
  position: THREE.Vector3;
  radius: number;
}

interface AppState {
  selectedPlanet: PlanetData | null;
  cameraTarget: CameraTarget | null;
  zoomLevel: ZoomLevel;
  webglLost: boolean;

  selectPlanet: (planet: PlanetData | null) => void;
  setCameraTarget: (position: THREE.Vector3, radius: number) => void;
  clearCameraTarget: () => void;
  setZoomLevel: (level: ZoomLevel) => void;
  setWebGLLost: (lost: boolean) => void;
}

// Module-level scratch vector — reused in setCameraTarget to avoid allocations
const _scratchVec3 = new THREE.Vector3();

export const useAppStore = create<AppState>((set) => ({
  selectedPlanet: null,
  cameraTarget: null,
  zoomLevel: 'system',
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

  setZoomLevel: (level) => {
    set({ zoomLevel: level });
  },

  setWebGLLost: (lost) => {
    set({ webglLost: lost });
  },
}));
