/**
 * ScaleSlider — "Спектрална лента" navigation.
 *
 * A logarithmic scale slider (10³–10²³ m) with floating bubbles.
 * Objects pop in when the current scale matches their physical scale.
 * Replaces MainHUD as left panel — toggle via panel store.
 */
import { useState, useCallback, useMemo, useRef, useEffect, type CSSProperties } from 'react';
import { usePanelStore, type PanelState, type SelectedObject } from '../../stores/usePanelStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { getGalaxyTree, type SpaceNode } from '../../core/spaceTree';

// ── Constants ────────────────────────────────────────────────────────────

const MIN_SCALE = 5;
const MAX_SCALE = 23;
const VISIBLE_RANGE = 1.4; // log units window

// ── Scale data for SpaceNode types ───────────────────────────────────────

// Map node type + depth to approximate log10(meters) scale
function nodeScale(node: SpaceNode, depth: number): number {
  switch (node.type) {
    case 'planet':  return depth >= 2 ? 8.0 + Math.random() * 1.5 : 8.5;
    case 'star':    return 17.5 + Math.random() * 1.5;
    case 'system':  return node.id === 'solar-system' ? 8.5 : 17.0 + Math.random() * 1.0;
    case 'constellation': return 18.5 + Math.random() * 1.0;
    case 'nebula':  return 19.5 + Math.random() * 0.8;
    case 'dso':     return 19.0 + Math.random() * 1.5;
    case 'info':    return 6.0;
    case 'galaxy':  return 21.0;
    default:        return 10.0;
  }
}

// ── Type colors (matching MainHUD + glass.css accents) ───────────────────

interface TypeStyle {
  border: string;
  bg: string;
  glow: string;
  rgb: [number, number, number];
}

const TYPE_STYLES: Record<string, TypeStyle> = {
  planet:        { border: '#3edae0', bg: 'rgba(62,218,224,0.08)',  glow: 'rgba(62,218,224,0.3)',  rgb: [62, 218, 224] },
  system:        { border: '#3edae0', bg: 'rgba(62,218,224,0.06)',  glow: 'rgba(62,218,224,0.25)', rgb: [62, 218, 224] },
  star:          { border: '#e8a840', bg: 'rgba(232,168,64,0.08)',  glow: 'rgba(232,168,64,0.3)',  rgb: [232, 168, 64] },
  constellation: { border: '#e8a840', bg: 'rgba(232,168,64,0.06)', glow: 'rgba(232,168,64,0.2)',  rgb: [232, 168, 64] },
  nebula:        { border: '#e06055', bg: 'rgba(224,96,85,0.08)',   glow: 'rgba(224,96,85,0.3)',   rgb: [224, 96, 85] },
  dso:           { border: '#e06055', bg: 'rgba(224,96,85,0.06)',   glow: 'rgba(224,96,85,0.2)',   rgb: [224, 96, 85] },
  galaxy:        { border: '#aa66ff', bg: 'rgba(170,102,255,0.08)', glow: 'rgba(170,102,255,0.3)', rgb: [170, 102, 255] },
  info:          { border: '#4ade80', bg: 'rgba(74,222,128,0.06)',  glow: 'rgba(74,222,128,0.2)',  rgb: [74, 222, 128] },
};

const DEFAULT_STYLE: TypeStyle = { border: '#888', bg: 'rgba(136,136,136,0.06)', glow: 'rgba(136,136,136,0.2)', rgb: [136, 136, 136] };

// ── SVG Icons ────────────────────────────────────────────────────────────

