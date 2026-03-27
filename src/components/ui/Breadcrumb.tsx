import { useAppStore } from '../../stores/useAppStore';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { resolveStarName } from '../../core/displayNames';

/**
 * Top-center breadcrumb — shows current location path.
 * "Млечен път › Слънчева система › Земя"
 * Each segment is clickable → navigates back.
 */

export function Breadcrumb() {
  const activeScene = useAppStore((s) => s.activeScene);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const viewingSpacecraft = useAppStore((s) => s.viewingSpacecraft);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const returnToConstellation = useAppStore((s) => s.returnToConstellation);

  // Build segments
  const segments: { label: string; action?: () => void }[] = [
    { label: 'Млечен път', action: activeScene.type !== 'galaxy' ? () => useAppStore.getState().swapToGalaxy() : undefined },
  ];

  if (activeScene.type === 'galaxy') {
    if (selectedPlanet) {
      segments.push({ label: 'Слънчева система' });
      segments.push({ label: selectedPlanet.nameBg });
    }
  } else if (activeScene.type === 'constellation-detail' && viewingConstellation) {
    segments.push({ label: CONSTELLATION_NAMES_BG[viewingConstellation] ?? viewingConstellation });
  } else if (activeScene.type === 'star-detail' && viewingStar) {
    if (returnToConstellation) {
      const conName = CONSTELLATION_NAMES_BG[returnToConstellation] ?? returnToConstellation;
      segments.push({
        label: conName,
        action: () => useAppStore.getState().swapToConstellation(returnToConstellation),
      });
    }
    segments.push({ label: resolveStarName(viewingStar) });
  } else if (viewingSpacecraft) {
    segments.push({ label: 'Слънчева система' });
    segments.push({ label: viewingSpacecraft });
  }

  // Don't show if only "Млечен път"
  if (segments.length <= 1) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 44,
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 90,
      display: 'flex',
      alignItems: 'center',
      gap: 0,
      pointerEvents: 'auto',
    }}>
      {segments.map((seg, i) => {
        const isLast = i === segments.length - 1;
        return (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
            {i > 0 && <span style={{ color: 'rgba(255,255,255,0.20)', fontSize: 11, margin: '0 6px', userSelect: 'none' }}>›</span>}
            {seg.action ? (
              <span
                onClick={seg.action}
                style={{
                  fontSize: 11, fontWeight: 500, letterSpacing: '0.06em',
                  color: 'rgba(255,255,255,0.40)', cursor: 'pointer',
                  fontFamily: "'JetBrains Mono', monospace",
                  transition: 'color 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.40)'; }}
              >
                {seg.label}
              </span>
            ) : (
              <span style={{
                fontSize: 11, fontWeight: isLast ? 600 : 500, letterSpacing: '0.06em',
                color: isLast ? '#3edae0' : 'rgba(255,255,255,0.45)',
                fontFamily: "'JetBrains Mono', monospace",
                textShadow: isLast ? '0 0 8px rgba(62,218,224,0.2)' : 'none',
              }}>
                {seg.label}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
