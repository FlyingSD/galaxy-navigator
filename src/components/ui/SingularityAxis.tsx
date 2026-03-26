/**
 * SingularityAxis — Fisheye scroll навигатор.
 *
 * Вертикална ос с леща (lens) която плава по нея.
 * Обектите fade in/out при близост до лещата.
 * Fisheye displacement разтваря етикетите около фокуса.
 * Чете от SpaceNode tree, синхронизира с Globe + Codex.
 *
 * Почваме от ДОМА (solar-system). Scroll нагоре = по-далеч.
 */
import { useRef, useMemo, useCallback, useEffect, type CSSProperties } from 'react';
import { usePanelStore, type PanelState, type SelectedObject } from '../../stores/usePanelStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { getGalaxyTree, resolveNode, type SpaceNode } from '../../core/spaceTree';
import { useAxisPhysics, type AxisItem, type PhysicsState } from '../../hooks/useAxisPhysics';

// ── Constants ────────────────────────────────────────────────────────────

const AXIS_TOP = 30;
const AXIS_BOTTOM = 30;

// ── Category colors (from prototype) ─────────────────────────────────────

const CAT_COLORS: Record<string, string> = {
  star:          '#fef3c7',
  constellation: '#e8a840',
  system:        '#3edae0',
  planet:        '#a78bfa', // default planet — overridden by subtype
  nebula:        '#e06055',
  dso:           '#e06055',
  galaxy:        '#aa66ff',
  info:          '#3edae0',
  // Planet subtypes
  rocky:         '#a78bfa',
  gas:           '#fb923c',
  ice:           '#38bdf8',
  dwarf:         '#94a3b8',
  belt:          '#64748b',
  moon:          '#d1d5db',
};

const CAT_LABELS: Record<string, string> = {
  star: 'ЗВЕЗДА', constellation: 'СЪЗВЕЗДИЕ', system: 'СИСТЕМА',
  rocky: 'СКАЛИСТА', gas: 'ГАЗОВ', ice: 'ЛЕДЕН', dwarf: 'ДЖУДЖЕ',
  belt: 'ПОЯС', moon: 'СПЪТНИК', nebula: 'МЪГЛЯВИНА', dso: 'ОБЕКТ',
  galaxy: 'ГАЛАКТИКА', info: 'ИНФО', planet: 'ПЛАНЕТА',
};

// ── Type → SelectedObject mapping ────────────────────────────────────────

const TYPE_MAP: Record<string, SelectedObject['type']> = {
  constellation: 'constellation', system: 'star', star: 'star',
  planet: 'planet', nebula: 'dso', dso: 'dso', info: 'dso', galaxy: 'dso',
};

const RGB_MAP: Record<string, [number, number, number]> = {
  constellation: [232, 168, 64], system: [62, 218, 224], star: [232, 168, 64],
  planet: [74, 222, 128], nebula: [224, 96, 85], dso: [224, 96, 85],
  info: [62, 218, 224], galaxy: [170, 102, 255],
};

// ── Helpers ──────────────────────────────────────────────────────────────

function nodeTypeToCat(node: SpaceNode): string {
  if (node.type === 'planet') {
    const diam = parseFloat(node.stats['диаметър']?.replace(/\D/g, '') || '0');
    if (diam > 40000) return 'gas';
    if (diam > 30000) return 'ice';
    return 'rocky';
  }
  return node.type;
}