function ScaleIcon({ type, size = 14 }: { type: string; size?: number }) {
  const s = size;
  const half = s / 2;
  switch (type) {
    case 'planet':
    case 'system':
      return <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}><circle cx={half} cy={half} r={half * 0.7} fill="currentColor" opacity={0.8} /></svg>;
    case 'star':
      return (
        <svg width={s} height={s} viewBox="0 0 16 16">
          <path d="M8 0 L9.5 6 L16 8 L9.5 10 L8 16 L6.5 10 L0 8 L6.5 6 Z" fill="currentColor" opacity={0.85} />
        </svg>
      );
    case 'constellation':
      return (
        <svg width={s} height={s} viewBox="0 0 16 16">
          <circle cx="4" cy="4" r="1.5" fill="currentColor" opacity={0.6} />
          <circle cx="12" cy="3" r="1.5" fill="currentColor" opacity={0.6} />
          <circle cx="8" cy="10" r="1.5" fill="currentColor" opacity={0.6} />
          <circle cx="14" cy="13" r="1.5" fill="currentColor" opacity={0.6} />
          <line x1="4" y1="4" x2="12" y2="3" stroke="currentColor" strokeWidth="0.5" opacity={0.3} />
          <line x1="12" y1="3" x2="8" y2="10" stroke="currentColor" strokeWidth="0.5" opacity={0.3} />
          <line x1="8" y1="10" x2="14" y2="13" stroke="currentColor" strokeWidth="0.5" opacity={0.3} />
        </svg>
      );
    case 'nebula':
    case 'dso':
      return (
        <svg width={s} height={s} viewBox="0 0 16 16">
          <ellipse cx="8" cy="8" rx="6" ry="4" fill="currentColor" opacity={0.15} />
          <ellipse cx="8" cy="8" rx="4" ry="6" fill="currentColor" opacity={0.15} />
          <circle cx="8" cy="8" r="2" fill="currentColor" opacity={0.4} />
        </svg>
      );
    case 'galaxy':
      return (
        <svg width={s} height={s} viewBox="0 0 16 16">
          <ellipse cx="8" cy="8" rx="7" ry="3" fill="none" stroke="currentColor" strokeWidth="1" opacity={0.5} transform="rotate(-30 8 8)" />
          <ellipse cx="8" cy="8" rx="5" ry="2" fill="none" stroke="currentColor" strokeWidth="0.8" opacity={0.3} transform="rotate(-30 8 8)" />
          <circle cx="8" cy="8" r="1.5" fill="currentColor" opacity={0.6} />
        </svg>
      );
    case 'info':
      return (
        <svg width={s} height={s} viewBox="0 0 16 16">
          <rect x="5" y="2" width="6" height="4" rx="1" fill="currentColor" opacity={0.5} />
          <rect x="6" y="7" width="4" height="6" rx="0.5" fill="currentColor" opacity={0.4} />
          <line x1="4" y1="14" x2="12" y2="14" stroke="currentColor" strokeWidth="1" opacity={0.3} />
        </svg>
      );
    default:
      return <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}><circle cx={half} cy={half} r={half * 0.5} fill="currentColor" opacity={0.5} /></svg>;
  }
}

// ── Scale labels ─────────────────────────────────────────────────────────

const SCALE_LABELS: [number, string][] = [
  [5.5, 'Сателити'],
  [6.5, 'Лунна орбита'],
  [7.5, 'Вътрешни планети'],
  [8.5, 'Слънчева система'],
  [9.5, 'Външни планети'],
  [11, 'Пояси'],
  [13, 'Облак на Оорт'],
  [16.5, 'Близки звезди'],
  [18, 'Ярки звезди'],
  [19, 'Съзвездия'],
  [19.5, 'Мъглявини'],
  [20.5, 'Галактичен мащаб'],
  [21.5, 'Млечен път'],
  [22.5, 'Местна група'],
];

function getScaleLabel(s: number): string {
  let best = SCALE_LABELS[0][1];
  for (const [val, label] of SCALE_LABELS) {
    if (s >= val - 0.5) best = label;
  }
  return best;
}

function formatScale(s: number): string {
  const exp = Math.round(s);
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const superscript = String(exp).split('').map((d) => sup[parseInt(d)] ?? d).join('');
  return `10${superscript} м`;
}

// ── Neon color for slider position ───────────────────────────────────────

function scaleToRgb(s: number): [number, number, number] {
  const t = (s - MIN_SCALE) / (MAX_SCALE - MIN_SCALE);
  if (t < 0.2) return [74, 222, 128];       // green (missions/satellites)
  if (t < 0.4) return [62, 218, 224];       // cyan (planets)
  if (t < 0.6) return [232, 168, 64];       // amber (stars)
  if (t < 0.8) return [224, 96, 85];        // red (nebulae)
  return [170, 102, 255];                    // purple (galaxies)
}

