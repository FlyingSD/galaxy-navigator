import { useState, useCallback, useRef, useEffect } from 'react';
import { usePanelStore } from '../../stores/usePanelStore';
import { StellarCodex, type CodexMeta } from './StellarCodex';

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

  if (!selectedObject || codexState === 'hidden') return null;

  const shouldSlide = !hasAnimatedRef.current;
  if (!hasAnimatedRef.current) hasAnimatedRef.current = true;

  const { label, rgb } = selectedObject;
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const accentColor = `rgb(${r}, ${g}, ${b})`;
  const handleClose = () => { usePanelStore.getState().selectObject(null); };

  return (
    <div data-ui-panel="codex" className={`holo-panel-right ${shouldSlide ? 'hud-slide-right' : ''}`} style={{ position: 'absolute', top: 12, right: 0, bottom: 12, width: '28vw', minWidth: 340, maxWidth: 480, zIndex: 25, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', color: '#e0e0e0' }}>
      {/* Neon edge — right side */}
      <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 3, background: accentColor, zIndex: 2, transition: 'background 1.2s ease', boxShadow: `0 0 12px rgba(${r},${g},${b},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, right: 3, bottom: 0, width: 24, background: `linear-gradient(to left, rgba(${r},${g},${b},0.3), transparent)`, zIndex: 1, pointerEvents: 'none', transition: 'background 1.2s ease' }} />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px 12px', flexShrink: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.60)', fontFamily: "'Outfit', system-ui, sans-serif" }}>КОДЕКС</span>
        <button onClick={handleClose} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.25)', fontSize: 16, cursor: 'pointer', padding: '2px 6px', transition: 'color 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }} onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }} title="Затвори">‹</button>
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