// Position on axis: 0 = top (far), 1 = bottom (close)
function buildItems(children: SpaceNode[], parentType: string): AxisItem[] {
  if (children.length === 0) return [];

  // For systems: try AU-based positioning
  if (parentType === 'system') {
    // Try to get AU from planet data
    const withAU = children.map((ch, i) => {
      // Parse from orbital info if planet
      const auStr = ch.stats['разстояние']?.match(/([\d.,]+)\s*млн/);
      let au: number | null = null;
      if (auStr) au = parseFloat(auStr[1].replace(',', '.')) / 149.6; // million km → AU
      return { node: ch, au, index: i };
    });

    // If most have AU data, use log scale
    const hasAU = withAU.filter((w) => w.au != null);
    if (hasAU.length > children.length / 2) {
      const maxAU = Math.max(...hasAU.map((w) => w.au!), 1);
      return withAU.map((w) => ({
        id: w.node.id,
        y: w.au != null
          ? Math.log(1 + w.au * 8) / Math.log(1 + maxAU * 8)
          : (w.index + 0.5) / children.length,
      }));
    }
  }

  // Default: ordinal (equal spacing)
  return children.map((_, i) => ({
    id: children[i].id,
    y: (i + 0.5) / children.length,
  }));
}

// ── Component ────────────────────────────────────────────────────────────