// ── Seeded random for deterministic bubble positions ─────────────────────

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ── Flatten SpaceNode tree into bubble data ──────────────────────────────

interface BubbleData {
  node: SpaceNode;
  scale: number;
  size: number;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  depth: number; // parallax depth 0.6..1.0
}

function flattenTree(root: SpaceNode, maxDepth = 3): BubbleData[] {
  const result: BubbleData[] = [];
  let idx = 0;

  function walk(node: SpaceNode, d: number) {
    if (d > maxDepth) return;
    if (node.type === 'galaxy') {
      // Skip root, recurse children
      for (const child of node.children) walk(child, d);
      return;
    }

    const scale = nodeScale(node, d);
    const baseSize = node.type === 'constellation' ? 28 : node.type === 'star' ? 30 : node.type === 'planet' ? 34 : node.type === 'nebula' ? 38 : 32;

    result.push({
      node,
      scale,
      size: baseSize,
      x: 0.08 + seededRandom(idx * 3 + 1) * 0.84,
      y: 0.06 + seededRandom(idx * 7 + 2) * 0.88,
      depth: 0.6 + seededRandom(idx * 13 + 5) * 0.4,
    });
    idx++;

    for (const child of node.children) walk(child, d + 1);
  }

  walk(root, 0);
  return result;
}

// ── Component ────────────────────────────────────────────────────────────

