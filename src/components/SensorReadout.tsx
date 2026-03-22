import { useRef, useEffect, useCallback, useState } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore, type SelectedObject } from '../stores/usePanelStore';
import { SUN_DATA, type PlanetData } from '../data/planets';
import { sensorScreenPos } from '../core/sensorState';

// ─── Category neon colors (matching glass.css tokens) ─────────────────────
const CATEGORY_COLORS: Record<string, { r: number; g: number; b: number }> = {
  planet: { r: 62, g: 218, b: 224 },   // teal
  sun:    { r: 232, g: 168, b: 64 },    // amber
  star:   { r: 232, g: 168, b: 64 },    // amber
  moon:   { r: 180, g: 140, b: 255 },   // purple
};
const DEFAULT_CAT_COLOR = { r: 62, g: 218, b: 224 };

function getCatColor(type: string) {
  return CATEGORY_COLORS[type] ?? DEFAULT_CAT_COLOR;
}

// ─── Card constants ─────────────────────────────────────────────────────
const CARD_W = 300;
const CARD_H_EST = 240;
const MARGIN = 16;
const TETHER_GAP = 24;
const NOTCH_CLIP = 'polygon(8px 0, 100% 0, 100% 100%, 0 100%, 0 8px)';

// ─── Planet stats ───────────────────────────────────────────────────────
const PLANET_ORDINAL: Record<string, string> = {
  mercury: '1-ва планета', venus: '2-ра планета', earth: '3-та планета',
  mars: '4-та планета', jupiter: '5-та планета', saturn: '6-та планета',
  uranus: '7-ма планета', neptune: '8-ма планета',
};

function buildPlanetStats(p: PlanetData) {
  const info = p.info;
  return {
    subtitle: `${info.type} · ${PLANET_ORDINAL[p.name] ?? ''}`,
    stats: [
      { label: 'ДИАМЕТЪР', value: info.diameter },
      { label: 'СПЪТНИЦИ', value: String(info.moons) },
      { label: 'ТЕМПЕРАТУРА', value: info.temperature },
    ],
    quote: info.facts[0] ?? null,
  };
}

function buildSunStats() {
  const s = SUN_DATA.info;
  return {
    subtitle: s.type,
    stats: [
      { label: 'ДИАМЕТЪР', value: s.diameter },
      { label: 'ТЕМПЕРАТУРА', value: s.temperature },
      { label: 'МАСА', value: s.mass },
    ],
    quote: s.facts[0] ?? null,
  };
}

// ─── Tether SVG ─────────────────────────────────────────────────────────
function TetherLine({
  x1, y1, x2, y2, color, visible,
}: { x1: number; y1: number; x2: number; y2: number; color: string; visible: boolean }) {
  if (!visible || (x1 === 0 && y1 === 0)) return null;
  return (
    <svg
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 59 }}
    >
      <line
        x1={x1} y1={y1} x2={x2} y2={y2}
        stroke={color}
        strokeWidth={1}
        strokeDasharray="6 4"
        strokeOpacity={0.5}
        className="sensor-tether"
      />
      <circle cx={x1} cy={y1} r={3} fill={color} fillOpacity={0.7} />
    </svg>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// SensorReadout — screen-space data card overlay (rendered outside Canvas)
