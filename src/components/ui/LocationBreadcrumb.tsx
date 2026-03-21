import { useCallback } from 'react';
import { useAppStore } from '../../stores/useAppStore';
import { resolveStarName } from '../../core/displayNames';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';

/**
 * LocationBreadcrumb — always-visible navigation path.
 * Млечен път  ›  Орион  ›  Бетелгейз
 */

interface Segment {
  label: string;
  action?: () => void;
}

function buildSegments(state: {
  activeScene: { type: string };
  focusedConstellation: string | null;
  viewingConstellation: string | null;
  viewingStar: string | null;
  selectedPlanet: { name: string } | null;
  viewingSpacecraft: string | null;
}): Segment[] {
  const segments: Segment[] = [];
  const goGalaxy = () => useAppStore.getState().swapToGalaxy();

  const isGalaxy = state.activeScene.type === 'galaxy';
  segments.push({
    label: 'Млечен път',
    action: isGalaxy ? undefined : goGalaxy,
  });

  const constellationAbbr = state.viewingConstellation ?? state.focusedConstellation;
  if (constellationAbbr) {
    const bgName = CONSTELLATION_NAMES_BG[constellationAbbr] ?? constellationAbbr;
    const isDeeper = state.viewingStar || state.viewingSpacecraft;
    segments.push({
      label: bgName,
      action: isDeeper ? goGalaxy : undefined,
    });
  }

  if (state.viewingStar) {
    segments.push({ label: resolveStarName(state.viewingStar) });
  }

  if (state.viewingSpacecraft) {
    segments.push({ label: state.viewingSpacecraft });
  }

  if (state.selectedPlanet) {
    segments.push({ label: state.selectedPlanet.name });
  }

  return segments;
}

function getHint(state: {
  activeScene: { type: string };
  focusedConstellation: string | null;
  viewingConstellation: string | null;
  viewingStar: string | null;
}): string {
  if (state.viewingConstellation) {
    return 'Дръпни за въртене · Скролвай за приближаване · ESC за връщане';
  }
  if (state.activeScene.type === 'star-detail') {
    return 'Скролвай за движение · Дръпни за въртене · ESC за връщане';
  }
  if (state.activeScene.type === 'spacecraft-detail') {
    return 'Дръпни за въртене · ESC за връщане';
  }
  if (state.focusedConstellation) {
    return 'Скролвай за приближаване · ESC за връщане';
  }
  return 'Скролвай за движение · Дръпни за въртене · Кликни на звезда';
}

export function LocationBreadcrumb() {
  const activeScene = useAppStore((s) => s.activeScene);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const viewingSpacecraft = useAppStore((s) => s.viewingSpacecraft);

  const stateSlice = {
    activeScene, focusedConstellation, viewingConstellation,
    viewingStar, selectedPlanet, viewingSpacecraft,
  };

  const segments = buildSegments(stateSlice);
  const hint = getHint(stateSlice);

  const handleClick = useCallback((action?: () => void) => {
    if (action) action();
  }, []);

  return (
    <div style={{
      position: 'absolute',
      top: 10,
      left: 60,
      zIndex: 40,
      pointerEvents: 'auto',
      background: 'rgba(10, 12, 18, 0.5)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '0.5px solid rgba(255, 255, 255, 0.06)',
      borderRadius: 4,
      padding: '8px 14px 7px',
    }}>
      <nav style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
        {segments.map((seg, i) => {
          const isLast = i === segments.length - 1;
          const isClickable = !!seg.action;

          return (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center' }}>
              {i > 0 && (
                <span style={{
                  color: 'rgba(255, 255, 255, 0.12)',
                  fontSize: 10,
                  margin: '0 8px',
                  userSelect: 'none',
                }}>›</span>
              )}
              {isClickable ? (
                <button
                  onClick={() => handleClick(seg.action)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'rgba(255, 255, 255, 0.35)',
                    fontSize: 11,
                    fontWeight: 500,
                    letterSpacing: '0.06em',
                    transition: 'color 0.15s',
                    textTransform: 'uppercase',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#e8e8ed'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255, 255, 255, 0.35)'; }}
                >
                  {seg.label}
                </button>
              ) : (
                <span style={{
                  color: isLast ? '#e8e8ed' : 'rgba(255, 255, 255, 0.35)',
                  fontSize: 11,
                  fontWeight: isLast ? 600 : 500,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                }}>
                  {seg.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>

      {/* Hint — only when more than root */}
      {segments.length === 1 && (
        <p style={{
          fontSize: 9,
          color: 'rgba(255, 255, 255, 0.2)',
          marginTop: 3,
          letterSpacing: '0.03em',
          pointerEvents: 'none',
        }}>
          {hint}
        </p>
      )}
    </div>
  );
}
