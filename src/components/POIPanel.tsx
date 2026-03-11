import { useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { computeConstellationCenters } from '../data/constellationNames';
import { BRIGHT_STARS } from '../data/brightStars';
import { PLANETS } from '../data/planets';
import { flyToTarget } from '../core/flyTo';
import { useAppStore } from '../stores/useAppStore';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

type Tab = 'constellations' | 'stars' | 'planets';

export function POIPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('constellations');

  const constellations = useMemo(() => computeConstellationCenters(), []);

  const handleConstellationClick = useCallback((center: [number, number, number], abbr: string) => {
    _pos.set(center[0] * 0.25, center[1] * 0.25, center[2] * 0.25);
    _lookAt.set(center[0], center[1], center[2]);
    flyToTarget({
      position: _pos.clone(),
      lookAt: _lookAt.clone(),
      label: '',
      constellationAbbr: abbr,
    });
    setOpen(false);
  }, []);

  const handleStarClick = useCallback((position: [number, number, number]) => {
    _pos.set(position[0], position[1], position[2]);
    flyToTarget({
      position: _pos.clone(),
      label: '',
    });
    setOpen(false);
  }, []);

  const handlePlanetClick = useCallback((planetName: string) => {
    const planet = PLANETS.find((p) => p.name === planetName);
    if (planet) {
      useAppStore.getState().selectPlanet(planet);
    }
    setOpen(false);
  }, []);

  const handleSunClick = useCallback(() => {
    // Fly to origin (Sun position)
    _pos.set(0, 5, 20);
    flyToTarget({
      position: _pos.clone(),
      label: 'Слънце',
    });
    setOpen(false);
  }, []);

  return (
    <div className="absolute bottom-6 right-6 z-10">
      {/* Toggle button */}
      <button
        onClick={() => setOpen(!open)}
        className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 rounded-lg text-sm text-white/80 transition-colors cursor-pointer"
      >
        {open ? 'Затвори' : 'Навигация'}
      </button>

      {/* Panel */}
      {open && (
        <div className="absolute bottom-12 right-0 w-72 max-h-96 bg-black/85 backdrop-blur-xl border border-white/15 rounded-xl overflow-hidden animate-slide-in">
          {/* Tabs */}
          <div className="flex border-b border-white/10">
            <TabButton active={tab === 'constellations'} onClick={() => setTab('constellations')}>
              Съзвездия
            </TabButton>
            <TabButton active={tab === 'stars'} onClick={() => setTab('stars')}>
              Звезди
            </TabButton>
            <TabButton active={tab === 'planets'} onClick={() => setTab('planets')}>
              Планети
            </TabButton>
          </div>

          {/* Content */}
          <div className="overflow-y-auto max-h-72 p-2">
            {tab === 'constellations' && (
              <div className="grid grid-cols-2 gap-1">
                {constellations.map((c) => (
                  <button
                    key={c.abbr}
                    onClick={() => handleConstellationClick(c.center, c.abbr)}
                    className="text-left px-2 py-1.5 text-xs text-white/70 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                  >
                    {c.nameBg}
                  </button>
                ))}
              </div>
            )}

            {tab === 'stars' && (
              <div className="space-y-0.5">
                {BRIGHT_STARS.map((star) => (
                  <button
                    key={star.name}
                    onClick={() => handleStarClick(star.position)}
                    className="w-full text-left px-2 py-1.5 text-xs text-white/70 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer flex justify-between"
                  >
                    <span>{star.nameBg}</span>
                    <span className="text-white/30">m{star.magnitude.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'planets' && (
              <div className="space-y-0.5">
                <button
                  onClick={handleSunClick}
                  className="w-full text-left px-2 py-1.5 text-xs text-yellow-400/80 hover:text-yellow-300 hover:bg-white/10 rounded transition-colors cursor-pointer"
                >
                  Слънце
                </button>
                {PLANETS.map((planet) => (
                  <button
                    key={planet.name}
                    onClick={() => handlePlanetClick(planet.name)}
                    className="w-full text-left px-2 py-1.5 text-xs text-white/70 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                  >
                    {planet.nameBg}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 px-3 py-2 text-xs transition-colors cursor-pointer ${
        active
          ? 'text-white bg-white/10 border-b-2 border-blue-400'
          : 'text-white/50 hover:text-white/70'
      }`}
    >
      {children}
    </button>
  );
}