// Position comes from sensorScreenPos, written by SensorProjector inside Canvas.
// ═══════════════════════════════════════════════════════════════════════════
export function SensorReadout() {
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const [screenPos, setScreenPos] = useState({ x: 0, y: 0 });
  const [exiting, setExiting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const isSun = selectedPlanet?.name === 'sun';
  const objectType = isSun ? 'sun' : 'planet';
  const objectName = selectedPlanet?.nameBg ?? '';
  const content = selectedPlanet
    ? isSun ? buildSunStats() : buildPlanetStats(selectedPlanet)
    : null;
  const subtitle = selectedPlanet
    ? isSun ? SUN_DATA.info.type : `${selectedPlanet.info.type} · ${PLANET_ORDINAL[selectedPlanet.name] ?? ''}`
    : '';

  const catColor = getCatColor(objectType);
  const neonRgb = `${catColor.r}, ${catColor.g}, ${catColor.b}`;
  const neonColor = `rgb(${neonRgb})`;

  const dismiss = useCallback(() => {
    setExiting(true);
    setTimeout(() => {
      useAppStore.getState().selectPlanet(null);
      setExiting(false);
    }, 200);
  }, []);

  // Sync projected position at ~30fps
  useEffect(() => {
    if (!selectedPlanet) return;
    const interval = setInterval(() => {
      if (!sensorScreenPos.valid) return;
      const { x, y } = sensorScreenPos;
      setScreenPos((prev) => {
        if (Math.abs(prev.x - x) < 1 && Math.abs(prev.y - y) < 1) return prev;
        return { x, y };
      });
    }, 33);
    return () => clearInterval(interval);
  }, [selectedPlanet]);

  // Reset exit state on new selection
  useEffect(() => {
    if (selectedPlanet) setExiting(false);
  }, [selectedPlanet]);

  // Auto-dismiss on user scroll (not programmatic camera movement)
  useEffect(() => {
    if (!selectedPlanet) return;
    // Grace period: ignore scroll for 500ms after planet selection (camera may be moving programmatically)
    let armed = false;
    const timer = setTimeout(() => { armed = true; }, 500);
    const handleWheel = () => { if (armed) dismiss(); };
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => { clearTimeout(timer); window.removeEventListener('wheel', handleWheel); };
  }, [selectedPlanet, dismiss]);

  // Auto-dismiss on empty click (skip clicks on UI panels)
  useEffect(() => {
    if (!selectedPlanet) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      // Don't dismiss if clicking inside the sensor card itself
      if (cardRef.current?.contains(target)) return;
      // Don't dismiss if clicking any UI panel (PlanetContextBar, MainHUD, etc.)
      if (target.closest?.('[data-ui-panel]') || target.closest?.('.glass') || target.closest?.('.panel-container')) return;
      requestAnimationFrame(() => {
        const current = useAppStore.getState().selectedPlanet;
        if (current === selectedPlanet) dismiss();
      });
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [selectedPlanet, dismiss]);

  const handleCodex = useCallback(() => {
    if (!selectedPlanet) return;
    const obj: SelectedObject = {
      label: selectedPlanet.nameBg,
      type: isSun ? 'sun' : 'planet',
      rgb: [catColor.r, catColor.g, catColor.b],
    };
    usePanelStore.getState().selectObject(obj);
    useAppStore.getState().selectPlanet(null);
  }, [selectedPlanet, isSun, catColor]);

  if (!selectedPlanet || !content) return null;

  // Card positioning
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;
  const objectInLeftZone = screenPos.x < vw * 0.6;

  let cardX = objectInLeftZone
    ? screenPos.x + TETHER_GAP
    : screenPos.x - TETHER_GAP - CARD_W;
  let cardY = screenPos.y - CARD_H_EST / 2;

  // Clamp to viewport
  cardX = Math.max(MARGIN, Math.min(cardX, vw - CARD_W - MARGIN));
  cardY = Math.max(MARGIN, Math.min(cardY, vh - CARD_H_EST - MARGIN));

  const tetherCardX = objectInLeftZone ? cardX : cardX + CARD_W;
  const tetherCardY = cardY + CARD_H_EST / 2;
  const animClass = exiting ? 'sensor-exit' : 'sensor-enter';

  return (
    <>
      <TetherLine
        x1={screenPos.x} y1={screenPos.y}
        x2={tetherCardX} y2={tetherCardY}
        color={neonColor} visible={!exiting}
      />

      <div
        ref={cardRef}
        className={`glass glass-glow ${animClass}`}
        style={{
          position: 'fixed',
          left: cardX,
          top: cardY,
          width: CARD_W,
          zIndex: 60,
          clipPath: NOTCH_CLIP,
          borderColor: `rgba(${neonRgb}, 0.15)`,
          pointerEvents: 'auto',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '10px 14px 8px',
          borderBottom: `1px solid rgba(${neonRgb}, 0.12)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <span className="hud-title" style={{ color: neonColor, fontSize: 13, letterSpacing: '0.1em' }}>
            {objectName}
          </span>
          <button
            onClick={dismiss}
            style={{
              background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.35)', fontSize: 16,
              cursor: 'pointer', padding: '0 2px', lineHeight: 1,
              transition: 'color 0.15s',
            }}
            onMouseEnter={(e) => { (e.target as HTMLElement).style.color = 'rgba(255,255,255,0.8)'; }}
            onMouseLeave={(e) => { (e.target as HTMLElement).style.color = 'rgba(255,255,255,0.35)'; }}
          >
            ✕
          </button>
        </div>

        {/* Subtitle */}
        <div style={{ padding: '6px 14px 0' }}>
          <span className="hud-subtitle" style={{ fontSize: 10 }}>{subtitle}</span>
        </div>

        {/* Stats */}
        <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {content.stats.map((s) => (
            <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span className="hud-label">{s.label}</span>
              <span className="hud-value" style={{ fontSize: 12 }}>{s.value}</span>
            </div>
          ))}
        </div>

        {/* Quote */}
        {content.quote && (
          <div style={{ padding: '0 14px 8px' }}>
            <p className="hud-body" style={{ fontSize: 11, fontStyle: 'italic', opacity: 0.7, margin: 0 }}>
              &ldquo;{content.quote}&rdquo;
            </p>
          </div>
        )}

        {/* Actions */}
        <div style={{
          padding: '8px 14px 12px',
          borderTop: `1px solid rgba(${neonRgb}, 0.08)`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <button
            onClick={handleCodex}
            className="fly-to-badge"
            style={{
              background: `rgba(${neonRgb}, 0.12)`,
              borderColor: `rgba(${neonRgb}, 0.25)`,
              color: neonColor,
            }}
          >
            КОДЕКС →
          </button>
        </div>
      </div>
    </>
  );
}