export function SingularityAxis() {
  const panelState: PanelState = usePanelStore((s) => s.panels['scale-nav']);
  const drillPath = useMinimapStore((s) => s.drillPath);
  const selectedId = useMinimapStore((s) => s.selectedId);

  // Refs for DOM manipulation
  const axisRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const fishRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Resolve current node from tree
  const tree = useMemo(() => getGalaxyTree(), []);
  const currentNode = useMemo(() => resolveNode(tree, drillPath), [tree, drillPath]);
  const children = currentNode.children;

  // Build axis items
  const axisItems = useMemo(
    () => buildItems(children, currentNode.type),
    [children, currentNode.type],
  );

  // Breadcrumb
  const breadcrumb = useMemo(() => {
    return drillPath.map((id, i) => {
      const node = resolveNode(tree, drillPath.slice(0, i + 1));
      return { id, name: node.nameBg };
    });
  }, [tree, drillPath]);

  // ── Physics update callback (runs in rAF, no re-renders) ─────────────

  const onPhysicsUpdate = useCallback((state: PhysicsState) => {
    const axisEl = axisRef.current;
    if (!axisEl) return;

    const h = axisEl.offsetHeight - AXIS_TOP - AXIS_BOTTOM;
    if (h <= 0) return;
    const lensPx = AXIS_TOP + state.lensPos * h;
    const fishR = h * 0.12;

    // Lens position
    if (lensRef.current) {
      lensRef.current.style.top = `${lensPx}px`;
    }

    // Scan line
    if (scanRef.current) {
      scanRef.current.style.top = `${lensPx}px`;
    }

    // Fisheye zone
    if (fishRef.current) {
      fishRef.current.style.top = `${lensPx - fishR}px`;
      fishRef.current.style.height = `${fishR * 2}px`;
    }

    // ── Gear wheel: fixed slots around lens, items rotate through them ──
    // Find which item index is closest to lens position
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < axisItems.length; i++) {
      const d = Math.abs(axisItems[i].y - state.lensPos);
      if (d < closestDist) { closestDist = d; closestIdx = i; }
    }

    // Fractional offset: how far lens is between closestIdx and next
    const closestY = axisItems[closestIdx]?.y ?? 0;
    const nextIdx = closestIdx + 1 < axisItems.length ? closestIdx + 1 : closestIdx;
    const gap = (axisItems[nextIdx]?.y ?? 1) - closestY;
    const frac = gap > 0.001 ? (state.lensPos - closestY) / gap : 0;

    // Slot positions: fixed pixel offsets from lens (progressive spacing)
    const SLOTS = [-180, -110, -60, -25, 0, 25, 60, 110, 180]; // 9 slots
    const SLOT_CENTER = 4; // index of center slot

    // Size/opacity per slot (center = biggest, edges = smallest)
    const SLOT_SCALE =   [0.55, 0.65, 0.78, 0.90, 1.05, 0.90, 0.78, 0.65, 0.55];
    const SLOT_OPACITY = [0.08, 0.15, 0.30, 0.60, 1.00, 0.60, 0.30, 0.15, 0.08];

    for (let i = 0; i < axisItems.length; i++) {
      const el = labelRefs.current[i];
      if (!el) continue;

      // Which slot does this item occupy?
      const slotOffset = i - closestIdx;
      const slotIdx = SLOT_CENTER + slotOffset;

      // Outside visible range → hide
      if (slotIdx < 0 || slotIdx >= SLOTS.length) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'flex';

      // Interpolate slot position with fractional scroll offset
      const baseY = lensPx + SLOTS[slotIdx];
      const scrollShift = -frac * (SLOTS[1] - SLOTS[0]); // smooth sub-item scroll
      const displayY = baseY + scrollShift * (slotIdx < SLOT_CENTER ? 0.8 : slotIdx > SLOT_CENTER ? 0.8 : 0);
      el.style.top = `${displayY}px`;

      // Progressive scale and opacity from slot
      const sc = SLOT_SCALE[slotIdx];
      const op = SLOT_OPACITY[slotIdx];
      el.style.opacity = String(op);
      el.style.transform = `translateY(-50%) scale(${sc})`;

      // Details: only center 3 show AU/badge
      const distFromCenter = Math.abs(slotIdx - SLOT_CENTER);
      const auEl = el.querySelector<HTMLElement>('.ax-au');
      if (auEl) auEl.style.opacity = distFromCenter <= 1 ? String(Math.max(0, 1 - distFromCenter * 0.5)) : '0';
      const badgeEl = el.querySelector<HTMLElement>('.ax-badge');
      if (badgeEl) badgeEl.style.opacity = distFromCenter === 0 ? '0.5' : '0';

      // Selected state
      const isSelected = children[i]?.id === selectedId;
      el.classList.toggle('ax-on', isSelected);
    }

    // Highlight nearest item on globe
    let nearestId: string | null = null;
    let nearestDist = Infinity;
    for (let i = 0; i < axisItems.length; i++) {
      const d = Math.abs(axisItems[i].y - state.lensPos);
      if (d < nearestDist && d < 0.03) {
        nearestDist = d;
        nearestId = axisItems[i].id;
      }
    }
    // Only write to store if changed (check current state to avoid loops)
    const currentHighlight = useMinimapStore.getState().highlightedId;
    if (nearestId !== currentHighlight) {
      useMinimapStore.getState().highlight(nearestId);
    }
  }, [axisItems, children, selectedId]);

  // Physics hook
  const physics = useAxisPhysics(axisItems, onPhysicsUpdate);

  // Global drag listeners (mousemove/mouseup on window)
  useEffect(() => {
    const onMove = (e: MouseEvent) => physics.handleDragMove(e.clientY);
    const onUp = () => physics.handleDragEnd();
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [physics]);

  // Reset label refs when children change
  useEffect(() => {
    labelRefs.current = Array.from<HTMLDivElement | null>({ length: children.length }).fill(null);
  }, [children]);

  // ── Handlers ──────────────────────────────────────────────────────────

  const handleLabelClick = useCallback((node: SpaceNode) => {
    useMinimapStore.getState().select(node.id);
    usePanelStore.getState().selectObject({
      label: node.nameBg,
      type: TYPE_MAP[node.type] ?? 'dso',
      rgb: RGB_MAP[node.type] ?? [62, 218, 224],
    });
  }, []);

  const handleLabelDrill = useCallback((node: SpaceNode) => {
    if (node.children.length > 0) {
      useMinimapStore.getState().drillIn(node.id);
    }
  }, []);

  // Keyboard
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (panelState !== 'open') return;
      if (e.key === 'ArrowDown') { e.preventDefault(); physics.snapToNext(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); physics.snapToNext(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        // Select nearest
        let nearestIdx = 0;
        let nearestDist = Infinity;
        axisItems.forEach((it, i) => {
          const d = Math.abs(it.y - physics.getLensPos());
          if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
        });
        if (children[nearestIdx]) handleLabelClick(children[nearestIdx]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [panelState, physics, axisItems, children, handleLabelClick]);

  // Native wheel listener (non-passive, allows preventDefault)
  useEffect(() => {
    const el = axisRef.current;
    if (!el || panelState !== 'open') return;
    const handler = (e: WheelEvent) => physics.handleWheel(e);
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [physics, panelState]);

  // ── Render ────────────────────────────────────────────────────────────

  if (panelState === 'hidden') return null;

  if (panelState === 'minimized') {
    return (
      <div
        data-ui-panel="scale-nav-mini"
        style={{ position: 'absolute', top: 12, left: 0, bottom: 12, zIndex: 30, width: 46, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 20, gap: 16, pointerEvents: 'auto', background: 'linear-gradient(to right, rgba(8,12,20,0.6), transparent)' }}
      >
        <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 2, background: 'var(--accent-teal)', boxShadow: '0 0 8px rgba(62,218,224,0.25)' }} />
        <button
          onClick={() => usePanelStore.getState().open('scale-nav')}
          style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, borderRadius: '50%', background: 'rgba(62,218,224,0.1)', border: 'none', color: 'var(--accent-teal)', cursor: 'pointer', boxShadow: '0 0 12px rgba(62,218,224,0.2)' }}
          title="Сингулярна ос"
        >◎</button>
      </div>
    );
  }

  return (
    <div
      ref={axisRef}
      data-ui-panel="scale-nav"
      style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 320, zIndex: 30, cursor: 'ns-resize', overflow: 'hidden', pointerEvents: 'auto', background: 'linear-gradient(to right, rgba(8,12,20,0.92), rgba(8,12,20,0.70) 60%, rgba(8,12,20,0.05))' } as CSSProperties}
      onMouseDown={(e) => physics.handleDragStart(e.clientY)}
    >
      {/* Axis line */}
      <div style={{ position: 'absolute', left: 28, top: AXIS_TOP, bottom: AXIS_BOTTOM, width: 2, borderRadius: 1, background: 'linear-gradient(to bottom, var(--accent-teal), #6366f1, #8b5cf6, #d946ef, var(--accent-amber), var(--accent-redshift))', opacity: 0.3 }} />

      {/* Scale labels */}
      <div style={{ position: 'absolute', left: 4, top: 50, writingMode: 'vertical-lr', transform: 'rotate(180deg)', font: "700 9px 'JetBrains Mono', monospace", textTransform: 'uppercase', letterSpacing: 3, opacity: 0.15, pointerEvents: 'none', color: 'var(--accent-teal, #3edae0)' }}>Далечно</div>
      <div style={{ position: 'absolute', left: 4, bottom: 50, writingMode: 'vertical-lr', transform: 'rotate(180deg)', font: "700 9px 'JetBrains Mono', monospace", textTransform: 'uppercase', letterSpacing: 3, opacity: 0.15, pointerEvents: 'none', color: 'var(--accent-amber, #e8a840)' }}>Близко</div>

      {/* Ticks */}
      {/* Ticks rendered by rAF — static placeholders */}

      {/* Fisheye zone */}
      <div ref={fishRef} style={{ position: 'absolute', left: 0, width: 320, pointerEvents: 'none', zIndex: 4, background: 'linear-gradient(to bottom, transparent, rgba(255,255,255,0.012) 40%, rgba(255,255,255,0.012) 60%, transparent)' }} />

      {/* Lens */}
      <div ref={lensRef} style={{ position: 'absolute', left: 29, width: 28, height: 28, borderRadius: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none', zIndex: 30, background: 'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.2) 35%, transparent 65%)', boxShadow: '0 0 24px rgba(255,255,255,0.35), 0 0 60px rgba(255,255,255,0.08)' }} />

      {/* Scan line */}
      <div ref={scanRef} style={{ position: 'absolute', left: 42, right: 0, height: 1, pointerEvents: 'none', zIndex: 25, background: 'linear-gradient(to right, rgba(255,255,255,0.08), transparent 60%)' }} />

      {/* Labels */}
      {children.map((node, i) => {
        const cat = nodeTypeToCat(node);
        const color = CAT_COLORS[cat] ?? '#888';
        const label = CAT_LABELS[cat] ?? '';
        const stagger = i % 2 === 0 ? 42 : 56;
        const connW = i % 2 === 0 ? 12 : 6;

        return (
          <div
            key={node.id}
            ref={(el) => { labelRefs.current[i] = el; }}
            className={selectedId === node.id ? 'ax-on' : ''}
            onClick={(e) => { e.stopPropagation(); handleLabelClick(node); }}
            onDoubleClick={(e) => { e.stopPropagation(); handleLabelDrill(node); }}
            style={{
              position: 'absolute',
              left: stagger,
              display: 'flex',
              alignItems: 'center',
              gap: 0,
              pointerEvents: 'auto',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transform: 'translateY(-50%)',
              opacity: 0.03,
              zIndex: 10,
            } as CSSProperties}
          >
            {/* Connector */}
            <div style={{ height: 1, width: connW, background: color, opacity: 0.15, flexShrink: 0 }} />
            {/* Pip */}
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}`, flexShrink: 0, margin: '0 8px' }} />
            {/* Name */}
            <span style={{ font: "600 13px 'JetBrains Mono', monospace", letterSpacing: '0.5px', color, transition: 'color 0.15s' }}>{node.nameBg}</span>
            {/* AU distance */}
            <span className="ax-au" style={{ font: "300 10px 'JetBrains Mono', monospace", color: 'rgba(255,255,255,0.3)', marginLeft: 8, opacity: 0 }}>
              {node.stats['диаметър'] ?? node.stats['разстояние'] ?? ''}
            </span>
            {/* Category badge */}
            <span className="ax-badge" style={{ font: "700 8px 'JetBrains Mono', monospace", textTransform: 'uppercase', letterSpacing: '1.5px', marginLeft: 10, padding: '2px 6px', borderRadius: 3, border: `1px solid ${color}40`, color, opacity: 0 }}>
              {label}
            </span>
            {/* Children indicator */}
            {node.children.length > 0 && (
              <span style={{ font: "300 9px 'JetBrains Mono', monospace", color: 'rgba(255,255,255,0.25)', marginLeft: 6 }}>
                → {node.children.length}
              </span>
            )}
          </div>
        );
      })}

      {/* Breadcrumb */}
      <div style={{ position: 'absolute', top: 10, left: 44, right: 80, display: 'flex', alignItems: 'center', gap: 2, zIndex: 35 }}>
        {breadcrumb.map((crumb, i) => (
          <span key={crumb.id} style={{ display: 'inline-flex', alignItems: 'center' }}>
            {i > 0 && <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: 10, margin: '0 3px' }}>›</span>}
            <button
              onClick={() => {
                const targetPath = drillPath.slice(0, i + 1);
                useMinimapStore.setState({ drillPath: targetPath, selectedId: null, highlightedId: null });
              }}
              style={{ background: 'none', border: 'none', padding: '3px 6px', cursor: 'pointer', font: "600 11px 'JetBrains Mono', monospace", textTransform: 'uppercase', letterSpacing: '1px', color: i === breadcrumb.length - 1 ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)', borderRadius: 3, transition: 'all 0.12s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#fff'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = i === breadcrumb.length - 1 ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)'; }}
            >{crumb.name}</button>
          </span>
        ))}
      </div>

      {/* Header: minimize + switch to MainHUD */}
      <div style={{ position: 'absolute', top: 8, right: 12, display: 'flex', gap: 6, zIndex: 35 }}>
        <button onClick={() => usePanelStore.getState().open('atlas')} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 10, cursor: 'pointer', padding: '4px 8px', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '1px', borderRadius: 3, transition: 'all 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }} title="Навигатор">NAV</button>
        <button onClick={() => usePanelStore.getState().minimize('scale-nav')} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer', padding: '2px 8px', borderRadius: 3, transition: 'all 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }} title="Минимизирай">—</button>
      </div>
    </div>
  );
}
