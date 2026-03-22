import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../../stores/useAppStore';
import { flyToTarget } from '../../core/flyTo';
import { planetPositions } from '../../core/planetPositions';
import type { PlanetData } from '../../data/planets';
import * as THREE from 'three';

// ── Category neon colors ──────────────────────────────────────────────────
const CAT_COLOR = { r: 62, g: 218, b: 224 }; // teal for planets

const PLANET_ORDINAL: Record<string, string> = {
  mercury: '1-ва планета',
  venus: '2-ра планета',
  earth: '3-та планета',
  mars: '4-та планета',
  jupiter: '5-та планета',
  saturn: '6-та планета',
  uranus: '7-ма планета',
  neptune: '8-ма планета',
};

function buildStats(p: PlanetData) {
  const info = p.info;
  return [
    { label: 'ТИП', value: info.type },
    { label: 'ДИАМЕТЪР', value: info.diameter },
    { label: 'СПЪТНИЦИ', value: String(info.moons) },
    { label: 'ТЕМПЕРАТУРА', value: info.temperature },
  ];
}

/**
 * PreviewCard — DOM overlay for holographic preview.
 * Shows scan data card with stats + "ЛЕТИ ТАМ" / "ЗАТВОРИ" buttons.
 * Rendered outside Canvas in App.tsx.
 */