export function ScaleSlider() {
  const panelState: PanelState = usePanelStore((s) => s.panels['scale-nav']);
  const [currentScale, setCurrentScale] = useState(8.5);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const selectedId = useMinimapStore((s) => s.selectedId);
  const trackRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const areaRef = useRef<HTMLDivElement>(null);

  // Flatten tree into bubble data
  const bubbles = useMemo(() => {
    const tree = getGalaxyTree();
    return flattenTree(tree);
  }, []);

  // Visible bubbles at current scale
  const visibleBubbles = useMemo(() => {
    return bubbles.filter((b) => Math.abs(currentScale - b.scale) < VISIBLE_RANGE);
  }, [bubbles, currentScale]);

  // Neon edge color
  const neonRgb = scaleToRgb(currentScale);

  // ── Slider interaction ───────────────────────────────────────────────

  const handleSliderMove = useCallback((clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setCurrentScale(MIN_SCALE + pct * (MAX_SCALE - MIN_SCALE));
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => { if (isDragging.current) handleSliderMove(e.clientX); };
    const onMouseUp = () => { isDragging.current = false; };
    const onTouchMove = (e: TouchEvent) => { if (isDragging.current) handleSliderMove(e.touches[0].clientX); };
    const onTouchEnd = () => { isDragging.current = false; };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [handleSliderMove]);

  // Scroll wheel on bubble area
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setCurrentScale((s) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s + (e.deltaY > 0 ? 0.2 : -0.2))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ── Bubble click → Codex ─────────────────────────────────────────────

  const handleBubbleClick = useCallback((node: SpaceNode) => {
    const style = TYPE_STYLES[node.type] ?? DEFAULT_STYLE;
    const typeMap: Record<string, SelectedObject['type']> = {
      constellation: 'constellation', system: 'star', star: 'star',
      planet: 'planet', nebula: 'dso', dso: 'dso', info: 'dso', galaxy: 'dso',
    };
    usePanelStore.getState().selectObject({
      label: node.nameBg,
      type: typeMap[node.type] ?? 'dso',
      rgb: style.rgb,
    });
    useMinimapStore.getState().highlight(node.id);
  }, []);

  // ── Render ───────────────────────────────────────────────────────────

  if (panelState === 'hidden') return null;

  // Minimized state — just an icon
  if (panelState === 'minimized') {
    return (
      <div
        data-ui-panel="scale-nav-mini"
        style={{ position: 'absolute', top: 12, left: 0, bottom: 12, zIndex: 30, width: 46, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 20, gap: 16, pointerEvents: 'auto', background: 'linear-gradient(to right, rgba(8,12,20,0.6), transparent)' }}
      >
        <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 2, background: `rgb(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]})`, transition: 'background 1.2s ease', boxShadow: `0 0 8px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.25)` }} />
        <button
          onClick={() => usePanelStore.getState().open('scale-nav')}
          style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, borderRadius: '50%', background: `radial-gradient(circle, rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.15), transparent)`, border: 'none', color: `rgb(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]})`, cursor: 'pointer', transition: 'all 0.3s', boxShadow: `0 0 12px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.3)` }}
          title="Спектрална лента"
        >◎</button>
      </div>
    );
  }

  const sliderPct = ((currentScale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 100;

  return (
    <div
      data-ui-panel="scale-nav"
      className="holo-panel-left hud-slide-left"
      style={{ position: 'absolute', top: 12, left: 0, bottom: 12, width: '28vw', minWidth: 340, maxWidth: 480, zIndex: 30, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', color: '#e0e0e0', outline: 'none' } as CSSProperties}
    >
      {/* Neon edge — transitions color with scale */}
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: `rgb(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]})`, zIndex: 2, transition: 'background 1.2s ease', boxShadow: `0 0 12px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, left: 3, bottom: 0, width: 24, background: `linear-gradient(to right, rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.3), transparent)`, zIndex: 1, pointerEvents: 'none', transition: 'background 1.2s ease' }} />

      {/* Header */}
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.50)', fontFamily: "'Outfit', system-ui, sans-serif" }}>СПЕКТРАЛНА ЛЕНТА</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => usePanelStore.getState().open('atlas')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.25)', fontSize: 11, cursor: 'pointer', padding: '2px 6px', transition: 'color 0.15s', fontFamily: "'JetBrains Mono', monospace" }} onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }} title="Навигатор">NAV</button>
          <button onClick={() => usePanelStore.getState().minimize('scale-nav')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)', fontSize: 14, cursor: 'pointer', padding: '2px 4px', transition: 'color 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; }} title="Минимизирай">—</button>
        </div>
      </div>

      {/* Scale display */}
      <div style={{ padding: '4px 20px 10px', textAlign: 'center', flexShrink: 0 }}>
        <div style={{ fontSize: 26, fontWeight: 300, letterSpacing: '0.05em', color: '#fff', textShadow: `0 0 20px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.4)`, transition: 'text-shadow 1.2s ease', fontFamily: "'JetBrains Mono', monospace" }}>
          {formatScale(currentScale)}
        </div>
        <div style={{ fontSize: 10, color: `rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.7)`, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 2, transition: 'color 1.2s ease', fontFamily: "'Outfit', system-ui, sans-serif" }}>
          {getScaleLabel(currentScale)}
        </div>
      </div>

      {/* Bubble area */}
      <div ref={areaRef} style={{ flex: 1, position: 'relative', overflow: 'hidden', minHeight: 0 }}>
        {visibleBubbles.length === 0 && (
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', color: 'rgba(255,255,255,0.1)', fontSize: 11, letterSpacing: '0.06em', pointerEvents: 'none' }}>
            празно пространство
          </div>
        )}
        {visibleBubbles.map((b) => {
          const style = TYPE_STYLES[b.node.type] ?? DEFAULT_STYLE;
          const dist = Math.abs(currentScale - b.scale);
          const fade = 1 - (dist / VISIBLE_RANGE) * 0.6;
          const offset = (currentScale - b.scale) * 20 * b.depth;
          const isHovered = hoveredId === b.node.id;
          const isSelected = selectedId === b.node.id;

          return (
            <div
              key={b.node.id}
              onMouseEnter={() => setHoveredId(b.node.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => handleBubbleClick(b.node)}
              style={{
                position: 'absolute',
                left: `${b.x * 100}%`,
                top: `${b.y * 100}%`,
                width: b.size,
                height: b.size,
                borderRadius: '50%',
                border: `1.5px solid ${style.border}`,
                background: style.bg,
                boxShadow: isSelected
                  ? `0 0 ${b.size}px ${style.border}, inset 0 0 ${b.size / 2}px ${style.glow}`
                  : `0 0 ${b.size / 3}px ${style.glow}`,
                color: style.border,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                opacity: Math.max(0.3, fade),
                transform: `translateX(${offset}px) scale(${isHovered ? 1.2 : 1})`,
                transition: 'transform 0.15s ease-out, box-shadow 0.2s, opacity 0.3s',
                animation: 'scaleBubblePop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
                backdropFilter: 'blur(6px)',
                zIndex: isHovered ? 50 : 1,
                pointerEvents: 'auto',
              } as CSSProperties}
            >
              <ScaleIcon type={b.node.type} size={Math.max(10, b.size / 3)} />
              <span style={{ fontSize: 7, fontWeight: 600, letterSpacing: '0.04em', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: b.size - 4, textShadow: `0 0 6px ${style.border}` }}>
                {b.node.nameBg}
              </span>

              {/* Tooltip */}
              {isHovered && (
                <div style={{
                  position: 'absolute',
                  bottom: `calc(100% + 8px)`,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(6, 10, 18, 0.95)',
                  border: `1px solid ${style.border}40`,
                  borderRadius: 4,
                  padding: '6px 10px',
                  fontSize: 10,
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                  zIndex: 200,
                  color: style.border,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>
                  <div style={{ fontWeight: 700 }}>{b.node.nameBg}</div>
                  {Object.keys(b.node.stats).length > 0 && (
                    <div style={{ opacity: 0.7, marginTop: 2 }}>
                      {Object.entries(b.node.stats).map(([k, v]) => `${v} ${k}`).join(' · ')}
                    </div>
                  )}
                  {b.node.description && (
                    <div style={{ opacity: 0.5, marginTop: 2, maxWidth: 200, whiteSpace: 'normal', fontSize: 9 }}>
                      {b.node.description.slice(0, 80)}{b.node.description.length > 80 ? '...' : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Slider */}
      <div style={{ padding: '12px 20px 20px', flexShrink: 0 }}>
        <div
          ref={trackRef}
          onMouseDown={(e) => { isDragging.current = true; handleSliderMove(e.clientX); }}
          onTouchStart={(e) => { isDragging.current = true; handleSliderMove(e.touches[0].clientX); }}
          style={{ position: 'relative', height: 32, cursor: 'pointer', userSelect: 'none' }}
        >
          {/* Glow rail */}
          <div style={{ position: 'absolute', top: 12, left: 0, right: 0, height: 8, borderRadius: 4, background: 'linear-gradient(to right, rgba(74,222,128,0.15), rgba(62,218,224,0.15), rgba(232,168,64,0.15), rgba(224,96,85,0.15), rgba(170,102,255,0.15))', filter: 'blur(6px)' }} />
          {/* Track rail */}
          <div style={{ position: 'absolute', top: 14, left: 0, right: 0, height: 4, borderRadius: 2, background: 'linear-gradient(to right, #4ade80, #3edae0, #e8a840, #e06055, #aa66ff)', opacity: 0.4 }} />
          {/* Thumb */}
          <div style={{ position: 'absolute', top: 8, left: `${sliderPct}%`, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: `0 0 12px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.6), 0 0 24px rgba(${neonRgb[0]},${neonRgb[1]},${neonRgb[2]},0.3)`, transform: 'translateX(-50%)', transition: 'box-shadow 1.2s ease', pointerEvents: 'none' }} />
        </div>
        {/* Unit labels */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 9, color: 'rgba(255,255,255,0.2)', letterSpacing: '0.06em', fontFamily: "'JetBrains Mono', monospace" }}>
          <span>км</span>
          <span>AU</span>
          <span>св.г.</span>
          <span>кпс</span>
          <span>Мпс</span>
        </div>
      </div>

      {/* Bubble pop animation */}
      <style>{`
        @keyframes scaleBubblePop {
          0% { transform: scale(0); opacity: 0; }
          60% { transform: scale(1.15); opacity: 1; }
          80% { transform: scale(0.95); }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
