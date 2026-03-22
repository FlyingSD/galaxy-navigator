import { useState, useCallback, useEffect, useRef, useMemo, type CSSProperties } from 'react';
import * as THREE from 'three';
import { AnimatePresence } from 'framer-motion';
import { HoverLabel, AnimatedDashedLine, RotatingCloseButton } from './HudAnimations';
import { NavigationSelector, type NavigationTarget } from './NavigationSelector';
import { usePanelStore, type SelectedObject, type PanelState } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { resolveStarName } from '../../core/displayNames';
import { PLANETS } from '../../data/planets';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { NEBULAE } from '../../data/nebulae';
import { ConstellationsContent, DeepSpaceContent } from './MainHUDContent';
import { MissionsContent, MISSIONS } from './MissionsContent';
import { ItemOverlay, type OverlayRow } from './ItemOverlay';
import { planetPositions } from '../../core/planetPositions';
import { getCosmicObjectsByCategory, type EducationalEntry } from '../../data/contentAccess';

export type Category = 'solar-system' | 'constellations' | 'deep-space' | 'missions';

interface CategoryDef { id: Category; label: string; icon: string; rgb: [number, number, number]; }

function useBreadcrumb(): string[] {
  const focused = useAppStore((s) => s.focusedConstellation);
  const viewing = useAppStore((s) => s.viewingConstellation);
  const star = useAppStore((s) => s.viewingStar);
  const spacecraft = useAppStore((s) => s.viewingSpacecraft);

  const parts: string[] = ['Млечен път'];
  const abbr = viewing ?? focused;
  if (abbr) parts.push(CONSTELLATION_NAMES_BG[abbr] ?? abbr);
  if (star) parts.push(resolveStarName(star));
  if (spacecraft) parts.push(spacecraft);
  return parts;
}

const CATEGORIES: CategoryDef[] = [
  { id: 'solar-system',   label: 'Слънчева система', icon: '☉', rgb: [62, 218, 224] },
  { id: 'constellations', label: 'Съзвездия',        icon: '⟡', rgb: [232, 168, 64] },
  { id: 'deep-space',     label: 'Дълбок космос',    icon: '✦', rgb: [224, 96, 85] },
  { id: 'missions',       label: 'Мисии',             icon: '△', rgb: [74, 222, 128] },
];

function catColorVars(rgb: [number, number, number]): CSSProperties {
  return { '--cat-r': String(rgb[0]), '--cat-g': String(rgb[1]), '--cat-b': String(rgb[2]), '--cat-color': `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` } as CSSProperties;
}

function OrganicBeam() {
  const beamRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = beamRef.current;
    if (!el) return;
    let frameId: number;
    let position = -10;
    let speed = 0;
    let targetSpeed = 0;
    let opacity = 0;
    let nextRunAt = 0;
    let running = false;
    const tick = (now: number) => {
      if (!running) {
        if (now > nextRunAt) { running = true; position = -10; targetSpeed = 8 + Math.random() * 10; speed = targetSpeed; opacity = 0.4 + Math.random() * 0.4; }
      } else {
        speed += (targetSpeed - speed) * 0.02;
        position += speed * (1 / 60);
        let o = opacity;
        if (position < 5) o *= position / 5;
        else if (position > 85) o *= (100 - position) / 15;
        el.style.top = `${position}%`;
        el.style.opacity = String(Math.max(0, o));
        if (position > 110) { running = false; nextRunAt = now + 4000 + Math.random() * 8000; }
      }
      frameId = requestAnimationFrame(tick);
    };
    nextRunAt = performance.now() + 1000 + Math.random() * 2000;
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);
  return <div ref={beamRef} style={{ position: 'absolute', top: '-10%', left: 0, width: '100%', height: '6%', opacity: 0, background: 'linear-gradient(to bottom, transparent 0%, rgba(255,255,255,0.35) 25%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0.35) 75%, transparent 100%)', filter: 'blur(0.5px)', willChange: 'top, opacity' }} />;
}

