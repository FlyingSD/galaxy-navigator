import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { usePanelStore } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { StellarCodex, type CodexMeta } from './StellarCodex';
import { flyToTarget } from '../../core/flyTo';
import { flyToConstellation, flyToBrightStar } from '../../core/navigationHandlers';
import { PLANETS } from '../../data/planets';
import { planetPositions } from '../../core/planetPositions';
import { BRIGHT_STARS } from '../../data/brightStars';
import { HR_TO_SYSTEM } from '../../data/starSystems';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { SPACECRAFT } from '../../components/Satellites';
import { getGalaxyTree, type SpaceNode } from '../../core/spaceTree';

// ── Chip colors by node type ───────────────────────────────────────────────

const CHIP_COLORS: Record<string, string> = {
  star: '#e8a840', system: '#3edae0', planet: '#4ade80',
  nebula: '#e06055', dso: '#e06055', constellation: '#e8a840',
  info: '#3edae0', galaxy: '#aa66ff',
};

const CHIP_ICONS: Record<string, string> = {
  star: '★', system: '☉', planet: '●', nebula: '◉',
  dso: '◎', constellation: '✦', info: 'ℹ',
};

const CHIP_TYPE_MAP: Record<string, 'planet' | 'star' | 'constellation' | 'dso'> = {
  star: 'star', system: 'star', planet: 'planet',
  nebula: 'dso', dso: 'dso', constellation: 'constellation',
};

/** Check if an object can be flown to in 3D */
function isFlyable(type: string, label: string): boolean {
  if (type === 'sun' || label === 'Слънце') return true;
  if (type === 'planet' && PLANETS.some((p) => p.nameBg === label || p.name === label)) return true;
  if (type === 'star' && BRIGHT_STARS.some((s) => s.nameBg === label || s.name === label)) return true;
  if (type === 'constellation') {
    return Object.values(CONSTELLATION_NAMES_BG).includes(label) || Object.keys(CONSTELLATION_NAMES_BG).includes(label);
  }
  // Missions with 3D spacecraft model
  if (type === 'mission' && SPACECRAFT.some((s) => s.nameBg === label)) return true;
  return false;
}

/** Find a SpaceNode by nameBg anywhere in the tree (BFS) */
function findNodeByLabel(label: string): SpaceNode | null {
  const tree = getGalaxyTree();
  const queue: SpaceNode[] = [tree];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node.nameBg === label || node.name === label) return node;
    for (const child of node.children) queue.push(child);
  }
  return null;
}

