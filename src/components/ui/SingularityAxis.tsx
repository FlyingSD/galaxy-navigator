/**
 * SingularityAxis — Arc-ring navigation connected to stores.
 *
 * Wraps the pure ArcAxis UI with SpaceNode→AxisNode mapping,
 * panel state management, and bidirectional store sync.
 */
import { useRef, useMemo, useEffect, useState } from 'react';
import { usePanelStore, type PanelState, type SelectedObject } from '../../stores/usePanelStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { getGalaxyTree, type SpaceNode } from '../../core/spaceTree';
import { ArcAxis, type AxisNode, type AxisCallbacks } from './singularity-axis';

// ── SpaceNode → AxisNode mapping ──────────────────────────────────────────

const NODE_ICONS: Record<string, string> = {
  galaxy: '✧', system: '☉', constellation: '✦', star: '★',
  planet: '●', nebula: '◉', dso: '◎', info: 'ℹ',
};

function toAxisNode(node: SpaceNode): AxisNode {
  return {
    id: node.id,
    label: node.nameBg,
    icon: NODE_ICONS[node.type] ?? '·',
    type: node.type,
    desc: node.description,
    children: node.children.length > 0
      ? node.children.map(toAxisNode)
      : undefined,
  };
}

// ── Type → SelectedObject mapping (for Codex) ─────────────────────────────

const TYPE_MAP: Record<string, SelectedObject['type']> = {
  constellation: 'constellation', system: 'star', star: 'star',
  planet: 'planet', nebula: 'dso', dso: 'dso', info: 'dso', galaxy: 'dso',
};

const RGB_MAP: Record<string, [number, number, number]> = {
  constellation: [232, 168, 64], system: [62, 218, 224], star: [232, 168, 64],
  planet: [74, 222, 128], nebula: [224, 96, 85], dso: [224, 96, 85],
  info: [62, 218, 224], galaxy: [170, 102, 255],
};

// ── Build structured tree (3 categories at root) ───────────────────────────

function buildAxisTree(): AxisNode {
  const tree = getGalaxyTree();
  const solar = tree.children.find((c) => c.id === 'solar-system');
  const constellations = tree.children.filter((c) => c.type === 'constellation');

  const rootChildren: AxisNode[] = [];

  // 1. Solar System
  if (solar) {
    rootChildren.push(toAxisNode(solar));
  }

  // 2. Star Sky (88 constellations grouped)
  if (constellations.length > 0) {
    rootChildren.push({
      id: 'star-sky',
      label: 'ЗВЕЗДНО НЕБЕ',
      icon: '✦',
      type: 'constellation',
      desc: '88 съзвездия на нощното небе',
      children: constellations.map(toAxisNode),
    });
  }

  return {
    id: 'galaxy',
    label: 'МЛЕЧЕН ПЪТ',
    icon: '✧',
    type: 'galaxy',
    children: rootChildren,
  };
}

// ── Component ──────────────────────────────────────────────────────────────

