import { useState, useCallback, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { usePanelStore } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { StellarCodex, type CodexMeta } from './StellarCodex';
import { flyToTarget } from '../../core/flyTo';
import { flyToConstellation, flyToBrightStar } from '../../core/navigationHandlers';
import { PLANETS } from '../../data/planets';
import { planetPositions } from '../../core/planetPositions';
import { BRIGHT_STARS } from '../../data/brightStars';
import { STAR_SYSTEMS } from '../../data/starSystems';

export function DetailPanel() {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const codexState = usePanelStore((s) => s.panels.codex);
  const [meta, setMeta] = useState<CodexMeta>({ thumbnail: null, subtitle: null });
  const handleMeta = useCallback((m: CodexMeta) => setMeta(m), []);

  // Track whether the slide-in animation has already played (BUG #15).
  const hasAnimatedRef = useRef(false);
  useEffect(() => {
    if (!selectedObject || codexState === 'hidden') {
      hasAnimatedRef.current = false;
    }
  }, [selectedObject, codexState]);

  // Navigation handler — must be before early returns (Rules of Hooks)
  const handleNavigate = useCallback((_mode: 'fly' | 'teleport') => {
    const obj = usePanelStore.getState().selectedObject;
    if (!obj) return;
    const { label: objLabel, type: objType } = obj;

    const store = useAppStore.getState();
    if (store.activeScene.type !== 'galaxy') store.swapToGalaxy();

    if (objType === 'planet') {
      const planet = PLANETS.find((p) => p.nameBg === objLabel || p.name === objLabel);
      if (planet) {
        store.selectPlanet(planet);
        const realPos = planetPositions.get(planet.name);
        const pos = realPos
          ? new THREE.Vector3(realPos.x, planet.radius * 2.5, realPos.z + planet.radius * 4)
          : new THREE.Vector3(0, planet.radius * 2, planet.distance + planet.radius * 3);
        const lookAt = realPos?.clone() ?? new THREE.Vector3(0, 0, planet.distance);
        flyToTarget({ position: pos, lookAt, label: planet.nameBg ?? planet.name });
        return;
      }
    }

    if (objType === 'constellation') {
      flyToConstellation(objLabel);
      return;
    }

    if (objType === 'star') {
      const star = BRIGHT_STARS.find((s) => s.nameBg === objLabel || s.name === objLabel);
      if (star) { flyToBrightStar(star.position, star.hr); return; }
    }

    if (objType === 'sun' || objLabel === 'Слънце') {
      flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце' });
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
          <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>КОДЕКС</div>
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

      {/* Navigation buttons — fly / teleport */}
      <div style={{ display: 'flex', gap: 8, padding: '0 20px 14px', flexShrink: 0 }}>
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
      </div>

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