export function DetailPanel() {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const codexState = usePanelStore((s) => s.panels.codex);
  const [meta, setMeta] = useState<CodexMeta>({ thumbnail: null, subtitle: null });
  const handleMeta = useCallback((m: CodexMeta) => setMeta(m), []);

  // History stack for chip navigation (back button)
  const historyRef = useRef<typeof selectedObject[]>([]);
  const prevLabelRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedObject) {
      historyRef.current = [];
      prevLabelRef.current = null;
      return;
    }
    // Push previous object to history when label changes (chip navigation)
    if (prevLabelRef.current && prevLabelRef.current !== selectedObject.label) {
      const prev = historyRef.current;
      // Find the previous selectedObject in panel store history
      const prevObj = { ...selectedObject, label: prevLabelRef.current };
      // Only push if not already the same as top of stack
      if (prev.length === 0 || prev[prev.length - 1]?.label !== prevLabelRef.current) {
        historyRef.current = [...prev, prevObj].slice(-10); // max 10 deep
      }
    }
    prevLabelRef.current = selectedObject.label;
  }, [selectedObject]);

  const handleBack = useCallback(() => {
    const stack = historyRef.current;
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    historyRef.current = stack.slice(0, -1);
    prevLabelRef.current = prev?.label ?? null; // prevent re-pushing
    if (prev) usePanelStore.getState().selectObject(prev);
  }, []);

  // Track whether the slide-in animation has already played (BUG #15).
  const hasAnimatedRef = useRef(false);
  useEffect(() => {
    if (!selectedObject || codexState === 'hidden') {
      hasAnimatedRef.current = false;
    }
  }, [selectedObject, codexState]);

  // Navigation handler — must be before early returns (Rules of Hooks)
  const handleNavigate = useCallback((mode: 'fly' | 'teleport') => {
    const obj = usePanelStore.getState().selectedObject;
    if (!obj) return;
    const { label: objLabel, type: objType } = obj;
    const instant = mode === 'teleport';
    const store = useAppStore.getState();
    const scene = store.activeScene.type;

    // Smart swap logic (mirrors POIPanel):
    // - Star-to-star with systemId: direct hop (no swapToGalaxy)
    // - Instant/teleport: never swapToGalaxy (handleFlightInit does scene swap)
    // - Planet/sun from detail: swapToGalaxy first
    // - Constellation from star-detail: swapToGalaxy first

    if (objType === 'star') {
      const star = BRIGHT_STARS.find((s) => s.nameBg === objLabel || s.name === objLabel);
      if (star) {
        // Star-to-star: direct hop. Other detail views: swap first.
        if (!instant && (scene === 'constellation-detail' || (scene === 'star-detail' && !HR_TO_SYSTEM[star.hr]))) {
          store.swapToGalaxy();
        }
        flyToBrightStar(star.position, star.hr, instant);
        return;
      }
    }

    if (objType === 'constellation') {
      if (!instant && scene !== 'galaxy') store.swapToGalaxy();
      flyToConstellation(objLabel, instant);
      return;
    }

    if (objType === 'planet') {
      if (!instant && scene !== 'galaxy') store.swapToGalaxy();
      const planet = PLANETS.find((p) => p.nameBg === objLabel || p.name === objLabel);
      if (planet) {
        store.selectPlanet(planet);
        const realPos = planetPositions.get(planet.name);
        const pos = realPos
          ? new THREE.Vector3(realPos.x, planet.radius * 2.5, realPos.z + planet.radius * 4)
          : new THREE.Vector3(0, planet.radius * 2, planet.distance + planet.radius * 3);
        const lookAt = realPos?.clone() ?? new THREE.Vector3(0, 0, planet.distance);
        flyToTarget({ position: pos, lookAt, label: planet.nameBg ?? planet.name, instant });
        return;
      }
    }

    if (objType === 'sun' || objLabel === 'Слънце') {
      if (!instant && scene !== 'galaxy') store.swapToGalaxy();
      flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце', instant });
      return;
    }

    if (objType === 'mission') {
      const sc = SPACECRAFT.find((s) => s.nameBg === objLabel);
      if (sc) {
        store.swapToSpacecraft(sc.nameBg);
      }
    }
  }, []);

  if (!selectedObject || codexState === 'hidden') return null;

  const shouldSlide = !hasAnimatedRef.current;
  if (!hasAnimatedRef.current) hasAnimatedRef.current = true;

  const { label, rgb } = selectedObject;
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const accentColor = `rgb(${r}, ${g}, ${b})`;
  const handleMinimize = () => { usePanelStore.getState().minimize('codex'); };
  const handleClose = () => { usePanelStore.getState().selectObject(null); };

  // Minimized state — small tab on right edge with object name
  if (codexState === 'minimized' && selectedObject) {
    return (
      <div
        data-ui-panel="codex"
        onClick={() => usePanelStore.getState().open('codex')}
        style={{
          position: 'absolute', top: '50%', right: 0,
          transform: 'translateY(-50%)',
          zIndex: 25, pointerEvents: 'auto', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px 10px 16px',
          borderRadius: '8px 0 0 8px',
          background: 'rgba(6,10,18,0.9)',
          border: `1px solid rgba(${r},${g},${b},0.25)`,
          borderRight: 'none',
          boxShadow: `0 0 16px rgba(${r},${g},${b},0.15)`,
          backdropFilter: 'blur(12px)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.5)`; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.25)`; }}
      >
        <div style={{
          width: 3, height: 28, borderRadius: 2,
          background: accentColor,
          boxShadow: `0 0 8px rgba(${r},${g},${b},0.4)`,
        }} />
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>КОДЕКС</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: accentColor, fontFamily: "'Outfit', system-ui, sans-serif", whiteSpace: 'nowrap' }}>{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div data-ui-panel="codex" className={`holo-panel-right ${shouldSlide ? 'hud-slide-right' : ''}`} style={{ position: 'absolute', top: 12, right: 0, bottom: 12, width: '28vw', minWidth: 340, maxWidth: 480, zIndex: 25, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', color: '#e0e0e0' }}>
      {/* Neon edge — right side */}
      <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 3, background: accentColor, zIndex: 2, transition: 'background 1.2s ease', boxShadow: `0 0 12px rgba(${r},${g},${b},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, right: 3, bottom: 0, width: 24, background: `linear-gradient(to left, rgba(${r},${g},${b},0.3), transparent)`, zIndex: 1, pointerEvents: 'none', transition: 'background 1.2s ease' }} />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px 12px', flexShrink: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.60)', fontFamily: "'Outfit', system-ui, sans-serif" }}>КОДЕКС</span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={handleMinimize} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer', padding: '4px 10px', borderRadius: 4, transition: 'all 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }} title="Минимизирай">—</button>
          <button onClick={handleClose} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer', padding: '4px 10px', borderRadius: 4, transition: 'all 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }} title="Затвори">×</button>
        </div>
      </div>

      {/* Identity block — circular porthole + name + subtitle + scan reveal */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '4px 20px 16px', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
        {/* Scan line — plays once on mount/object change */}
        <div key={label} className="codex-scan-line" />
        {/* Porthole thumbnail (circle) */}
        <div style={{
          width: 64, height: 64, flexShrink: 0,
          borderRadius: '50%', overflow: 'hidden',
          border: `1px solid rgba(${r},${g},${b},0.35)`,
          boxShadow: `inset 0 0 12px rgba(0,0,0,0.4), 0 0 8px rgba(${r},${g},${b},0.1)`,
          background: 'rgba(255,255,255,0.02)',
          position: 'relative',
        }}>
          {meta.thumbnail ? (
            <img src={meta.thumbnail} alt={label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <div style={{ width: '100%', height: '100%', background: `radial-gradient(circle at 35% 30%, rgba(${r},${g},${b},0.15), rgba(${r},${g},${b},0.03))`, position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', left: 0, width: '100%', height: '15%', background: `linear-gradient(to bottom, transparent, rgba(${r},${g},${b},0.25), transparent)`, animation: 'scanner-slide 2.5s linear infinite' }} />
            </div>
          )}
        </div>

        {/* Name + subtitle */}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.04em', color: accentColor, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            {label}
          </div>
          {meta.subtitle && (
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', lineHeight: 1.3, fontFamily: "'Outfit', system-ui, sans-serif" }}>
              {meta.subtitle}
            </div>
          )}
        </div>
      </div>

      {/* Related items chips — shows children of current node */}
      <RelatedChips label={label} rgb={rgb} onBack={historyRef.current.length > 0 ? handleBack : undefined} backLabel={historyRef.current[historyRef.current.length - 1]?.label} />

      {/* Navigation buttons — fly / teleport (only for flyable objects) */}
      {isFlyable(selectedObject.type, label) && <div style={{ display: 'flex', gap: 8, padding: '0 20px 14px', flexShrink: 0 }}>
        <button
          onClick={() => handleNavigate('fly')}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '8px 12px', borderRadius: 4,
            background: `rgba(${r},${g},${b},0.08)`,
            border: `1px solid rgba(${r},${g},${b},0.2)`,
            color: accentColor, fontSize: 11, fontWeight: 600,
            letterSpacing: '0.08em', cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = `rgba(${r},${g},${b},0.15)`; e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.4)`; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = `rgba(${r},${g},${b},0.08)`; e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.2)`; }}
          title="Лети към обекта"
        >▷ ПОЛЕТ</button>
        <button
          onClick={() => handleNavigate('teleport')}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '8px 12px', borderRadius: 4,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: 600,
            letterSpacing: '0.08em', cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
          title="Телепортирай се директно"
        >⟐ ТЕЛЕПОРТ</button>
      </div>}

      {/* Content area with bottom fade */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <div
          className="hud-scroll"
          style={{
            height: '100%', overflowY: 'auto', overflowX: 'hidden',
            maskImage: 'linear-gradient(to bottom, black 88%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 88%, transparent 100%)',
          }}
        >
          <StellarCodex title={label} onMeta={handleMeta} />
        </div>
      </div>
    </div>
  );
}

// ── Related Chips — shows children of current node as clickable pills ──────

function RelatedChips({ label, rgb, onBack, backLabel }: { label: string; rgb: [number, number, number]; onBack?: () => void; backLabel?: string }) {
  const node = useMemo(() => findNodeByLabel(label), [label]);

  // All hooks before any early return
  const chips = useMemo(() => {
    if (!node || node.children.length === 0) return [];
    return [...node.children]
      .sort((a, b) => b.children.length - a.children.length)
      .slice(0, 8);
  }, [node]);

  const handleChipClick = useCallback((child: SpaceNode) => {
    const color = CHIP_COLORS[child.type] ?? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    const cr = parseInt(color.slice(1, 3), 16) || rgb[0];
    const cg = parseInt(color.slice(3, 5), 16) || rgb[1];
    const cb = parseInt(color.slice(5, 7), 16) || rgb[2];
    usePanelStore.getState().selectObject({
      label: child.nameBg,
      type: CHIP_TYPE_MAP[child.type] ?? 'dso',
      rgb: [cr, cg, cb],
    });
  }, [rgb]);

  // Show chips OR back button (or both)
  const hasChips = chips.length > 0;
  if (!hasChips && !onBack) return null;

  return (
    <div style={{ padding: '0 20px 12px', flexShrink: 0 }}>
      {hasChips && (
        <div style={{
          fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.3)', marginBottom: 6,
          fontFamily: "'JetBrains Mono', monospace",
          textTransform: 'uppercase',
        }}>
          В {node?.type === 'constellation' ? 'СЪЗВЕЗДИЕТО' : node?.type === 'system' ? 'СИСТЕМАТА' : 'ОБЕКТА'}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {/* Back chip — first in row */}
        {onBack && (
          <button
            onClick={onBack}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '3px 10px', borderRadius: 12,
              background: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`,
              border: `1px solid rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.3)`,
              color: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
              fontSize: 11, fontWeight: 600, cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace",
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.15)`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`;
            }}
          >
            ← {backLabel ?? 'Назад'}
          </button>
        )}
        {chips.map((child) => {
          const chipColor = CHIP_COLORS[child.type] ?? '#888';
          const icon = CHIP_ICONS[child.type] ?? '·';
          const hasKids = child.children.length > 0;
          return (
            <button
              key={child.id}
              onClick={() => handleChipClick(child)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '3px 8px', borderRadius: 12,
                background: 'rgba(255,255,255,0.03)',
                border: `1px solid ${chipColor}30`,
                color: chipColor,
                fontSize: 11, fontWeight: 500, cursor: 'pointer',
                fontFamily: "'Outfit', system-ui, sans-serif",
                transition: 'all 0.15s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = `${chipColor}15`;
                e.currentTarget.style.borderColor = `${chipColor}60`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
                e.currentTarget.style.borderColor = `${chipColor}30`;
              }}
            >
              <span style={{ fontSize: 11 }}>{icon}</span>
              {child.nameBg}
              {hasKids && (
                <span style={{
                  fontSize: 11, opacity: 0.6,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>{child.children.length}</span>
              )}
            </button>
          );
        })}
        {node && node.children.length > 8 && (
          <span style={{
            fontSize: 11, color: 'rgba(255,255,255,0.25)', alignSelf: 'center',
            fontFamily: "'JetBrains Mono', monospace",
          }}>+{node.children.length - 8}</span>
        )}
      </div>
    </div>
  );
}
