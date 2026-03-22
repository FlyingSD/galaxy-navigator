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
      className="glass"
      style={{
        position: 'fixed',
        bottom: 0,
        left: '50%',
        transform: 'translateX(-50%)',
        height: 40,
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        zIndex: 15,
        padding: '0 4px',
        borderBottom: 'none',
        borderRadius: '6px 6px 0 0',
        minWidth: 320,
        maxWidth: 480,
      }}
    >
      {/* Previous */}
      <button
        onClick={goPrev}
        className="planet-ctx-btn"
        style={{
          background: 'none',
          border: 'none',
          color: 'rgba(255,255,255,0.5)',
          cursor: 'pointer',
          padding: '4px 12px',
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.04em',
          transition: 'color 200ms',
          whiteSpace: 'nowrap',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
      >
        ◄ {PLANETS[((currentIndex - 1) % PLANETS.length + PLANETS.length) % PLANETS.length].nameBg}
      </button>

      {/* Divider */}
      <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.08)' }} />

      {/* Current planet name */}
      <span
        className="hud-title"
        style={{
          padding: '0 16px',
          textAlign: 'center',
          flex: 1,
          fontSize: 12,
          letterSpacing: '0.1em',
        }}
      >
        {selectedPlanet.nameBg}
      </span>

      {/* Divider */}
      <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.08)' }} />

      {/* Next */}
      <button
        onClick={goNext}
        className="planet-ctx-btn"
        style={{
          background: 'none',
          border: 'none',
          color: 'rgba(255,255,255,0.5)',
          cursor: 'pointer',
          padding: '4px 12px',
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.04em',
          transition: 'color 200ms',
          whiteSpace: 'nowrap',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.85)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
      >
        {PLANETS[((currentIndex + 1) % PLANETS.length + PLANETS.length) % PLANETS.length].nameBg} ►
      </button>
    </div>
  );
}