export function SingularityAxis() {
  const panelState: PanelState = usePanelStore((s) => s.panels['scale-nav']);
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewH, setViewH] = useState(600);

  // Build axis tree once
  const axisTree = useMemo(() => buildAxisTree(), []);

  // Measure container height
  useEffect(() => {
    const measure = () => {
      if (containerRef.current) setViewH(containerRef.current.clientHeight);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Callbacks → store sync
  const callbacks: AxisCallbacks = useMemo(() => ({
    onScrollFocus: (item) => {
      // Highlight on globe as lens passes over items
      useMinimapStore.getState().highlight(item.id);
    },

    onItemClick: (item) => {
      // Select + open Codex
      useMinimapStore.getState().select(item.id);
      const type = TYPE_MAP[item.type ?? ''] ?? 'dso';
      const rgb = RGB_MAP[item.type ?? ''] ?? [62, 218, 224];
      usePanelStore.getState().selectObject({
        label: item.label,
        type,
        rgb,
      });
    },

    onDrillDown: (item) => {
      // Sync globe drill (map axis categories to minimap drillPath)
      const ms = useMinimapStore.getState();
      if (item.id === 'solar-system') {
        // Drill to solar system on globe
        useMinimapStore.setState({
          drillPath: ['galaxy', 'solar-system'],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.id === 'star-sky') {
        // Go to galaxy level on globe (constellations)
        useMinimapStore.setState({
          drillPath: ['galaxy'],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.type === 'constellation') {
        // Drill into specific constellation on globe
        useMinimapStore.setState({
          drillPath: ['galaxy', item.id],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.type === 'planet') {
        // Drill into planet on globe (if supported)
        const dp = ms.drillPath;
        useMinimapStore.setState({
          drillPath: [...dp, item.id],
          selectedId: null,
          highlightedId: null,
        });
      }
    },

    onBackStep: (depth) => {
      // Navigate globe to match axis depth
      // depth 0 = root (galaxy), 1 = category (solar-system or star-sky), 2+ = deeper
      if (depth === 0) {
        // Back to galaxy root
        useMinimapStore.setState({
          drillPath: ['galaxy', 'solar-system'],
          selectedId: null,
          highlightedId: null,
        });
      } else {
        // Pop minimap drillPath to match
        const dp = useMinimapStore.getState().drillPath;
        if (dp.length > 1) {
          useMinimapStore.setState({
            drillPath: dp.slice(0, -1),
            selectedId: null,
            highlightedId: null,
          });
        }
      }
    },

    onHoverPreview: (id) => {
      useMinimapStore.getState().highlight(id);
    },
  }), []);

  // ── Render ──────────────────────────────────────────────────────────────

  if (panelState === 'hidden') return null;

  if (panelState === 'minimized') {
    return (
      <div
        data-ui-panel="scale-nav-mini"
        style={{
          position: 'absolute', top: 12, left: 0, bottom: 12, zIndex: 30,
          width: 46, display: 'flex', flexDirection: 'column',
          alignItems: 'center', paddingTop: 20, gap: 16, pointerEvents: 'auto',
          background: 'linear-gradient(to right, rgba(8,12,20,0.6), transparent)',
        }}
      >
        <div style={{
          position: 'absolute', top: 0, left: 0, bottom: 0, width: 2,
          background: 'var(--accent-teal)',
          boxShadow: '0 0 8px rgba(62,218,224,0.25)',
        }} />
        <button
          onClick={() => usePanelStore.getState().open('scale-nav')}
          style={{
            width: 32, height: 32, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: 14, borderRadius: '50%',
            background: 'rgba(62,218,224,0.1)', border: 'none',
            color: 'var(--accent-teal)', cursor: 'pointer',
            boxShadow: '0 0 12px rgba(62,218,224,0.2)',
          }}
          title="Сингулярна ос"
        >◎</button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-ui-panel="scale-nav"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 30,
        overflow: 'hidden',
        pointerEvents: 'none',
        fontFamily: "'JetBrains Mono', 'Outfit', system-ui, sans-serif",
        color: '#e0e6f0',
      }}
    >
      {/* Header controls — top right */}
      <div style={{
        position: 'absolute', top: 14, right: 20, zIndex: 25,
        display: 'flex', gap: 6, pointerEvents: 'auto',
      }}>
        <button
          onClick={() => usePanelStore.getState().open('atlas')}
          style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.35)', fontSize: 10, cursor: 'pointer',
            padding: '4px 8px', fontFamily: "'JetBrains Mono', monospace",
            letterSpacing: '1px', borderRadius: 3, transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
          title="Навигатор"
        >NAV</button>
        <button
          onClick={() => usePanelStore.getState().minimize('scale-nav')}
          style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer',
            padding: '2px 8px', borderRadius: 3, transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
          title="Минимизирай"
        >—</button>
      </div>

      <ArcAxis
        root={axisTree}
        callbacks={callbacks}
        viewH={viewH}
      />
    </div>
  );
}
