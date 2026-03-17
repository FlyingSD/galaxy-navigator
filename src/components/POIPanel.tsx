import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { computeConstellationCenters } from '../data/constellationNames';
import { BRIGHT_STARS } from '../data/brightStars';
import { PLANETS } from '../data/planets';
import { HR_TO_SYSTEM } from '../data/starSystems';
import { loadAllSystems, getAllSystemsCached, type UnifiedSystem } from '../data/exoplanetLoader';
import { SPACECRAFT, getSpacecraftWorldPosition } from './Satellites';
import { flyToTarget } from '../core/flyTo';
import { PARSEC_TO_UNIT } from '../core/starPositions';
import { useAppStore } from '../stores/useAppStore';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

// Reverse map: system id → HR number (for finding galaxy 3D position)
const SYSTEM_TO_HR: Record<string, number> = {};
for (const [hr, sysId] of Object.entries(HR_TO_SYSTEM)) {
  SYSTEM_TO_HR[sysId] = Number(hr);
}

// Lookup: find a BRIGHT_STAR position by HR number
const HR_TO_POS: Record<number, [number, number, number]> = {};
for (const star of BRIGHT_STARS) {
  HR_TO_POS[star.hr] = star.position;
}

/** Compute a fly-to position for a star system in galaxy space.
 *  Uses real RA/Dec + distance from NASA data.
 *  Falls back to BRIGHT_STARS for curated systems without RA/Dec.
 *  Coordinate conversion matches starPositions.ts (HYG equatorial → Three.js). */
function systemGalaxyPosition(sys: UnifiedSystem): [number, number, number] | null {
  if (sys.ra != null && sys.dec != null && sys.distance != null && sys.distance > 0) {
    // Convert RA (degrees) + Dec (degrees) + distance (parsecs) → equatorial xyz
    const raRad = (sys.ra * Math.PI) / 180;
    const decRad = (sys.dec * Math.PI) / 180;
    const cosDec = Math.cos(decRad);

    // Equatorial xyz (same convention as HYG: x→RA=0h, y→RA=6h, z→NCP)
    const hx = sys.distance * cosDec * Math.cos(raRad);
    const hy = sys.distance * cosDec * Math.sin(raRad);
    const hz = sys.distance * Math.sin(decRad);

    // Direct scale — no log compression (matches starPositions.ts PARSEC_TO_UNIT)
    // Remap HYG → Three.js (same as starPositions.ts)
    const x = hy * PARSEC_TO_UNIT; // HYG y → Three.js x
    const y = hz * PARSEC_TO_UNIT; // HYG z → Three.js y
    const z = hx * PARSEC_TO_UNIT; // HYG x → Three.js z
    return [x, y, z];
  }

  // Fallback: curated systems with HR number → BRIGHT_STARS position
  const hr = SYSTEM_TO_HR[sys.id];
  if (hr && HR_TO_POS[hr]) {
    return HR_TO_POS[hr];
  }

  return null;
}

type Tab = 'constellations' | 'stars' | 'systems' | 'planets' | 'spacecraft';
type SystemFilter = 'all' | 'habitable' | 'multi' | 'nearby';

const MAX_VISIBLE = 50; // max items shown in list (performance)

