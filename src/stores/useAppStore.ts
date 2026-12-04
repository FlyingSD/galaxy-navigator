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
  discardGalaxySave,
  lastFlightDirection,
  flightState,
} from '../core/floatingOrigin';
import { starHoverState } from '../core/starHoverState';
import { useEngagementStore } from './useEngagementStore';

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
  sceneError: string | null;
  setSceneError: (error: string | null) => void;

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

  // Landing page — true when Canvas has rendered first frame
  sceneReady: boolean;
  setSceneReady: (ready: boolean) => void;

  // Intro — true after user dismisses LandingPage
  appEntered: boolean;
  setAppEntered: () => void;

  // Scene swap
  swapToStarSystem: (systemId: string, galaxyPosition: [number, number, number]) => void;
  swapToConstellation: (abbr: string) => void;
  swapToSpacecraft: (spacecraftId: string) => void;
  swapToGalaxy: () => void;
  /** Lightweight galaxy return during active flight — no camera restore, no flightState guard */
  returnToGalaxyMidFlight: () => void;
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
  sceneError: null,
  setSceneError: (error) => set({ sceneError: error }),

  highlightedObject3D: null,
  selectedExoplanet: null,

  previewTarget: null,
  previewLock: false,

  activeScene: { type: 'galaxy' } as CanvasScene,
  sceneReady: false,
  setSceneReady: (ready) => set({ sceneReady: ready }),

  appEntered: false,
  setAppEntered: () => set({ appEntered: true }),

  pendingStarSystem: null,
  pendingStarGalaxyPos: null,
  viewingSpacecraft: null,

  setHighlightedObject: (obj) => {
    set({ highlightedObject3D: obj });
  },

  selectPlanet: (planet) => {
    set({ selectedPlanet: planet, selectedExoplanet: null });
    if (planet) {
      const eng = useEngagementStore.getState();
      eng.startViewing(planet.name, 'planet', planet.nameBg);
      eng.recordInfoRead(planet.name); // Click = engagement
    }
  },

  selectExoplanet: (exo) => {
    set({ selectedExoplanet: exo, selectedPlanet: null });
    if (exo) {
      const eng = useEngagementStore.getState();
      eng.startViewing(exo.name, 'planet', exo.name);
      eng.recordInfoRead(exo.name);
    }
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
    set({ flyTarget: target ?? null });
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
    const eng = useEngagementStore.getState();
    eng.startViewing(abbr, 'constellation', abbr);
    eng.recordInfoRead(abbr);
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
        // Star → star: place new system in the INACTIVE slot.
        // Check which slot holds the currently active system.
        const activeId = state.activeScene.systemId;
        if (state.pendingStarSystem === activeId) {
          // Slot B is active → use slot A
          slotUpdates.viewingStar = systemId;
          slotUpdates.viewingStarGalaxyPos = galaxyPosition;
        } else {
          // Slot A is active (or neither matches) → use slot B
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
    // Clear galaxy-level star selection (prevents pin sprite lingering in star-detail)
    starHoverState.selected = null;
    starHoverState.hovered = null;
    starHoverState.active = false;
    starHoverState.star = null;
    starHoverState.selectVersion++;
    starHoverState.version++;

    const eng = useEngagementStore.getState();
    eng.startViewing(systemId, 'system', systemId);
    eng.recordInfoRead(systemId);

    // Codex auto-open on arrival is handled in App.tsx's flight-end effect,
    // after restoreAfterFlight — calling it here gets overridden by the restore.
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
    if (flightState.active) return;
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

  returnToGalaxyMidFlight: () => {
    // Lightweight galaxy return — called by cameraPhases during active flight.
    // No flightState guard, no camera restore (flight interpolation continues).
    discardGalaxySave(); // consume stale save so next star-detail entry saves fresh
    set({
      activeScene: { type: 'galaxy' },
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
    // Note: selectedPlanet is NOT cleared — DetailPanel sets it before flight
  },
}));
