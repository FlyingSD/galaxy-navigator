import { useState, useCallback, useRef, useEffect } from 'react';
import { usePanelStore } from '../../stores/usePanelStore';
import { StellarCodex, type CodexMeta } from './StellarCodex';
import { RotatingCloseButton } from './HudAnimations';

export function DetailPanel() {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const codexState = usePanelStore((s) => s.panels.codex);
  const [meta, setMeta] = useState<CodexMeta>({ thumbnail: null, subtitle: null });
  const handleMeta = useCallback((m: CodexMeta) => setMeta(m), []);

  // Track whether the slide-in animation has already played (BUG #15).
  // Only apply hud-slide-right on initial mount; subsequent object changes
  // just update content without replaying the slide animation.
  const hasAnimatedRef = useRef(false);

  // Reset the flag when the panel is hidden (unmounts), so next open plays the slide
  useEffect(() => {
    if (!selectedObject || codexState === 'hidden') {
      hasAnimatedRef.current = false;
    }
  }, [selectedObject, codexState]);

  if (!selectedObject || codexState === 'hidden') return null;

  // Determine if we should play the slide animation (first render only)
  const shouldSlide = !hasAnimatedRef.current;
  if (!hasAnimatedRef.current) {
    hasAnimatedRef.current = true;
  }

  const { label, rgb } = selectedObject;
  const accentColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  const handleClose = () => { usePanelStore.getState().selectObject(null); };

  return (
    <div className={shouldSlide ? 'hud-slide-right' : ''} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '30vw', minWidth: 340, maxWidth: 560, zIndex: 25, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.07)', backdropFilter: 'blur(8px) saturate(1.2)', WebkitBackdropFilter: 'blur(8px) saturate(1.2)', border: '0.5px solid rgba(255, 255, 255, 0.06)', borderRadius: 3, color: '#e0e0e0', boxShadow: 'inset 0 0 30px rgba(0,0,0,0.15), 0 0 40px rgba(0,0,0,0.3), 0 8px 32px rgba(0,0,0,0.2)' }}>
      {/* Header bar (PRD §4 — visual hierarchy item 1) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px 10px', flexShrink: 0, borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
        <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.1em', color: '#666' }}>STELLAR CODEX</div>
        <RotatingCloseButton onClick={handleClose} size={14} />
      </div>

      {/* Identity block (PRD §4A — visual hierarchy item 2) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px 14px', flexShrink: 0 }}>
        {/* Thumbnail */}
        <div style={{
          width: 80, height: 80, flexShrink: 0,
          borderRadius: 4, overflow: 'hidden',
          border: '1px solid rgba(62, 218, 224, 0.15)',
          background: 'rgba(255,255,255,0.03)',
          position: 'relative',
        }}>
          {meta.thumbnail ? (
            <img
              src={meta.thumbnail}
              alt={label}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            /* Pulsing placeholder with scanning line (PRD §4A) */
            <div style={{
              width: '100%', height: '100%',
              background: 'rgba(255,255,255,0.02)',
              position: 'relative', overflow: 'hidden',
            }}>
              <div style={{
                position: 'absolute', left: 0, width: '100%', height: '15%',
                background: 'linear-gradient(to bottom, transparent, rgba(62,218,224,0.2), transparent)',
                animation: 'scanner-slide 2s linear infinite',
              }} />
            </div>
          )}
        </div>

        {/* Name + subtitle */}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.05em', color: accentColor, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {label}
          </div>
          {meta.subtitle && (
            <div className="hud-label" style={{ fontSize: 10, color: 'rgba(255,255,255,0.45)', lineHeight: 1.3 }}>
              {meta.subtitle}
            </div>
          )}
        </div>
      </div>

      {/* Content area with bottom fade gradient (PRD §4 — visual hierarchy item 5) */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <div
          className="hud-scroll"
          style={{
            height: '100%', overflowY: 'auto', overflowX: 'hidden',
            maskImage: 'linear-gradient(to bottom, black 90%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 90%, transparent 100%)',
          }}
        >
          <StellarCodex title={label} onMeta={handleMeta} />
        </div>
      </div>
    </div>
  );
}
