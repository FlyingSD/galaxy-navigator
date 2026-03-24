import { create } from 'zustand';
import * as THREE from 'three';
import type { PlanetData } from '../data/planets';
import type { Exoplanet } from '../data/starSystems';
import type { FlyTarget, CanvasScene } from '../core/types';
import {
  worldOffset,
  cameraQuat,
  saveGalaxyCamera,
  restoreGalaxyCamera,
  isGalaxyCameraSaved,
  lastFlightDirection,
  flightState,
} from '../core/floatingOrigin';

interface CameraTarget {
  position: THREE.Vector3;
  radius: number;
}

export interface HighlightedObject3D {
  type: 'planet' | 'star' | 'constellation' | 'spacecraft';
  id: string;
}

interface AppState {
  selectedPlanet: PlanetData | null;
  cameraTarget: CameraTarget | null;
  flyTarget: FlyTarget | null;
  focusedConstellation: string | null; // arrived at, showing "Explore" button
  viewingConstellation: string | null; // in detail view
  viewingStar: string | null; // in star system detail view
  viewingStarGalaxyPos: [number, number, number] | null; // galaxy position of viewingStar
  returnToConstellation: string | null; // restore camera here after exiting detail
  sceneFading: boolean;
  showOctree: boolean;
  showConstellations: boolean;
  webglLost: boolean;

  // 3D ↔ UI sync: highlighted object from Atlas hover/click or 3D click
  highlightedObject3D: HighlightedObject3D | null;

  // Exoplanet selection (star-detail scene)
  selectedExoplanet: Exoplanet | null;

  // Preview sphere (holographic scan)
  previewTarget: PlanetData | null;
  previewLock: boolean;

  // Scene system
  activeScene: CanvasScene;
  pendingStarSystem: string | null; // pre-mounted next star for star-to-star hops
  pendingStarGalaxyPos: [number, number, number] | null;

  setHighlightedObject: (obj: HighlightedObject3D | null) => void;
  toggleOctree: () => void;
  toggleConstellations: () => void;
  selectPlanet: (planet: PlanetData | null) => void;
  selectExoplanet: (exo: Exoplanet | null) => void;
  setCameraTarget: (position: THREE.Vector3, radius: number) => void;
  clearCameraTarget: () => void;
  setFlyTarget: (target: FlyTarget | null) => void;
  setFocusedConstellation: (abbr: string | null) => void;
  setViewingConstellation: (abbr: string | null) => void;
  setViewingStar: (systemId: string | null, galaxyPos?: [number, number, number]) => void;
  setReturnToConstellation: (abbr: string | null) => void;
  setSceneFading: (fading: boolean) => void;
  setWebGLLost: (lost: boolean) => void;

  setPendingStarSystem: (systemId: string | null, galaxyPos?: [number, number, number]) => void;

  // Preview sphere
  setPreviewTarget: (planet: PlanetData | null) => void;
  clearPreview: () => void;

  // Spacecraft detail
  viewingSpacecraft: string | null;

  // Teleport: instant camera placement (no flight animation)
  teleportToTarget: (position: THREE.Vector3, lookAt?: THREE.Vector3) => void;

  // Scene swap
  swapToStarSystem: (systemId: string, galaxyPosition: [number, number, number]) => void;
  swapToConstellation: (abbr: string) => void;
  swapToSpacecraft: (spacecraftId: string) => void;
  swapToGalaxy: () => void;
}

// Module-level scratch vector — reused in setCameraTarget to avoid allocations
const _scratchVec3 = new THREE.Vector3();

