import { create } from 'zustand';

interface MinimapState {
  visible: boolean;
  /** Navigation path: ['galaxy'] → ['galaxy','Ori'] → ['galaxy','Ori','sirius'] */
  drillPath: string[];
  /** Selected node — persistent, drives Codex */
  selectedId: string | null;
  /** Highlighted node — ephemeral, from MainHUD hover or globe hover */
  highlightedId: string | null;
  /** Globe interaction flag — blocks main camera when true */
  globeInteracting: boolean;
  /** Pointer is over globe area — blocks star hover */
  pointerOver: boolean;

  toggle: () => void;
  /** Drill into a child node — push to path, clear selection */
  drillIn: (id: string) => void;
  /** Go back one level — pop from path, clear selection */
  drillOut: () => void;
  /** Go to root — reset path to ['galaxy'] */
  goHome: () => void;
  /** Select a node — persistent, opens Codex */
  select: (id: string | null) => void;
  /** Highlight a node — ephemeral, from MainHUD hover */
  highlight: (id: string | null) => void;
  setGlobeInteracting: (v: boolean) => void;
  setPointerOver: (v: boolean) => void;
  /** Close minimap entirely */
  collapse: () => void;
}

export const useMinimapStore = create<MinimapState>((set, get) => ({
  visible: false,
  drillPath: ['galaxy', 'solar-system'],
  selectedId: null,
  highlightedId: null,
  globeInteracting: false,
  pointerOver: false,

  toggle: () => {
    set((s) => ({
      visible: !s.visible,
      // Reset on close
      ...(!s.visible ? {} : { drillPath: ['galaxy'], selectedId: null }),
    }));
  },

  drillIn: (id) => {
    set((s) => ({
      drillPath: [...s.drillPath, id],
      selectedId: null,
    }));
  },

  drillOut: () => {
    const { drillPath } = get();
    if (drillPath.length <= 1) return; // can't go above root
    set({
      drillPath: drillPath.slice(0, -1),
      selectedId: null,
    });
  },

  goHome: () => {
    set({ drillPath: ['galaxy', 'solar-system'], selectedId: null });
  },

  select: (id) => {
    set({ selectedId: id });
  },

  highlight: (id) => {
    set({ highlightedId: id });
  },

  setGlobeInteracting: (v) => {
    set({ globeInteracting: v });
  },

  setPointerOver: (v) => {
    set({ pointerOver: v });
  },

  collapse: () => {
    set({ visible: false, drillPath: ['galaxy', 'solar-system'], selectedId: null, highlightedId: null });
  },
}));

/** Check if pointer is over the minimap globe */
export function isPointerOverGlobe(_clientX: number, _clientY: number): boolean {
  const state = useMinimapStore.getState();
  if (!state.visible) return false;
  // Only block when actively interacting with the globe (dragging/hovering markers)
  return state.globeInteracting || state.pointerOver;
}
