import { create } from 'zustand';

export type PanelId = 'atlas' | 'codex' | 'poi' | 'info' | 'telemetry' | 'breadcrumb' | 'scale';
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
  selectObject: (obj: SelectedObject | null) => void;
  open: (id: PanelId) => void;
  close: (id: PanelId) => void;
  minimize: (id: PanelId) => void;
  toggle: (id: PanelId) => void;
  bringToFront: (id: PanelId) => void;
  closePosition: (position: PanelPosition) => void;
}

const INITIAL_PANELS: Record<PanelId, PanelState> = {
  atlas: 'open', codex: 'hidden', poi: 'hidden', info: 'hidden',
  telemetry: 'hidden', breadcrumb: 'hidden', scale: 'hidden',
};

const ALL_PANEL_IDS = Object.keys(PANEL_CONFIG) as PanelId[];

export const usePanelStore = create<PanelStore>((set) => ({
  panels: { ...INITIAL_PANELS },
  zStack: [],
  selectedObject: null,

  selectObject: (obj) =>
    set(() => {
      if (obj) {
        return { selectedObject: obj, panels: { ...usePanelStore.getState().panels, codex: 'open' as PanelState } };
      }
      return { selectedObject: null, panels: { ...usePanelStore.getState().panels, codex: 'hidden' as PanelState } };
    }),

  open: (id) =>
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
      return { panels: next, zStack };
    }),

  close: (id) => set((state) => ({ panels: { ...state.panels, [id]: 'hidden' }, zStack: state.zStack.filter((p) => p !== id) })),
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
}));
