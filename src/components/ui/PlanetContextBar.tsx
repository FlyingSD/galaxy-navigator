import { useCallback } from 'react';
import { useAppStore } from '../../stores/useAppStore';
import { PLANETS } from '../../data/planets';
import { planetPositions } from '../../core/planetPositions';

/**
 * Planet contextual bar — thin glass bar at the bottom when orbiting a planet.
 *
 * ◄ Предишна │ ЮПИТЕР │ Следваща ►
 *
 * Previous/Next cycle through PLANETS array and select the next planet.
 */

export function PlanetContextBar() {
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);

  const currentIndex = selectedPlanet
    ? PLANETS.findIndex((p) => p.name === selectedPlanet.name)
    : -1;

  const goToPlanet = useCallback((index: number) => {
    const wrapped = ((index % PLANETS.length) + PLANETS.length) % PLANETS.length;
    const planet = PLANETS[wrapped];
    const store = useAppStore.getState();
    // Clear cameraTarget first to reset followInitialized in cameraPhases.ts
    // Without this, orbit params (theta/phi/distance) carry over from previous planet
    store.clearCameraTarget();
    store.selectPlanet(planet);
    store.setHighlightedObject({ type: 'planet', id: planet.name });
    // Use requestAnimationFrame so the null cameraTarget is seen for 1 frame
    // This triggers followInitialized=false in handleFollow, allowing fresh orbit init
    requestAnimationFrame(() => {
      const pos = planetPositions.get(planet.name);
      if (pos) {
        useAppStore.getState().setCameraTarget(pos.clone(), planet.radius);
      }
    });
  }, []);

  const goPrev = useCallback(() => {
    goToPlanet(currentIndex - 1);
  }, [currentIndex, goToPlanet]);

  const goNext = useCallback(() => {
    goToPlanet(currentIndex + 1);
  }, [currentIndex, goToPlanet]);

  if (!selectedPlanet || currentIndex < 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        height: 36,
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        zIndex: 15,
        padding: '0 6px',
        background: 'radial-gradient(ellipse at 50% 50%, rgba(8,12,20,0.6) 0%, rgba(8,12,20,0.0) 100%)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        border: 'none',
      }}
    >
      <button onClick={goPrev} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', padding: '4px 14px', fontSize: 11, fontWeight: 500, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'color 200ms', whiteSpace: 'nowrap' }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
      >
        ← {PLANETS[((currentIndex - 1) % PLANETS.length + PLANETS.length) % PLANETS.length].nameBg}
      </button>

      <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 10, padding: '0 6px' }}>·</span>

      {/* Current — cyan with glow dot */}
      <span style={{ position: 'relative', padding: '0 12px', fontSize: 12, fontWeight: 600, color: '#3edae0', fontFamily: "'Outfit', system-ui, sans-serif", letterSpacing: '0.06em', textShadow: '0 0 8px rgba(62,218,224,0.3)' }}>
        {selectedPlanet.nameBg}
        <span style={{ position: 'absolute', bottom: -6, left: '50%', transform: 'translateX(-50%)', width: 3, height: 3, borderRadius: '50%', background: '#3edae0', boxShadow: '0 0 6px rgba(62,218,224,0.5)' }} />
      </span>

      <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 10, padding: '0 6px' }}>·</span>

      <button onClick={goNext} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', padding: '4px 14px', fontSize: 11, fontWeight: 500, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'color 200ms', whiteSpace: 'nowrap' }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
      >
        {PLANETS[((currentIndex + 1) % PLANETS.length + PLANETS.length) % PLANETS.length].nameBg} →
      </button>
    </div>
  );
}
