import { usePanelStore, type PanelId } from '../../stores/usePanelStore';

interface DockButton { id: PanelId; label: string; icon: string; }

const DOCK_ITEMS: DockButton[] = [
  { id: 'atlas', label: 'Атлас', icon: '☰' },
  { id: 'codex', label: 'Кодекс', icon: '◈' },
  { id: 'poi', label: 'Навигация', icon: '◎' },
  { id: 'scale', label: 'Мащаб', icon: '⊥' },
];

export function PanelDock() {
  const panels = usePanelStore((s) => s.panels);
  return (
    <div className="panel-dock">
      {DOCK_ITEMS.map(({ id, label, icon }) => {
        const isActive = panels[id] === 'open';
        const isMinimized = panels[id] === 'minimized';
        return (
          <button
            key={id}
            className={`panel-dock-btn ${isActive ? 'panel-dock-btn-active' : ''}`}
            onClick={() => { const store = usePanelStore.getState(); if (isActive) store.minimize(id); else store.open(id); }}
            title={label}
          >
            <span style={{ marginRight: 4 }}>{icon}</span>
            {label}
            {isMinimized && <span style={{ marginLeft: 4, opacity: 0.5 }}>·</span>}
          </button>
        );
      })}
    </div>
  );
}
