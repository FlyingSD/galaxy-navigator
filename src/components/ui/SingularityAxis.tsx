/**
 * SingularityAxis — Arc-ring navigation, always visible.
 *
 * Wraps the pure ArcAxis UI with SpaceNode→AxisNode mapping
 * and bidirectional store sync. No panel state — always rendered.
 */
import { useRef, useMemo, useEffect, useState } from 'react';
import { usePanelStore, type SelectedObject } from '../../stores/usePanelStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { getGalaxyTree, injectTopLevelChild, getTreeVersion, type SpaceNode } from '../../core/spaceTree';
import { loadAllSystems } from '../../data/exoplanetLoader';
import { buildExoplanetNode } from '../../data/exoplanetCategories';
import { ArcAxis, type AxisNode, type AxisCallbacks } from './singularity-axis';

// ── SpaceNode → AxisNode mapping ──────────────────────────────────────────

const NODE_ICONS: Record<string, string> = {
  galaxy: '✧', system: '☉', constellation: '✦', star: '★',
  planet: '●', nebula: '◉', dso: '◎', info: 'ℹ',
};

function toAxisNode(node: SpaceNode): AxisNode {
  const kids = node.children.length > 0
    ? node.children
        .map(toAxisNode)
        // Systems with planets first, then by children count
        .sort((a, b) => (b.children?.length ?? 0) - (a.children?.length ?? 0))
    : undefined;
  return {
    id: node.id,
    label: node.nameBg,
    icon: NODE_ICONS[node.type] ?? '·',
    type: node.type,
    desc: node.description,
    children: kids,
  };
}

// ── Type → SelectedObject mapping (for Codex) ─────────────────────────────

const TYPE_MAP: Record<string, SelectedObject['type']> = {
  constellation: 'constellation', system: 'star', star: 'star',
  planet: 'planet', nebula: 'dso', dso: 'dso', info: 'mission', galaxy: 'dso',
};

const RGB_MAP: Record<string, [number, number, number]> = {
  constellation: [232, 168, 64], system: [62, 218, 224], star: [232, 168, 64],
  planet: [74, 222, 128], nebula: [224, 96, 85], dso: [224, 96, 85],
  info: [62, 218, 224], galaxy: [170, 102, 255],
};

// ── Build structured tree (2 categories at root) ───────────────────────────

function buildAxisTree(): AxisNode {
  const tree = getGalaxyTree();
  const solar = tree.children.find((c) => c.id === 'solar-system');
  const constellations = tree.children.filter((c) => c.type === 'constellation');
  const cosmos = tree.children.find((c) => c.id === 'cosmos');

  const rootChildren: AxisNode[] = [];

  if (solar) {
    rootChildren.push(toAxisNode(solar));
  }

  if (constellations.length > 0) {
    rootChildren.push({
      id: 'star-sky',
      label: 'ЗВЕЗДНО НЕБЕ',
      icon: '✦',
      type: 'constellation',
      desc: '88 съзвездия на нощното небе',
      children: constellations
        .map(toAxisNode)
        .sort((a, b) => (b.children?.length ?? 0) - (a.children?.length ?? 0)),
    });
  }

  if (cosmos) {
    rootChildren.push(toAxisNode(cosmos));
  }

  // Dynamically injected nodes (e.g., exoplanets loaded async)
  const exo = tree.children.find((c) => c.id === 'exoplanets');
  if (exo) {
    rootChildren.push(toAxisNode(exo));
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
  // Hide when MainHUD dropdown is open (they overlap top-left)
  const atlasOpen = usePanelStore((s) => s.panels.atlas === 'open');

  const containerRef = useRef<HTMLDivElement>(null);
  const [viewH, setViewH] = useState(600);

  const [treeVer, setTreeVer] = useState(0);
  const axisTree = useMemo(() => buildAxisTree(), [treeVer]);

  // Async: load exoplanet systems → inject into tree → trigger rebuild
  useEffect(() => {
    void loadAllSystems().then((systems) => {
      const exoNode = buildExoplanetNode(systems);
      injectTopLevelChild(exoNode);
      setTreeVer(getTreeVersion());
    });
  }, []);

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
      useMinimapStore.getState().highlight(item.id);
    },

    onItemClick: (item) => {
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
      if (item.id === 'solar-system') {
        useMinimapStore.setState({
          drillPath: ['galaxy', 'solar-system'],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.id === 'star-sky') {
        useMinimapStore.setState({
          drillPath: ['galaxy'],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.type === 'constellation') {
        useMinimapStore.setState({
          drillPath: ['galaxy', item.id],
          selectedId: null,
          highlightedId: null,
        });
      } else if (item.type === 'planet') {
        const dp = useMinimapStore.getState().drillPath;
        useMinimapStore.setState({
          drillPath: [...dp, item.id],
          selectedId: null,
          highlightedId: null,
        });
      }
    },

    onBackStep: (depth) => {
      if (depth === 0) {
        useMinimapStore.setState({
          drillPath: ['galaxy', 'solar-system'],
          selectedId: null,
          highlightedId: null,
        });
      } else {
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

  // ── Render — always visible (fade when dropdown open) ────────────────────

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 20,
        overflow: 'hidden',
        pointerEvents: 'none',
        fontFamily: "'JetBrains Mono', 'Outfit', system-ui, sans-serif",
        color: '#e0e6f0',
        opacity: atlasOpen ? 0.15 : 1,
        transition: 'opacity 0.3s ease',
      }}
    >
      <ArcAxis
        root={axisTree}
        callbacks={callbacks}
        viewH={viewH}
      />
    </div>
  );
}
