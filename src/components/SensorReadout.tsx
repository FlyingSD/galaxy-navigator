import { useRef, useEffect, useCallback, useState } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore, type SelectedObject } from '../stores/usePanelStore';
import { SUN_DATA, type PlanetData } from '../data/planets';
import type { Exoplanet } from '../data/starSystems';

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

const CARD_W = 280;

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


// ═══════════════════════════════════════════════════════════════════════════
// SensorReadout — screen-space data card overlay (rendered outside Canvas)
// Fixed position card — top-right corner, does not follow 3D object.
// ═══════════════════════════════════════════════════════════════════════════
function buildExoplanetStats(exo: Exoplanet) {
  const stats: { label: string; value: string }[] = [];
  if (exo.radius) stats.push({ label: 'РАДИУС', value: `${exo.radius.toFixed(1)} × Земя` });
  if (exo.mass) stats.push({ label: 'МАСА', value: `${exo.mass.toFixed(1)} × Земя` });
  if (exo.orbitRadius) stats.push({ label: 'ОРБИТА', value: `${exo.orbitRadius.toFixed(3)} AU` });
  if (exo.eqTemp) stats.push({ label: 'ТЕМПЕРАТУРА', value: `${Math.round(exo.eqTemp - 273)}°C` });
  return { stats, quote: exo.habitable ? 'В обитаемата зона на звездата' : null };
}