export const useAppStore = create<AppState>((set, get) => ({
  selectedPlanet: null,
  cameraTarget: null,
  flyTarget: null,
  focusedConstellation: null,
  viewingConstellation: null,
  viewingStar: null,
  viewingStarGalaxyPos: null,
  returnToConstellation: null,
  sceneFading: false,
  showOctree: false,
  showConstellations: true,
  webglLost: false,

  highlightedObject3D: null,
  selectedExoplanet: null,

  previewTarget: null,
  previewLock: false,

  activeScene: { type: 'galaxy' } as CanvasScene,
  pendingStarSystem: null,
  pendingStarGalaxyPos: null,
  viewingSpacecraft: null,

  setHighlightedObject: (obj) => {
    set({ highlightedObject3D: obj });
  },

  selectPlanet: (planet) => {
    set({ selectedPlanet: planet, selectedExoplanet: null });
  },

  selectExoplanet: (exo) => {
    set({ selectedExoplanet: exo, selectedPlanet: null });
  },

  setCameraTarget: (position, radius) => {
    const current = get().cameraTarget;
    if (current && current.radius === radius) {
      const dx = position.x - current.position.x;
      const dy = position.y - current.position.y;
      const dz = position.z - current.position.z;
      if (dx * dx + dy * dy + dz * dz < 0.0001) return; // skip no-op update
    }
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

  setViewingStar: (systemId, galaxyPos) => {
    set({
      viewingStar: systemId,
      viewingStarGalaxyPos: galaxyPos ?? null,
    });
  },

  setPendingStarSystem: (systemId, galaxyPos) => {
    set({
      pendingStarSystem: systemId,
      pendingStarGalaxyPos: galaxyPos ?? null,
    });
  },

  setPreviewTarget: (planet) => {
    set({ previewTarget: planet, previewLock: planet != null });
  },

  clearPreview: () => {
    set({ previewTarget: null, previewLock: false });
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

  toggleConstellations: () => {
    set((s) => ({ showConstellations: !s.showConstellations }));
  },

  setWebGLLost: (lost) => {
    set({ webglLost: lost });
  },

  // --- Teleport (instant camera jump) ---

  teleportToTarget: (position, lookAt) => {
    if (flightState.active) return;

    // Set worldOffset directly (camera is always at origin)
    worldOffset.copy(position);

    // Orient camera toward lookAt point (or forward along -Z)
    if (lookAt) {
      const dir = new THREE.Vector3().subVectors(lookAt, position).normalize();
      const mat = new THREE.Matrix4().lookAt(
        new THREE.Vector3(),
        dir,
        new THREE.Vector3(0, 1, 0),
      );
      cameraQuat.setFromRotationMatrix(mat);
    }

    // Clear any pending flight
    set({ flyTarget: null });
  },

  // --- Scene swap ---

  swapToConstellation: (abbr) => {
    // Block swap while camera is in flight — prevents state corruption
    if (flightState.active) return;

    if (!isGalaxyCameraSaved()) {
      saveGalaxyCamera();
    }

    // Camera at z=80 looking face-on at the 2D constellation pattern
    worldOffset.set(0, 0, 80);
    const lookDir = new THREE.Vector3(0, 0, -1);
    const lookMat = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      lookDir,
      new THREE.Vector3(0, 1, 0),
    );
    cameraQuat.setFromRotationMatrix(lookMat);

    set({
      activeScene: { type: 'constellation-detail', abbr },
      viewingConstellation: abbr,
      focusedConstellation: null,
      selectedPlanet: null,
      cameraTarget: null,
      highlightedObject3D: null,
      previewTarget: null,
      previewLock: false,
      sceneFading: false,
    });
  },

  swapToStarSystem: (systemId, galaxyPosition) => {
    // Save galaxy camera for return (if not already saved by CameraController)
    const state = useAppStore.getState();
    if (state.activeScene.type === 'galaxy' && !isGalaxyCameraSaved()) {
      saveGalaxyCamera();
    }

    // Remember which constellation we came from (for breadcrumb navigation)
    if (state.activeScene.type === 'constellation-detail') {
      set({ returnToConstellation: state.activeScene.abbr });
    }

    const [gx, gy, gz] = galaxyPosition;

    // Place camera FAR from the star system along APPROACH direction.
    // Camera appears on the side you're coming from, facing the star.
    // worldOffset = galaxyPosition - arrivalDirection * farDist
    const dir = lastFlightDirection.clone();
    const hasMeaningfulDir = dir.lengthSq() > 0.01;

    const farDist = 400; // start far away
    const nearDist = 60; // end at comfortable viewing distance

    if (hasMeaningfulDir) {
      worldOffset.set(
        gx - dir.x * farDist,
        gy - dir.y * farDist + farDist * 0.15,
        gz - dir.z * farDist,
      );
    } else {
      worldOffset.set(gx, gy + farDist * 0.2, gz + farDist);
    }

    // Look toward the star (at galaxyPosition)
    const lookDir = new THREE.Vector3(
      gx - worldOffset.x,
      gy - worldOffset.y,
      gz - worldOffset.z,
    ).normalize();
    const lookMat = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      lookDir,
      new THREE.Vector3(0, 1, 0),
    );
    cameraQuat.setFromRotationMatrix(lookMat);

    // Compute near position (same direction, closer to star)
    const nearPos = new THREE.Vector3();
    if (hasMeaningfulDir) {
      nearPos.set(
        gx - dir.x * nearDist,
        gy - dir.y * nearDist + nearDist * 0.25,
        gz - dir.z * nearDist,
      );
    } else {
      nearPos.set(gx, gy + nearDist * 0.3, gz + nearDist);
    }

    // If the system isn't in any slot yet (direct swap without flight pre-mount),
    // place it in a slot now. This handles POIPanel's fallback path.
    const alreadyInSlot = state.viewingStar === systemId || state.pendingStarSystem === systemId;

    const slotUpdates: Record<string, unknown> = {};
    if (!alreadyInSlot) {
      if (state.activeScene.type === 'star-detail') {
        // Star → star without pre-mount: use inactive slot
        const activeId = state.activeScene.systemId;
        if (state.viewingStar !== activeId) {
          slotUpdates.viewingStar = systemId;
          slotUpdates.viewingStarGalaxyPos = galaxyPosition;
        } else {
          slotUpdates.pendingStarSystem = systemId;
          slotUpdates.pendingStarGalaxyPos = galaxyPosition;
        }
      } else {
        slotUpdates.viewingStar = systemId;
        slotUpdates.viewingStarGalaxyPos = galaxyPosition;
      }
    }

    set({
      ...slotUpdates,
      activeScene: { type: 'star-detail', systemId, galaxyPosition },
      flyTarget: {
        position: nearPos,
        lookAt: new THREE.Vector3(gx, gy, gz),
        label: '',
        isApproach: true,
      },
      selectedPlanet: null,
      cameraTarget: null,
      highlightedObject3D: null,
      focusedConstellation: null,
      previewTarget: null,
      previewLock: false,
      sceneFading: false,
    });
  },

  swapToSpacecraft: (spacecraftId) => {
    if (flightState.active) return;

    // No saveGalaxyCamera — worldOffset is not modified during spacecraft-detail,
    // so the camera returns to its exact position on exit (no restore needed).
    set({
      activeScene: { type: 'spacecraft-detail', spacecraftId },
      viewingSpacecraft: spacecraftId,
      selectedPlanet: null,
      cameraTarget: null,
      highlightedObject3D: null,
      previewTarget: null,
      previewLock: false,
      sceneFading: false,
    });
  },

  swapToGalaxy: () => {
    restoreGalaxyCamera();
    set({
      activeScene: { type: 'galaxy' },
      selectedPlanet: null,
      selectedExoplanet: null,
      cameraTarget: null,
      highlightedObject3D: null,
      previewTarget: null,
      previewLock: false,
      viewingStar: null,
      viewingStarGalaxyPos: null,
      viewingConstellation: null,
      viewingSpacecraft: null,
      returnToConstellation: null,
      pendingStarSystem: null,
      pendingStarGalaxyPos: null,
      sceneFading: false,
    });
  },
}));
