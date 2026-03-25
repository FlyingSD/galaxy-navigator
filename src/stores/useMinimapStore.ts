import { create } from 'zustand';

export type MinimapZoneType = 'constellation' | 'system' | 'solar';

/** Drill-down depth: overview → constellation → system */
export type DrillLevel = 'overview' | 'constellation' | 'system';

interface MinimapState {
  visible: boolean;
  /** Current drill-down level */
  drillLevel: DrillLevel;
  /** Selected constellation abbr (level >= constellation) */
  selectedConstellation: string | null;
  /** Selected system id (level >= system) */
  selectedSystem: string | null;
  /** Camera fly target position on globe surface [x, y, z] */
  cameraTarget: [number, number, number] | null;
  globeInteracting: boolean;
  pointerOver: boolean;

  toggle: () => void;
  /** Drill into a constellation — camera flies there, MainHUD updates */
  drillToConstellation: (abbr: string, globePos: [number, number, number]) => void;
  /** Drill into a star system within current constellation */
  drillToSystem: (systemId: string, globePos: [number, number, number]) => void;
  /** Go back one level */
  drillBack: () => void;
  setGlobeInteracting: (v: boolean) => void;
  setPointerOver: (v: boolean) => void;
  /** Close minimap + clear all drill state */
  collapse: () => void;
}

// Default camera position (overview)
const OVERVIEW_CAM: [number, number, number] = [0, 0, 0];

export const useMinimapStore = create<MinimapState>((set, get) => ({
  visible: false,
  drillLevel: 'overview',
  selectedConstellation: null,
  selectedSystem: null,
  cameraTarget: null,
  globeInteracting: false,
  pointerOver: false,

  toggle: () => {
    set((s) => ({
      visible: !s.visible,
      // Reset drill state when hiding
      ...(!s.visible
        ? {}
        : { drillLevel: 'overview' as DrillLevel, selectedConstellation: null, selectedSystem: null, cameraTarget: null }),
    }));
  },

  drillToConstellation: (abbr, globePos) => {
    set({
      drillLevel: 'constellation',
      selectedConstellation: abbr,
      selectedSystem: null,
      cameraTarget: globePos,
    });
  },

  drillToSystem: (systemId, globePos) => {
    set({
      drillLevel: 'system',
      selectedSystem: systemId,
      cameraTarget: globePos,
    });
  },

  drillBack: () => {
    const state = get();
    if (state.drillLevel === 'system') {
      // Back to constellation level — restore constellation camera target
      set({ drillLevel: 'constellation', selectedSystem: null, cameraTarget: null });
    } else if (state.drillLevel === 'constellation') {
      // Back to overview
      set({ drillLevel: 'overview', selectedConstellation: null, cameraTarget: OVERVIEW_CAM });
    }
  },

  setGlobeInteracting: (v) => {
    set({ globeInteracting: v });
  },

  setPointerOver: (v) => {
    set({ pointerOver: v });
  },

  collapse: () => {
    set({
      visible: false,
      drillLevel: 'overview',
      selectedConstellation: null,
      selectedSystem: null,
      cameraTarget: null,
    });
  },
}));

/** Check if pointer is over the minimap globe */
export function isPointerOverGlobe(clientX: number, clientY: number): boolean {
  const state = useMinimapStore.getState();
  if (!state.visible) return false;
  if (state.pointerOver) return true;
  const cx = window.innerWidth * 0.5;
  const cy = window.innerHeight * 0.65;
  const r = window.innerHeight * 0.3;
  const dx = clientX - cx;
  const dy = clientY - cy;
  return dx * dx + dy * dy < r * r;
}