export function SensorReadout() {
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const selectedExoplanet = useAppStore((s) => s.selectedExoplanet);
  const activeObject = selectedPlanet || selectedExoplanet;
  const [exiting, setExiting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSun = selectedPlanet?.name === 'sun';
  const isExo = !!selectedExoplanet;
  const objectType = isSun ? 'sun' : isExo ? 'star' : 'planet';
  const objectName = isExo ? (selectedExoplanet.nameBg || selectedExoplanet.name) : (selectedPlanet?.nameBg ?? '');
  const content = selectedPlanet
    ? isSun ? buildSunStats() : buildPlanetStats(selectedPlanet)
    : selectedExoplanet ? buildExoplanetStats(selectedExoplanet) : null;
  const subtitle = selectedPlanet
    ? isSun ? SUN_DATA.info.type : `${selectedPlanet.info.type} · ${PLANET_ORDINAL[selectedPlanet.name] ?? ''}`
    : selectedExoplanet ? `Екзопланета · ${selectedExoplanet.hostStar}` : '';

  const catColor = getCatColor(objectType);
  const neonRgb = `${catColor.r}, ${catColor.g}, ${catColor.b}`;
  const neonColor = `rgb(${neonRgb})`;

  const dismiss = useCallback(() => {
    if (dismissTimerRef.current != null) {
      clearTimeout(dismissTimerRef.current);
    }
    setExiting(true);
    dismissTimerRef.current = setTimeout(() => {
      dismissTimerRef.current = null;
      const store = useAppStore.getState();
      // Don't dismiss if follow mode started (double-click set cameraTarget)
      if (store.cameraTarget) {
        setExiting(false);
        return;
      }
      store.selectPlanet(null);
      store.selectExoplanet(null);
      setExiting(false);
    }, 200);
  }, []);

  // Fixed position — no tracking needed

  // Reset exit state on new selection and cancel any pending dismiss timeout
  useEffect(() => {
    if (activeObject) {
      if (dismissTimerRef.current != null) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      setExiting(false);
    }
  }, [activeObject]);

  // No wheel auto-dismiss — scroll is used for orbit zoom, not for closing the card.
  // Dismiss only on click outside (below).

  // Auto-dismiss on empty click (skip drags and UI panel clicks)
  useEffect(() => {
    if (!activeObject) return;
    let startX = 0, startY = 0;
    let tracked = false;
    const DRAG_THRESHOLD = 5;
    const handlePointerDown = (e: PointerEvent) => {
      tracked = false;
      const target = e.target as HTMLElement;
      // Don't dismiss if clicking inside the sensor card itself
      if (cardRef.current?.contains(target)) return;
      // Don't dismiss if clicking any UI panel (PlanetContextBar, MainHUD, etc.)
      if (target.closest?.('[data-ui-panel]') || target.closest?.('.glass') || target.closest?.('.panel-container')) return;
      startX = e.clientX;
      startY = e.clientY;
      tracked = true;
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (!tracked) return; // pointerdown was on UI panel — skip
      tracked = false;
      const dist = Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY);
      if (dist > DRAG_THRESHOLD) return; // Drag — don't dismiss
      requestAnimationFrame(() => {
        const s = useAppStore.getState();
        const current = s.selectedPlanet || s.selectedExoplanet;
        if (current === activeObject) dismiss();
      });
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeObject, dismiss]);

  const handleCodex = useCallback(() => {
    if (!activeObject) return;
    const obj: SelectedObject = {
      label: objectName,
      type: isExo ? 'planet' : isSun ? 'sun' : 'planet',
      rgb: [catColor.r, catColor.g, catColor.b],
    };
    usePanelStore.getState().selectObject(obj);
  }, [activeObject, objectName, isExo, isSun, catColor]);

  const codexOpen = usePanelStore((s) => s.panels.codex === 'open');

  if (!activeObject || !content || codexOpen) return null;

  const animClass = exiting ? 'sensor-exit' : 'sensor-enter';

  return (
    <div
      ref={cardRef}
      className={animClass}
      style={{
        position: 'fixed',
        top: 80,
        right: 20,
        width: CARD_W,
        zIndex: 60,
        pointerEvents: 'auto',
        /* Holographic: no solid bg — radial gradient fading to transparent */
        background: 'radial-gradient(ellipse at 60% 40%, rgba(8,12,20,0.75) 0%, rgba(8,12,20,0.45) 60%, rgba(8,12,20,0.0) 100%)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: 'none',
        borderRadius: 0,
        padding: '16px 20px',
      }}
    >
      {/* Title line: ── NAME ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, transparent, rgba(${neonRgb},0.15))` }} />
        <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.08em', color: neonColor, fontFamily: "'JetBrains Mono', monospace", textShadow: `0 0 8px rgba(${neonRgb},0.3)` }}>
          {objectName}
        </span>
        <div style={{ flex: 1, height: 1, background: `linear-gradient(to left, transparent, rgba(${neonRgb},0.15))` }} />
      </div>

      {/* Subtitle */}
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.06em', textTransform: 'uppercase' }}>{subtitle}</span>
      </div>

      {/* Stats — readout rows */}
      <div style={{ marginBottom: 10 }}>
        {content.stats.map((s) => (
          <div key={s.label} className="readout-row">
            <span className="readout-label">{s.label}</span>
            <span className="readout-line" style={{ background: `linear-gradient(to right, rgba(${neonRgb},0.06), transparent)` }} />
            <span className="readout-value" style={{ fontSize: 13 }}>{s.value}</span>
          </div>
        ))}
      </div>

      {/* Quote */}
      {content.quote && (
        <div style={{ marginBottom: 12, paddingTop: 8, borderTop: `1px solid rgba(${neonRgb},0.06)` }}>
          <p style={{ fontSize: 11, fontStyle: 'italic', color: 'rgba(255,255,255,0.45)', margin: 0, lineHeight: 1.5 }}>
            &ldquo;{content.quote}&rdquo;
          </p>
        </div>
      )}

      {/* Separator + КОДЕКС glow link */}
      <div style={{ height: 1, background: `linear-gradient(to right, rgba(${neonRgb},0.08), transparent)`, marginBottom: 10 }} />
      <div style={{ textAlign: 'center' }}>
        <span
          className="glow-text"
          onClick={handleCodex}
          style={{
            fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
            color: neonColor, cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            '--ne-r': String(catColor.r), '--ne-g': String(catColor.g), '--ne-b': String(catColor.b),
          } as React.CSSProperties}
        >
          КОДЕКС →
        </span>
      </div>
    </div>
  );
}