export function PreviewCard() {
  const previewTarget = useAppStore((s) => s.previewTarget);
  const containerRef = useRef<HTMLDivElement>(null);

  // Animate in: toggle class after mount for CSS transition
  useEffect(() => {
    if (!previewTarget || !containerRef.current) return;
    const el = containerRef.current;
    // Force reflow then add visible class for spring animation
    el.classList.remove('preview-visible');
    void el.offsetHeight; // reflow
    el.classList.add('preview-visible');
  }, [previewTarget]);

  const doFlyTo = useCallback((planet: PlanetData, target: THREE.Vector3) => {
    const store = useAppStore.getState();
    store.clearPreview();
    store.selectPlanet(planet);
    store.setCameraTarget(target, planet.radius);
    flyToTarget({
      position: target.clone().add(
        new THREE.Vector3(0, planet.radius * 2, planet.radius * 4),
      ),
      lookAt: target,
      label: planet.nameBg,
    });
  }, []);

  const handleFlyTo = useCallback(() => {
    if (!previewTarget) return;

    // Get current planet world position from planetPositions cache
    const pos = planetPositions.get(previewTarget.name);
    if (!pos) {
      // Fallback: compute position from orbital distance (planet orbits in XZ plane)
      const fallback = new THREE.Vector3(previewTarget.distance, 0, 0);
      doFlyTo(previewTarget, fallback);
      return;
    }
    doFlyTo(previewTarget, pos.clone());
  }, [previewTarget, doFlyTo]);

  const handleClose = useCallback(() => {
    useAppStore.getState().clearPreview();
  }, []);

  // ESC to close
  useEffect(() => {
    if (!previewTarget) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        useAppStore.getState().clearPreview();
      }
    };
    // Capture phase — intercept before CameraController
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [previewTarget]);

  if (!previewTarget) return null;

  const neonRgb = `${CAT_COLOR.r}, ${CAT_COLOR.g}, ${CAT_COLOR.b}`;
  const neonColor = `rgb(${neonRgb})`;
  const stats = buildStats(previewTarget);
  const ordinal = PLANET_ORDINAL[previewTarget.name.toLowerCase()] ?? '';
  const fact = previewTarget.info.facts[0] ?? null;

  return (
    <>
      {/* Click blocker — prevents 3D interactions while preview is open */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 69,
          pointerEvents: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      />

      {/* Card container */}
      <div
        ref={containerRef}
        data-ui-panel
        className="preview-card-container"
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          zIndex: 70,
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 24,
        }}
      >
        {/* Hex grid background — very subtle */}
        <div
          style={{
            position: 'absolute',
            inset: -40,
            opacity: 0.03,
            background: `radial-gradient(circle, rgba(${neonRgb}, 0.15) 0%, transparent 70%)`,
            pointerEvents: 'none',
          }}
        />

        {/* Spacer for the 3D sphere (rendered by PreviewSphere in Canvas) */}
        <div style={{ width: 200, height: 200, flexShrink: 0 }} />

        {/* Scan data card */}
        <div
          className="glass glass-glow"
          style={{
            width: 280,
            clipPath: 'polygon(8px 0, 100% 0, 100% 100%, 0 100%, 0 8px)',
            borderColor: `rgba(${neonRgb}, 0.15)`,
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '10px 14px 8px',
              borderBottom: `1px solid rgba(${neonRgb}, 0.12)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              className="hud-subtitle"
              style={{ color: neonColor, fontSize: 11, letterSpacing: '0.12em' }}
            >
              СКАНИРАНЕ
            </span>
          </div>

          {/* Planet name */}
          <div style={{ padding: '10px 14px 2px' }}>
            <span
              className="hud-title"
              style={{ color: neonColor, fontSize: 16, letterSpacing: '0.06em' }}
            >
              {previewTarget.nameBg}
            </span>
            {ordinal && (
              <div style={{ marginTop: 2 }}>
                <span className="hud-subtitle" style={{ fontSize: 10 }}>
                  {previewTarget.info.type} · {ordinal}
                </span>
              </div>
            )}
          </div>

          {/* Stats */}
          <div
            style={{
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {stats.map((s) => (
              <div
                key={s.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                }}
              >
                <span className="hud-label">{s.label}</span>
                <span className="hud-value" style={{ fontSize: 12 }}>
                  {s.value}
                </span>
              </div>
            ))}
          </div>

          {/* Fact quote */}
          {fact && (
            <div
              style={{
                padding: '4px 14px 10px',
                borderTop: `1px dashed rgba(${neonRgb}, 0.1)`,
              }}
            >
              <p
                style={{
                  fontSize: 11,
                  lineHeight: 1.5,
                  color: 'rgba(255,255,255,0.5)',
                  margin: 0,
                  fontStyle: 'italic',
                }}
              >
                {fact}
              </p>
            </div>
          )}

          {/* Action buttons */}
          <div
            style={{
              padding: '8px 14px 12px',
              display: 'flex',
              gap: 10,
            }}
          >
            {/* Primary: ЛЕТИ ТАМ */}
            <button
              onClick={handleFlyTo}
              style={{
                flex: 1,
                padding: '8px 12px',
                background: `rgba(${neonRgb}, 0.08)`,
                border: `1px solid rgba(${neonRgb}, 0.4)`,
                color: neonColor,
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '0.1em',
                cursor: 'pointer',
                transition: 'all 0.2s',
                fontFamily: "'JetBrains Mono', monospace",
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget;
                el.style.boxShadow = `0 0 20px rgba(${neonRgb}, 0.3)`;
                el.style.borderColor = `rgba(${neonRgb}, 0.7)`;
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget;
                el.style.boxShadow = 'none';
                el.style.borderColor = `rgba(${neonRgb}, 0.4)`;
              }}
            >
              {'>>>  ЛЕТИ ТАМ  >>>'}
            </button>

            {/* Secondary: ЗАТВОРИ */}
            <button
              onClick={handleClose}
              style={{
                padding: '8px 12px',
                background: 'none',
                border: '1px solid rgba(255,255,255,0.08)',
                color: 'rgba(255,255,255,0.35)',
                fontSize: 11,
                cursor: 'pointer',
                transition: 'all 0.2s',
                fontFamily: "'JetBrains Mono', monospace",
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget;
                el.style.color = 'rgba(255,255,255,0.7)';
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget;
                el.style.color = 'rgba(255,255,255,0.35)';
              }}
            >
              ЗАТВОРИ
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