export function POIPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('constellations');
  const [search, setSearch] = useState('');
  const [systemFilter, setSystemFilter] = useState<SystemFilter>('all');
  const [systems, setSystems] = useState<UnifiedSystem[]>([]);
  const loadingRef = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const constellations = useMemo(() => computeConstellationCenters(), []);

  // Load exoplanet data when systems tab is first opened
  useEffect(() => {
    if (tab !== 'systems' || systems.length > 0 || loadingRef.current) return;

    const cached = getAllSystemsCached();
    if (cached) {
      queueMicrotask(() => setSystems(cached));
      return;
    }

    loadingRef.current = true;
    void loadAllSystems().then((data) => {
      setSystems(data);
      loadingRef.current = false;
    });
  }, [tab, systems.length]);

  // Focus search on tab change
  useEffect(() => {
    if (open && searchRef.current) {
      searchRef.current.focus();
    }
  }, [open, tab]);

  // Filter systems by search + category
  const filteredSystems = useMemo(() => {
    let result = systems;

    // Apply category filter
    switch (systemFilter) {
      case 'habitable':
        result = result.filter((s) => s.hasHabitable);
        break;
      case 'multi':
        result = result.filter((s) => s.planetCount >= 3);
        break;
      case 'nearby':
        result = result.filter((s) => s.distance !== null && s.distance < 30);
        break;
    }

    // Apply text search
    if (search.length >= 2) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) => s.name.toLowerCase().includes(q) || s.nameBg?.toLowerCase().includes(q),
      );
    }

    return result.slice(0, MAX_VISIBLE);
  }, [systems, search, systemFilter]);

  // Filter other tabs by search
  const filteredConstellations = useMemo(() => {
    if (search.length < 2) return constellations;
    const q = search.toLowerCase();
    return constellations.filter((c) => c.nameBg.toLowerCase().includes(q));
  }, [constellations, search]);

  const filteredStars = useMemo(() => {
    if (search.length < 2) return BRIGHT_STARS;
    const q = search.toLowerCase();
    return BRIGHT_STARS.filter(
      (s) => s.nameBg.toLowerCase().includes(q) || s.name.toLowerCase().includes(q),
    );
  }, [search]);

  const handleConstellationClick = useCallback((center: [number, number, number], abbr: string) => {
    const store = useAppStore.getState();

    // Already viewing this constellation detail → just close panel
    if (store.viewingConstellation === abbr) {
      setOpen(false);
      return;
    }

    // Currently in a detail view (constellation or star) → return to galaxy first, then fly
    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    // Fly toward constellation with mid-flight swap
    _pos.set(center[0] * 0.55, center[1] * 0.55, center[2] * 0.55);
    _lookAt.set(center[0], center[1], center[2]);
    flyToTarget({
      position: _pos.clone(),
      lookAt: _lookAt.clone(),
      label: '',
      constellationAbbr: abbr,
    });
    setOpen(false);
    setSearch('');
  }, []);

  const handleStarClick = useCallback((position: [number, number, number], hr: number) => {
    const store = useAppStore.getState();
    const systemId = HR_TO_SYSTEM[hr];

    // Return to galaxy first if in a detail view
    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    _pos.set(position[0], position[1], position[2]);
    const starPos = _pos.clone();
    const offset = starPos.clone().normalize().multiplyScalar(-40);

    flyToTarget({
      position: starPos.clone().add(offset),
      lookAt: starPos,
      label: '',
      systemId: systemId ?? undefined,
      galaxyPosition: position,
    });

    setOpen(false);
    setSearch('');
  }, []);

  const handleSystemClick = useCallback((system: UnifiedSystem) => {
    const store = useAppStore.getState();
    const galaxyPos = systemGalaxyPosition(system);

    // Return to galaxy first if in a detail view
    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    if (galaxyPos) {
      _pos.set(galaxyPos[0], galaxyPos[1], galaxyPos[2]);
      const starPos = _pos.clone();
      const offset = starPos.clone().normalize().multiplyScalar(-40);

      flyToTarget({
        position: starPos.clone().add(offset),
        lookAt: starPos,
        label: system.nameBg ?? system.name,
        systemId: system.id,
        galaxyPosition: galaxyPos,
      });
    } else {
      // No position available — warp effect + direct swap
      store.setSceneFading(true);
      setTimeout(() => {
        useAppStore.getState().swapToStarSystem(system.id, [0, 0, 0]);
      }, 500);
    }

    setOpen(false);
    setSearch('');
  }, []);

  const handlePlanetClick = useCallback((planetName: string) => {
    const store = useAppStore.getState();

    // Return to galaxy first if in a detail view
    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    const planet = PLANETS.find((p) => p.name === planetName);
    if (planet) {
      useAppStore.getState().selectPlanet(planet);
    }
    setOpen(false);
    setSearch('');
  }, []);

  const handleSpacecraftClick = useCallback((index: number) => {
    const store = useAppStore.getState();
    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    const sc = SPACECRAFT[index];
    // Get current position using R3F clock (approximate with performance.now)
    const elapsed = performance.now() / 1000;
    const pos = getSpacecraftWorldPosition(sc, elapsed);
    store.selectPlanet(null);
    store.setCameraTarget(pos.clone(), 0.07);
    setOpen(false);
    setSearch('');
  }, []);

  const handleSunClick = useCallback(() => {
    _pos.set(0, 5, 20);
    flyToTarget({
      position: _pos.clone(),
      label: 'Слънце',
    });
    setOpen(false);
    setSearch('');
  }, []);

  const cameraFar = useAppStore((s) => s.cameraFar);
  const setCameraFar = useAppStore((s) => s.setCameraFar);

  return (
    <div className="absolute bottom-6 right-6 z-10">
      {/* Toggle button + far slider */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-white/10 backdrop-blur border border-white/20 rounded-lg">
          <span className="text-[10px] text-white/40 whitespace-nowrap">Видимост</span>
          <input
            type="range"
            min={1000}
            max={200000}
            step={1000}
            value={cameraFar}
            onChange={(e) => setCameraFar(Number(e.target.value))}
            className="w-20 h-1 accent-blue-400 cursor-pointer"
          />
          <span className="text-[10px] text-white/50 w-10 text-right">{(cameraFar / 1000).toFixed(0)}K</span>
        </div>
        <button
          onClick={() => setOpen(!open)}
          className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 rounded-lg text-sm text-white/80 transition-colors cursor-pointer"
        >
          {open ? 'Затвори' : 'Навигация'}
        </button>
      </div>

      {/* Panel */}
      {open && (
        <div className="absolute bottom-12 right-0 w-80 max-h-[32rem] bg-black/85 backdrop-blur-xl border border-white/15 rounded-xl overflow-hidden animate-slide-in">
          {/* Search bar */}
          <div className="p-2 border-b border-white/10">
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Търси..."
              className="w-full px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs text-white/90 placeholder:text-white/30 outline-none focus:border-blue-400/50"
            />
          </div>

          {/* Tabs */}
          <div className="flex border-b border-white/10">
            <TabButton active={tab === 'constellations'} onClick={() => setTab('constellations')}>
              Съзвездия
            </TabButton>
            <TabButton active={tab === 'stars'} onClick={() => setTab('stars')}>
              Звезди
            </TabButton>
            <TabButton active={tab === 'systems'} onClick={() => setTab('systems')}>
              Системи
            </TabButton>
            <TabButton active={tab === 'planets'} onClick={() => setTab('planets')}>
              Планети
            </TabButton>
            <TabButton active={tab === 'spacecraft'} onClick={() => setTab('spacecraft')}>
              Сонди
            </TabButton>
          </div>

          {/* Content */}
          <div className="overflow-y-auto max-h-80 p-2">
            {tab === 'constellations' && (
              <div className="grid grid-cols-2 gap-1">
                {filteredConstellations.map((c) => (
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
                {filteredStars.map((star) => (
                  <button
                    key={star.name}
                    onClick={() => handleStarClick(star.position, star.hr)}
                    className="w-full text-left px-2 py-1.5 text-xs text-white/70 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer flex justify-between"
                  >
                    <span>{star.nameBg}</span>
                    <span className="text-white/30">m{star.magnitude.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'systems' && (
              <>
                {/* Filter chips */}
                <div className="flex gap-1 mb-2 flex-wrap">
                  <FilterChip
                    active={systemFilter === 'all'}
                    onClick={() => setSystemFilter('all')}
                  >
                    Всички
                  </FilterChip>
                  <FilterChip
                    active={systemFilter === 'habitable'}
                    onClick={() => setSystemFilter('habitable')}
                  >
                    Обитаеми
                  </FilterChip>
                  <FilterChip
                    active={systemFilter === 'multi'}
                    onClick={() => setSystemFilter('multi')}
                  >
                    3+ планети
                  </FilterChip>
                  <FilterChip
                    active={systemFilter === 'nearby'}
                    onClick={() => setSystemFilter('nearby')}
                  >
                    Близки (&lt;100 св.г.)
                  </FilterChip>
                </div>

                {systems.length === 0 && (
                  <div className="text-center text-white/40 text-xs py-4">
                    Зареждане на {'>'}6000 системи от NASA...
                  </div>
                )}

                {systems.length > 0 && (
                  <SystemsList
                    systems={filteredSystems}
                    total={systems.length}
                    onSelect={handleSystemClick}
                  />
                )}
              </>
            )}

            {tab === 'spacecraft' && (
              <div className="space-y-0.5">
                {SPACECRAFT.map((sc, i) => (
                  <button
                    key={sc.nameBg}
                    onClick={() => handleSpacecraftClick(i)}
                    className="w-full text-left px-2 py-1.5 text-xs text-white/70 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer flex justify-between"
                  >
                    <span>{sc.nameBg}</span>
                    <span className="text-white/30 text-[10px]">{sc.parentBody === 'Sun' ? 'Слънце' : sc.parentBody}</span>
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
                <button
                  onClick={() => {
                    // Sgr A* at galactic center: RA≈17h45m, Dec≈-29°, dist≈8178 pc
                    const d = Math.log10(8178 + 1) * 800;
                    const ra = (17.76 / 24) * Math.PI * 2;
                    const dec = (-29 / 180) * Math.PI;
                    const pos: [number, number, number] = [
                      d * Math.cos(dec) * Math.cos(ra),
                      d * Math.sin(dec),
                      d * Math.cos(dec) * Math.sin(ra),
                    ];
                    useAppStore.getState().swapToStarSystem('sagittarius-a', pos);
                    setOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 text-xs text-purple-400/80 hover:text-purple-300 hover:bg-white/10 rounded transition-colors cursor-pointer"
                >
                  ★ Стрелец А* (черна дупка)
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

function SystemsList({
  systems,
  total,
  onSelect,
}: {
  systems: UnifiedSystem[];
  total: number;
  onSelect: (sys: UnifiedSystem) => void;
}) {
  // Split into groups
  const withPlanets = systems.filter((s) => s.planetCount > 0);
  const starsOnly = systems.filter((s) => s.planetCount === 0);

  return (
    <>
      <div className="text-white/30 text-[10px] px-2 mb-1">
        {systems.length === MAX_VISIBLE
          ? `Първите ${MAX_VISIBLE} от ${total}`
          : `${systems.length} резултата`}
      </div>

      {/* Systems WITH planets */}
      {withPlanets.length > 0 && (
        <>
          <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-emerald-400/70 uppercase tracking-wider">
            С екзопланети ({withPlanets.length})
          </div>
          <div className="space-y-0.5 mb-2">
            {withPlanets.map((sys) => (
              <SystemRow key={sys.id} system={sys} onSelect={onSelect} />
            ))}
          </div>
        </>
      )}

      {/* Stars only — no planets */}
      {starsOnly.length > 0 && (
        <>
          <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-amber-400/60 uppercase tracking-wider">
            Звезди без планети ({starsOnly.length})
          </div>
          <div className="space-y-0.5">
            {starsOnly.map((sys) => (
              <SystemRow key={sys.id} system={sys} onSelect={onSelect} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

function SystemRow({
  system: sys,
  onSelect,
}: {
  system: UnifiedSystem;
  onSelect: (sys: UnifiedSystem) => void;
}) {
  const hasPlanets = sys.planetCount > 0;

  return (
    <button
      onClick={() => onSelect(sys)}
      className="w-full text-left px-2 py-1.5 text-xs hover:bg-white/10 rounded transition-colors cursor-pointer group"
    >
      <div className="flex justify-between items-center">
        <span
          className={
            sys.source === 'curated' || sys.source === 'merged'
              ? 'text-blue-300/90'
              : hasPlanets
                ? 'text-white/80 group-hover:text-white'
                : 'text-white/50 group-hover:text-white/70'
          }
        >
          {sys.nameBg ?? sys.name}
        </span>
        <span className="flex items-center gap-1">
          {hasPlanets && (
            <span className="text-emerald-400/60 text-[10px]">
              {sys.planetCount} {sys.planetCount === 1 ? 'планета' : 'планети'}
            </span>
          )}
          {sys.hasHabitable && (
            <span className="text-blue-400/70 text-[10px]" title="Има обитаеми кандидати">
              *
            </span>
          )}
          {!hasPlanets && sys.stars.length > 1 && (
            <span className="text-amber-400/40 text-[10px]">{sys.stars.length} звезди</span>
          )}
        </span>
      </div>
      <div className="text-white/25 text-[10px] mt-0.5">
        {sys.distanceLy !== null ? `${sys.distanceLy.toFixed(1)} св.г.` : ''}
        {sys.stars[0]?.type ? ` · ${sys.stars[0].type}` : ''}
        {hasPlanets && sys.planets.some((p) => p.habitable) && ' · обитаема зона'}
      </div>
    </button>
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
      className={`flex-1 px-2 py-2 text-[11px] transition-colors cursor-pointer ${
        active
          ? 'text-white bg-white/10 border-b-2 border-blue-400'
          : 'text-white/50 hover:text-white/70'
      }`}
    >
      {children}
    </button>
  );
}

function FilterChip({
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
      className={`px-2 py-0.5 text-[10px] rounded-full border transition-colors cursor-pointer ${
        active
          ? 'bg-blue-500/30 border-blue-400/50 text-blue-200'
          : 'bg-white/5 border-white/10 text-white/40 hover:text-white/60'
      }`}
    >
      {children}
    </button>
  );
}
