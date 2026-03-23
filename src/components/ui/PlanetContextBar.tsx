import { useCallback, useMemo } from 'react';
import { useAppStore } from '../../stores/useAppStore';
import { usePanelStore } from '../../stores/usePanelStore';
import { PLANETS } from '../../data/planets';
import { planetPositions } from '../../core/planetPositions';
import { getAllSystemsCached } from '../../data/exoplanetLoader';

/**
 * Context bar — thin glass bar at the bottom when orbiting a planet/exoplanet.
 *
 * ◄ Предишна │ ТЕКУЩА │ Следваща ►
 *
 * Works in both galaxy (solar system planets) and star-detail (exoplanets) scenes.
 */

interface ContextItem {
  name: string;
  label: string;
}

export function PlanetContextBar() {
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const selectedExoplanet = useAppStore((s) => s.selectedExoplanet);
  const activeScene = useAppStore((s) => s.activeScene);
  const isExoMode = !!selectedExoplanet;

  // Normalized item list — same shape for both solar system and exoplanets
  const { items, currentIndex } = useMemo(() => {
    if (isExoMode && activeScene.type === 'star-detail') {
      const cached = getAllSystemsCached();
      const system = cached?.find((s) => s.id === (activeScene as { systemId: string }).systemId);
      const planets = system?.planets ?? [];
      const mapped: ContextItem[] = planets.map((p) => ({ name: p.name, label: p.nameBg || p.name }));
      const idx = selectedExoplanet ? planets.findIndex((p) => p.name === selectedExoplanet.name) : -1;
      return { items: mapped, currentIndex: idx };
    }
    const mapped: ContextItem[] = PLANETS.map((p) => ({ name: p.name, label: p.nameBg }));
    const idx = selectedPlanet ? PLANETS.findIndex((p) => p.name === selectedPlanet.name) : -1;
    return { items: mapped, currentIndex: idx };
  }, [isExoMode, activeScene, selectedPlanet, selectedExoplanet]);

  const goTo = useCallback((index: number) => {
    if (items.length === 0) return;
    const wrapped = ((index % items.length) + items.length) % items.length;
    const store = useAppStore.getState();
    const ps = usePanelStore.getState();

    if (isExoMode && activeScene.type === 'star-detail') {
      const cached = getAllSystemsCached();
      const system = cached?.find((s) => s.id === (activeScene as { systemId: string }).systemId);
      const exo = system?.planets?.[wrapped];
      if (!exo) return;
      store.selectExoplanet(exo);
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: exo.nameBg || exo.name, type: 'planet', rgb: [62, 218, 224] });
      }
    } else {
      const planet = PLANETS[wrapped];
      store.selectPlanet(planet);
      store.setHighlightedObject({ type: 'planet', id: planet.name });
      const pos = planetPositions.get(planet.name);
      if (pos) store.setCameraTarget(pos.clone(), planet.radius);
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: planet.nameBg, type: 'planet', rgb: [62, 218, 224] });
      }
    }
  }, [isExoMode, activeScene, items.length]);

  if (items.length === 0 || currentIndex < 0) return null;

  const wrap = (i: number) => ((i % items.length) + items.length) % items.length;
  const currentLabel = items[currentIndex].label;
  const prevLabel = items.length > 1 ? items[wrap(currentIndex - 1)].label : null;
  const nextLabel = items.length > 1 ? items[wrap(currentIndex + 1)].label : null;

  return (
    <div
      data-ui-panel="planet-context"
      style={{
        position: 'fixed',
        bottom: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        height: 36,
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        zIndex: 50,
        pointerEvents: 'auto',
        padding: '0 6px',
        background: 'radial-gradient(ellipse at 50% 50%, rgba(8,12,20,0.6) 0%, rgba(8,12,20,0.0) 100%)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        border: 'none',
      }}
    >
      {prevLabel && (
        <button onClick={() => goTo(currentIndex - 1)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', padding: '4px 14px', fontSize: 11, fontWeight: 500, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'color 200ms', whiteSpace: 'nowrap' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
        >
          ← {prevLabel}
        </button>
      )}

      {prevLabel && <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 10, padding: '0 6px' }}>·</span>}

      <span style={{ position: 'relative', padding: '0 12px', fontSize: 12, fontWeight: 600, color: '#3edae0', fontFamily: "'Outfit', system-ui, sans-serif", letterSpacing: '0.06em', textShadow: '0 0 8px rgba(62,218,224,0.3)' }}>
        {currentLabel}
        <span style={{ position: 'absolute', bottom: -6, left: '50%', transform: 'translateX(-50%)', width: 3, height: 3, borderRadius: '50%', background: '#3edae0', boxShadow: '0 0 6px rgba(62,218,224,0.5)' }} />
      </span>

      {nextLabel && <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 10, padding: '0 6px' }}>·</span>}

      {nextLabel && (
        <button onClick={() => goTo(currentIndex + 1)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', padding: '4px 14px', fontSize: 11, fontWeight: 500, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'color 200ms', whiteSpace: 'nowrap' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
        >
          {nextLabel} →
        </button>
      )}
    </div>
  );
}
