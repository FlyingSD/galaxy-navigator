import { create } from 'zustand';

export type PanelId = 'atlas' | 'codex' | 'poi' | 'info' | 'telemetry' | 'breadcrumb' | 'scale' | 'scale-nav' | 'notegraph' | 'onboard';
export type PanelState = 'hidden' | 'minimized' | 'open';
export type PanelPosition = 'left' | 'right' | 'bottom';

interface PanelConfig {
  position: PanelPosition;
  title: string;
  exclusive?: boolean;
}

export const PANEL_CONFIG: Record<PanelId, PanelConfig> = {
  atlas:      { position: 'left',   title: 'STELLAR ATLAS',    exclusive: true },
  info:       { position: 'left',   title: 'ИНФОРМАЦИЯ',       exclusive: true },
  codex:      { position: 'right',  title: 'STELLAR CODEX',    exclusive: true },
  poi:        { position: 'right',  title: 'НАВИГАЦИЯ',        exclusive: true },
  telemetry:  { position: 'bottom', title: 'WARP TELEMETRY' },
  breadcrumb: { position: 'bottom', title: 'LOCATION' },
  scale:      { position: 'right',  title: 'МАЩАБ' },
  'scale-nav': { position: 'left',   title: 'СПЕКТРАЛНА ЛЕНТА', exclusive: true },
  notegraph:  { position: 'right',  title: 'БЕЛЕЖНИК' },
  onboard:    { position: 'right',  title: 'ГАЛАКТИЧЕСКИ ИНТЕРНЕТ' },
};

const SMALL_SCREEN_WIDTH = 1400;

export interface SelectedObject {
  label: string;
  type: 'planet' | 'star' | 'constellation' | 'mission' | 'dso' | 'sun' | 'moon';
  rgb: [number, number, number];
}

interface PanelStore {
  panels: Record<PanelId, PanelState>;
  zStack: PanelId[];
  selectedObject: SelectedObject | null;

  // PRD §9: track which panels the user opened manually vs auto-opened
  manuallyOpened: Partial<Record<PanelId, boolean>>;
  // PRD §9: snapshot of panel states before flight auto-minimization
  preFlightState: Record<PanelId, PanelState> | null;
  // PRD §9: true while panels are auto-minimized for flight
  flightMinimized: boolean;

  selectObject: (obj: SelectedObject | null) => void;
  open: (id: PanelId, manual?: boolean) => void;
  close: (id: PanelId) => void;
  minimize: (id: PanelId) => void;
  toggle: (id: PanelId) => void;
  bringToFront: (id: PanelId) => void;
  closePosition: (position: PanelPosition) => void;

  // PRD §9: flight panel coordination
  minimizeForFlight: () => void;
  restoreAfterFlight: () => void;
}

const INITIAL_PANELS: Record<PanelId, PanelState> = {
  atlas: 'minimized', codex: 'hidden', poi: 'hidden', info: 'hidden',
  telemetry: 'hidden', breadcrumb: 'hidden', scale: 'hidden', 'scale-nav': 'hidden',
  notegraph: 'hidden', onboard: 'hidden',
};

const ALL_PANEL_IDS = Object.keys(PANEL_CONFIG) as PanelId[];

export const usePanelStore = create<PanelStore>((set) => ({
  panels: { ...INITIAL_PANELS },
  zStack: [],
  selectedObject: null,
  manuallyOpened: {},
  preFlightState: null,
  flightMinimized: false,

  selectObject: (obj) =>
    set((state) => {
      if (obj) {
        // Auto-open codex — mark as NOT manually opened
        return {
          selectedObject: obj,
          panels: { ...state.panels, codex: 'open' as PanelState },
          manuallyOpened: { ...state.manuallyOpened, codex: false },
        };
      }
      return {
        selectedObject: null,
        panels: { ...state.panels, codex: 'hidden' as PanelState },
      };
    }),

  open: (id, manual = true) =>
    set((state) => {
      const config = PANEL_CONFIG[id];
      const next = { ...state.panels, [id]: 'open' as PanelState };
      const isSmall = typeof window !== 'undefined' && window.innerWidth < SMALL_SCREEN_WIDTH;
      if (isSmall) {
        for (const pid of ALL_PANEL_IDS) {
          if (pid !== id && next[pid] === 'open') next[pid] = 'minimized';
        }
      } else if (config.exclusive) {
        for (const pid of ALL_PANEL_IDS) {
          if (pid !== id && PANEL_CONFIG[pid].position === config.position && next[pid] === 'open') next[pid] = 'minimized';
        }
      }
      const zStack = state.zStack.filter((p) => p !== id);
      zStack.push(id);
      return {
        panels: next,
        zStack,
        manuallyOpened: { ...state.manuallyOpened, [id]: manual },
      };
    }),

  close: (id) => set((state) => ({
    panels: { ...state.panels, [id]: 'hidden' },
    zStack: state.zStack.filter((p) => p !== id),
    manuallyOpened: { ...state.manuallyOpened, [id]: false },
  })),
  minimize: (id) => set((state) => ({ panels: { ...state.panels, [id]: 'minimized' } })),
  toggle: (id) => set((state) => {
    const current = state.panels[id];
    if (current === 'open') return { panels: { ...state.panels, [id]: 'minimized' } };
    usePanelStore.getState().open(id);
    return {};
  }),
  bringToFront: (id) => set((state) => {
    if (state.zStack[state.zStack.length - 1] === id) return state;
    const zStack = state.zStack.filter((p) => p !== id);
    zStack.push(id);
    return { zStack };
  }),
  closePosition: (position) => set((state) => {
    const next = { ...state.panels };
    for (const pid of ALL_PANEL_IDS) {
      if (PANEL_CONFIG[pid].position === position && next[pid] !== 'hidden') next[pid] = 'hidden';
    }
    return { panels: next };
  }),

  // PRD §9: Save current panel state and minimize all open panels for flight
  minimizeForFlight: () => set((state) => {
    if (state.flightMinimized) return state;
    const next = { ...state.panels };
    for (const pid of ALL_PANEL_IDS) {
      if (next[pid] === 'open') next[pid] = 'minimized';
    }
    return {
      preFlightState: { ...state.panels },
      panels: next,
      flightMinimized: true,
    };
  }),

  // PRD §9: Restore panel state saved before flight
  restoreAfterFlight: () => set((state) => {
    if (!state.flightMinimized || !state.preFlightState) return state;
    return {
      panels: { ...state.preFlightState },
      preFlightState: null,
      flightMinimized: false,
    };
  }),
}));