const PLANET_MISSIONS: Record<string, string[]> = {
  Mercury: ['MESSENGER', 'BepiColombo'],
  Venus: ['Venera', 'Magellan', 'Akatsuki'],
  Earth: ['Apollo', 'ISS', 'JWST', 'Hubble'],
  Mars: ['Curiosity', 'Perseverance', 'Ingenuity', 'InSight', 'Maven'],
  Jupiter: ['Juno', 'Galileo', 'Voyager 1/2', 'Europa Clipper'],
  Saturn: ['Cassini-Huygens', 'Voyager 1/2'],
  Uranus: ['Voyager 2'],
  Neptune: ['Voyager 2'],
};

export function MainHUD() {
  const atlasState: PanelState = usePanelStore((s) => s.panels.atlas);
  const [activeCategory, setActiveCategory] = useState<Category>('solar-system');
  const [search, setSearch] = useState('');
  const [selectedItemLabel, setSelectedItemLabel] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const breadcrumb = useBreadcrumb();
  const handleCategory = useCallback((id: Category) => { setActiveCategory(id); setSelectedItemLabel(null); setSearch(''); }, []);

  const handleItemDetail = useCallback((label: string, _type: SelectedObject['type'] = 'planet') => {
    const catDef = CATEGORIES.find((c) => c.id === activeCategory);
    const rgb = catDef?.rgb ?? [62, 218, 224] as [number, number, number];
    setSelectedItemLabel(label);
    usePanelStore.getState().selectObject({ label, type: _type, rgb });
  }, [activeCategory]);

  // Bidirectional sync: 3D planet click -> auto-switch to solar-system category
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  useEffect(() => {
    if (selectedPlanet && atlasState === 'open') {
      setActiveCategory('solar-system');
    }
  }, [selectedPlanet, atlasState]);

  // Keyboard: left/right arrow keys cycle categories
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveCategory((prev) => {
          const idx = CATEGORIES.findIndex((c) => c.id === prev);
          const next = e.key === 'ArrowRight' ? (idx + 1) % CATEGORIES.length : (idx - 1 + CATEGORIES.length) % CATEGORIES.length;
          return CATEGORIES[next].id;
        });
        setSelectedItemLabel(null);
      }
    };
    el.addEventListener('keydown', handleKeyDown);
    return () => el.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Category item counts
  const categoryCounts = useMemo<Record<Category, number>>(() => ({
    'solar-system': PLANETS.length,
    'constellations': Object.keys(CONSTELLATION_NAMES_BG).length,
    'deep-space': NEBULAE.length,
    'missions': MISSIONS.length,
  }), []);

  const activeDef = CATEGORIES.find((c) => c.id === activeCategory)!;
  const colorVars = catColorVars(activeDef.rgb);

  // Pulse effect on minimized category icon when 3D planet clicked (hooks must be before early returns)
  const pulseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selectedPlanet && atlasState === 'minimized' && pulseRef.current) {
      const el = pulseRef.current;
      el.animate([
        { boxShadow: '0 0 0 rgba(62,218,224,0)' },
        { boxShadow: '0 0 18px rgba(62,218,224,0.5)' },
        { boxShadow: '0 0 0 rgba(62,218,224,0)' },
        { boxShadow: '0 0 18px rgba(62,218,224,0.5)' },
        { boxShadow: '0 0 0 rgba(62,218,224,0)' },
      ], { duration: 1000, easing: 'ease-in-out' });
    }
  }, [selectedPlanet, atlasState]);

  if (atlasState === 'hidden') return null;

  if (atlasState === 'minimized') {
    return (
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, zIndex: 30, width: 46, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 14, gap: 4, pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.04)', backdropFilter: 'blur(8px)', borderRight: '1px solid rgba(255, 255, 255, 0.06)' }}>
        <button onClick={() => usePanelStore.getState().open('atlas')} style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, borderRadius: 3, background: 'none', border: 'none', color: '#888', cursor: 'pointer', transition: 'color 0.15s', marginBottom: 8 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ddd'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; }} title="Отвори панел">{'☰'}</button>
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
          return <button ref={cat.id === 'solar-system' ? pulseRef : undefined} key={cat.id} onClick={() => { usePanelStore.getState().open('atlas'); setActiveCategory(cat.id); }} style={{ width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, borderRadius: 4, background: isActive ? `rgba(${r},${g},${b},0.1)` : 'none', border: 'none', color: isActive ? `rgb(${r},${g},${b})` : '#666', cursor: 'pointer', transition: 'all 0.2s', boxShadow: isActive ? `0 0 12px rgba(${r},${g},${b},0.2)` : 'none' }} onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = '#aaa'; }} onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = '#666'; }} title={cat.label}>{cat.icon}</button>;
        })}
      </div>
    );
  }

  return (
    <div ref={panelRef} tabIndex={-1} className="hud-slide-left" style={{ ...colorVars, position: 'absolute', top: 0, left: 0, bottom: 0, width: '30vw', minWidth: 340, maxWidth: 560, zIndex: 30, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.07)', backdropFilter: 'blur(8px) saturate(1.2)', WebkitBackdropFilter: 'blur(8px) saturate(1.2)', border: '0.5px solid rgba(255, 255, 255, 0.06)', borderRadius: 3, color: '#e0e0e0', boxShadow: 'inset 0 0 30px rgba(0,0,0,0.15), 0 0 40px rgba(0,0,0,0.3), 0 8px 32px rgba(0,0,0,0.2)', outline: 'none' }}>
      <div style={{ position: 'absolute', top: 0, right: 0, width: 2, height: '100%', zIndex: 3, pointerEvents: 'none', overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}><OrganicBeam /></div>
      <div style={{ padding: '14px 16px 12px', flexShrink: 0 }}>
        {/* Row 1: hamburger + title + close */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => usePanelStore.getState().minimize('atlas')} style={{ background: 'none', border: 'none', color: '#888', fontSize: 18, cursor: 'pointer', padding: 0, lineHeight: 1, transition: 'color 0.15s', flexShrink: 0 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ddd'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; }} title="Затвори панел">☰</button>
            <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.1em', color: '#eee' }}>STELLAR ATLAS</span>
          </div>
          <RotatingCloseButton onClick={() => usePanelStore.getState().minimize('atlas')} size={13} />
        </div>
        {/* Row 2: breadcrumb path — clickable */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 0, overflow: 'hidden', marginTop: 8, marginLeft: 28 }}>
          {breadcrumb.map((seg, i) => {
            const isLast = i === breadcrumb.length - 1;
            const canClick = !isLast && breadcrumb.length > 1;
            return (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                {i > 0 && <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: 9, margin: '0 6px', userSelect: 'none' }}>›</span>}
                {canClick ? (
                  <button
                    onClick={() => useAppStore.getState().swapToGalaxy()}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 10, fontWeight: 500, letterSpacing: '0.05em', color: 'rgba(255,255,255,0.35)', textTransform: 'uppercase', transition: 'color 0.15s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#e8e8ed'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
                  >{seg}</button>
                ) : (
                  <span style={{ fontSize: 10, fontWeight: isLast ? 600 : 500, letterSpacing: '0.05em', color: isLast ? '#e8e8ed' : 'rgba(255,255,255,0.35)', textTransform: 'uppercase' }}>{seg}</span>
                )}
              </span>
            );
          })}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, padding: '0 16px 16px', flexShrink: 0 }}>
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const btnVars = catColorVars(cat.rgb);
          const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
          const count = categoryCounts[cat.id];
          return <button key={cat.id} onClick={() => handleCategory(cat.id)} style={{ ...btnVars, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '11px 6px 9px', borderRadius: '5px 5px 0 0', cursor: 'pointer', transition: 'all 0.3s ease', fontSize: 13, fontWeight: 600, letterSpacing: '0.02em', textAlign: 'center', lineHeight: 1.3, position: 'relative', border: isActive ? `1px solid rgba(${r},${g},${b},0.15)` : '1px solid rgba(255,255,255,0.02)', borderBottom: isActive ? `2px solid rgb(${r},${g},${b})` : '2px solid transparent', background: isActive ? `radial-gradient(ellipse at 50% 60%, rgba(${r},${g},${b},0.06) 0%, rgba(${r},${g},${b},0.12) 70%, rgba(${r},${g},${b},0.18) 100%)` : 'rgba(255,255,255,0.02)', color: isActive ? `rgb(${r},${g},${b})` : 'rgba(255,255,255,0.45)', boxShadow: isActive ? `inset 0 0 30px rgba(${r},${g},${b},0.25), inset 0 0 12px rgba(${r},${g},${b},0.18), inset 0 0 4px rgba(${r},${g},${b},0.1), 0 0 40px rgba(${r},${g},${b},0.35), 0 0 18px rgba(${r},${g},${b},0.25), 0 0 6px rgba(${r},${g},${b},0.4), 0 2px 8px rgba(0,0,0,0.3)` : 'inset 0 1px 2px rgba(0,0,0,0.15)', overflow: 'visible' }}>
            {cat.label}
            <span style={{ position: 'absolute', top: 4, right: 5, fontSize: 8, fontWeight: 500, letterSpacing: '0.04em', color: isActive ? `rgba(${r},${g},${b},0.6)` : 'rgba(255,255,255,0.2)' }}>{count}</span>
          </button>;
        })}
      </div>
      <div style={{ padding: '0 16px 14px', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', left: 30, top: 10, color: 'rgba(255,255,255,0.2)', fontSize: 14, pointerEvents: 'none' }}>⌕</span>
        <input type="text" placeholder="Търси навсякъде..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: '100%', padding: '10px 14px 10px 38px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 5, fontSize: 13, color: '#ddd', outline: 'none' }} />
      </div>
      <div style={{ padding: '0 16px', flexShrink: 0 }}>
        <AnimatedDashedLine color={`rgb(${activeDef.rgb[0]},${activeDef.rgb[1]},${activeDef.rgb[2]})`} opacity={0.3} speed={1.5} />
      </div>
      <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
        {activeCategory === 'solar-system' && <SolarSystemContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} selectedLabel={selectedItemLabel} />}
        {activeCategory === 'constellations' && <ConstellationsContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
        {activeCategory === 'deep-space' && <DeepSpaceContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
        {activeCategory === 'missions' && <MissionsContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
      </div>
    </div>
  );
}

function PlanetOverlay({ planet, onBack, onDetail, rgb }: { planet: typeof PLANETS[number]; onBack: () => void; onDetail: (label: string, type?: SelectedObject['type']) => void; rgb: [number, number, number] }) {
  const missions = PLANET_MISSIONS[planet.name] ?? [];
  const rows: OverlayRow[] = [
    { label: `Спътници (${planet.info.moons})`, detail: planet.info.moons > 0 ? planet.moons.slice(0, 3).map((m) => m.nameBg).join(', ') + (planet.moons.length > 3 ? '...' : '') : 'Няма известни' },
    { label: 'Атмосфера', detail: planet.info.type },
    { label: `Мисии (${missions.length})`, detail: missions.length > 0 ? missions.slice(0, 3).join(', ') + (missions.length > 3 ? '...' : '') : 'Няма данни' },
    { label: 'Сравнение със Земята', detail: planet.info.temperature },
  ];
  return <ItemOverlay title={planet.nameBg} rows={rows} onBack={onBack} onMore={() => onDetail(planet.nameBg)} rgb={rgb} />;
}

// Bulgarian display names for cosmic objects (id → nameBg)
const COSMIC_NAMES_BG: Record<string, string> = {
  // Asteroids
  ceres: 'Церес', vesta: 'Веста', pallas: 'Палада', eros: 'Ерос', bennu: 'Бену',
  ryugu: 'Рюгу', psyche: 'Психе', itokawa: 'Итокава', apophis: 'Апофис', oumuamua: 'Оумуамуа',
  // Comets
  halley: 'Халеева комета', 'hale-bopp': 'Хейл-Боп', neowise: 'NEOWISE',
  'churyumov-gerasimenko': '67P/Чурюмов-Герасименко', 'shoemaker-levy-9': 'Шумейкър-Леви 9',
  encke: 'Енке', borisov: '2I/Борисов', tsuchinshan: 'Цзъцзиньшан-ATLAS',
  // Belts & regions
  'asteroid-belt': 'Астероиден пояс', 'kuiper-belt': 'Пояс на Кайпер',
  'oort-cloud': 'Облак на Оорт', 'inner-solar-system': 'Вътрешна слънчева система',
  'scattered-disc': 'Разсеян диск',
  // Meteors
  'meteor-shower': 'Метеорен поток', perseids: 'Персеиди', leonids: 'Леониди',
  geminids: 'Джеминиди', 'eta-aquariids': 'Ета Акваридите', orionids: 'Ориониди',
  meteorite: 'Метеорит', bolide: 'Болид', 'chelyabinsk-meteor': 'Челябински метеор',
  // Dwarf planets
  pluto: 'Плутон', eris: 'Ерида', makemake: 'Макемаке', haumea: 'Хаумеа', sedna: 'Седна',
  // Notable moons
  io: 'Йо', europa: 'Европа', ganymede: 'Ганимед', callisto: 'Калисто',
  titan: 'Титан', enceladus: 'Енцелад', triton: 'Тритон', miranda: 'Миранда', moon: 'Луна',
};

type CosmicOverlayData = { id: string; entry: EducationalEntry; sectionTitle: string };

function SolarSystemContent({ search, onDetail, rgb, selectedLabel }: { search: string; onDetail: (label: string, type?: SelectedObject['type']) => void; rgb: [number, number, number]; selectedLabel: string | null }) {
  const [overlayPlanet, setOverlayPlanet] = useState<string | null>(null);
  const [cosmicOverlay, setCosmicOverlay] = useState<CosmicOverlayData | null>(null);
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const [asteroids, setAsteroids] = useState<Record<string, EducationalEntry>>({});
  const [comets, setComets] = useState<Record<string, EducationalEntry>>({});
  const [belts, setBelts] = useState<Record<string, EducationalEntry>>({});
  const [meteors, setMeteors] = useState<Record<string, EducationalEntry>>({});
  const [dwarfPlanets, setDwarfPlanets] = useState<Record<string, EducationalEntry>>({});
  const [moons, setMoons] = useState<Record<string, EducationalEntry>>({});
  const planetRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();

  // Bidirectional sync: 3D planet click -> scroll to item in Atlas
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  useEffect(() => {
    if (selectedPlanet) {
      const el = planetRowRefs.current[selectedPlanet.name];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [selectedPlanet]);

  useEffect(() => {
    void getCosmicObjectsByCategory('asteroids').then(setAsteroids);
    void getCosmicObjectsByCategory('comets').then(setComets);
    void getCosmicObjectsByCategory('beltsAndRegions').then(setBelts);
    void getCosmicObjectsByCategory('meteors').then(setMeteors);
    void getCosmicObjectsByCategory('dwarfPlanets').then(setDwarfPlanets);
    void getCosmicObjectsByCategory('moons').then(setMoons);
  }, []);

  const filteredPlanets = useMemo(() => {
    if (search.length < 2) return PLANETS;
    return PLANETS.filter((p) => p.nameBg.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
  }, [search, q]);

  const handleOverlayBack = useCallback(() => { setOverlayPlanet(null); setCosmicOverlay(null); }, []);

  const handlePlanetHover = useCallback((planetName: string | null) => {
    useAppStore.getState().setHighlightedObject(
      planetName ? { type: 'planet', id: planetName } : null,
    );
  }, []);

  const handlePlanetNav = useCallback((planet: typeof PLANETS[number]) => {
    const store = useAppStore.getState();
    // If user is NOT in galaxy scene (e.g. viewing a star system), show preview hologram
    // instead of navigation — they can't see the planet from here
    if (store.activeScene.type !== 'galaxy') {
      store.setPreviewTarget(planet);
      return;
    }
    setNavTarget(planet.name);
  }, []);

  const overlayPlanetData = overlayPlanet != null ? PLANETS.find((p) => p.name === overlayPlanet) : null;

  // Planet overlay
  if (overlayPlanetData != null) {
    return (
      <AnimatePresence mode="wait">
        <PlanetOverlay key={overlayPlanetData.name} planet={overlayPlanetData} onBack={handleOverlayBack} onDetail={onDetail} rgb={rgb} />
      </AnimatePresence>
    );
  }

  // Cosmic object overlay
  if (cosmicOverlay != null) {
    const { id, entry, sectionTitle } = cosmicOverlay;
    const nameBg = COSMIC_NAMES_BG[id] ?? entry.id;
    const rows: OverlayRow[] = [
      { label: 'Описание', detail: entry.description || undefined },
      ...(entry.discovery ? [{ label: 'Откритие', detail: entry.discovery.slice(0, 120) + (entry.discovery.length > 120 ? '…' : '') }] : []),
      ...(entry.characteristics ? [{ label: 'Характеристики', detail: entry.characteristics.slice(0, 120) + (entry.characteristics.length > 120 ? '…' : '') }] : []),
      { label: 'Категория', detail: sectionTitle },
    ].filter((r) => r.detail);
    return (
      <AnimatePresence mode="wait">
        <ItemOverlay key={id} title={nameBg} rows={rows} onBack={handleOverlayBack} onMore={() => onDetail(nameBg, 'dso')} rgb={rgb} />
      </AnimatePresence>
    );
  }

  return (
    <div style={{ padding: '12px 0' }}>
      {/* Sun */}
      {(!search || 'слънце'.includes(q) || 'sun'.includes(q)) && (
        <div style={{ padding: '4px 20px' }}>
          <HoverLabel text="☉  Слънце" color={hoverColor} onClick={() => onDetail('Слънце')} />
        </div>
      )}
      <div style={{ padding: '4px 20px 8px' }}><AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} /></div>

      {/* Planets */}
      {filteredPlanets.map((planet) => {
        const isSelected = selectedLabel === planet.nameBg || selectedPlanet?.name === planet.name;
        const isNavOpen = navTarget === planet.name;
        const r = rgb[0], g = rgb[1], b = rgb[2];
        return (
          <div key={planet.name}>
            <button
              ref={(el) => { planetRowRefs.current[planet.name] = el; }}
              onClick={() => { setOverlayPlanet(planet.name); }}
              onMouseEnter={() => { handlePlanetHover(planet.name); }}
              onMouseLeave={() => { handlePlanetHover(null); }}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', width: '100%', background: isSelected ? `rgba(${r},${g},${b},0.08)` : 'none', border: 'none', borderLeft: isSelected ? `2px solid rgba(${r},${g},${b},0.6)` : '2px solid transparent', color: isSelected ? `rgb(${r},${g},${b})` : '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left', borderRadius: 4 }}
            >
              <span style={{ color: '#555', fontSize: 8 }}>{'●'}</span>
              <span style={{ flex: 1 }}>{planet.nameBg}</span>
              <span
                className="fly-to-badge"
                style={{ flexShrink: 0 }}
                onClick={(e) => { e.stopPropagation(); handlePlanetNav(planet); }}
              >{'↗'}</span>
              <span style={{ fontSize: 12, color: '#777', fontWeight: 400, flexShrink: 0 }}>{planet.info.diameter}</span>
              {planet.info.moons > 0 && <span style={{ fontSize: 11, color: '#555', marginLeft: 4, flexShrink: 0 }}>{planet.info.moons} {'🌑'}</span>}
            </button>
            {isNavOpen && (
              <NavigationSelector
                target={buildPlanetNavTarget(planet)}
                rgb={rgb}
                onClose={() => setNavTarget(null)}
              />
            )}
          </div>
        );
      })}

      {/* Dwarf planets */}
      <SsSection title="ПЛАНЕТИ ДЖУДЖЕТА" entries={dwarfPlanets} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Планета джудже' })} />

      {/* Asteroids */}
      <SsSection title="АСТЕРОИДИ" entries={asteroids} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Астероид' })} />

      {/* Comets */}
      <SsSection title="КОМЕТИ" entries={comets} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Комета' })} />

      {/* Belts & regions */}
      <SsSection title="ПОЯСИ И РЕГИОНИ" entries={belts} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Пояс / регион' })} />

      {/* Meteors */}
      <SsSection title="МЕТЕОРИ И ПОТОЦИ" entries={meteors} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Метеор / поток' })} />

      {/* Notable moons */}
      <SsSection title="ЗАБЕЛЕЖИТЕЛНИ ЛУНИ" entries={moons} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id, entry) => setCosmicOverlay({ id, entry, sectionTitle: 'Спътник' })} />
    </div>
  );
}

/** Build a NavigationTarget for a planet using its REAL orbital position */
function buildPlanetNavTarget(planet: typeof PLANETS[number]): NavigationTarget {
  const realPos = planetPositions.get(planet.name);
  if (realPos) {
    // Camera slightly above and behind the planet, looking at it
    const pos = new THREE.Vector3(
      realPos.x,
      planet.radius * 2.5,
      realPos.z + planet.radius * 4,
    );
    return {
      position: pos,
      lookAt: realPos.clone(),
      label: planet.nameBg,
      planetName: planet.name,
    };
  }
  // Fallback: approximate from mean orbital distance
  const pos = new THREE.Vector3(0, planet.radius * 2, planet.distance + planet.radius * 3);
  return {
    position: pos,
    lookAt: new THREE.Vector3(0, 0, planet.distance),
    label: planet.nameBg,
    planetName: planet.name,
  };
}

function SsSection({ title, entries, search, hoverColor, hoverBg, rgb, onSelect }: {
  title: string;
  entries: Record<string, EducationalEntry>;
  search: string;
  hoverColor: string;
  hoverBg: string;
  rgb: [number, number, number];
  onSelect: (id: string, entry: EducationalEntry) => void;
}) {
  const items = useMemo(() => {
    const all = Object.entries(entries).map(([id, entry]) => ({ id, entry, nameBg: COSMIC_NAMES_BG[id] ?? entry.id }));
    if (search.length < 2) return all;
    return all.filter(({ id, nameBg }) => nameBg.toLowerCase().includes(search) || id.toLowerCase().includes(search));
  }, [entries, search]);

  if (items.length === 0) return null;

  return (
    <>
      <div style={{ padding: '6px 20px', fontSize: 11, fontWeight: 500, color: '#555', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{title}</div>
      {items.map(({ id, entry, nameBg }) => (
        <button key={id} onClick={() => onSelect(id, entry)}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
        >
          <span style={{ color: '#555', fontSize: 8 }}>●</span>
          <span style={{ flex: 1 }}>{nameBg}</span>
          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(255,255,255,0.06)', color: '#999', flexShrink: 0 }}>{title}</span>
        </button>
      ))}
      <div style={{ padding: '4px 20px 12px' }}><AnimatedDashedLine color={`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`} opacity={0.08} speed={2} /></div>
    </>
  );
}
