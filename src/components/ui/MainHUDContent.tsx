import { useState, useEffect, useMemo, useCallback } from 'react';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { NEBULAE, type NebulaData } from '../../data/nebulae';
import { BRIGHT_STARS } from '../../data/brightStars';
import { STAR_SYSTEMS } from '../../data/starSystems';
import { getCosmicObjectsByCategory, getCosmicExtrasByCategory, type EducationalEntry } from '../../data/contentAccess';
import { AnimatedDashedLine } from './HudAnimations';
import { flyToConstellation, flyToBrightStar, flyToSystem } from '../../core/navigationHandlers';
import type { UnifiedSystem } from '../../data/exoplanetLoader';

// ─── Shared types ────────────────────────────────────────────────────────────

type ObjectType = 'planet' | 'star' | 'constellation' | 'mission' | 'dso' | 'sun';

interface ContentProps {
  search: string;
  onDetail: (label: string, type?: ObjectType) => void;
  rgb: [number, number, number];
}

// ─── Constellation data ─────────────────────────────────────────────────────

const ZODIAC_ABBRS = new Set([
  'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir',
  'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc',
]);

const FAMOUS_ABBRS = new Set([
  'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Aql', 'Lyr',
  'And', 'Per', 'Peg', 'Dra', 'Her', 'CMa', 'Cru', 'Cen',
]);

// Notable stars per constellation (Bulgarian)
const CONSTELLATION_STARS: Record<string, string[]> = {
  Ori: ['Бетелгейз', 'Ригел', 'Белатрикс', 'Минтака'],
  UMa: ['Дубхе', 'Мерак', 'Мицар', 'Алиот'],
  UMi: ['Полярна звезда', 'Кохаб'],
  Cas: ['Шедар', 'Каф', 'Нави'],
  Cyg: ['Денеб', 'Албирео', 'Садр'],
  Leo: ['Регул', 'Денебола'],
  Sco: ['Антарес', 'Шаула'],
  CMa: ['Сириус', 'Адхара', 'Везен'],
  Lyr: ['Вега'],
  Aql: ['Алтаир'],
  Tau: ['Алдебаран'],
  Gem: ['Полукс', 'Кастор'],
  Vir: ['Спика'],
  Cen: ['Ригил Кентавър', 'Хадар'],
  Cru: ['Акрукс', 'Мимоза'],
};

// Visibility seasons
const CONSTELLATION_VISIBILITY: Record<string, string> = {
  Ori: 'Ноември – Февруари', UMa: 'Цяла година (север)', UMi: 'Цяла година (север)',
  Cas: 'Цяла година (север)', Cyg: 'Юни – Октомври', Leo: 'Февруари – Май',
  Sco: 'Юни – Август', Sgr: 'Юли – Септември', Tau: 'Ноември – Март',
  Gem: 'Декември – Април', Vir: 'Март – Юни', Ari: 'Октомври – Декември',
  Cnc: 'Февруари – Април', Lib: 'Май – Юли', Cap: 'Август – Октомври',
  Aqr: 'Септември – Ноември', Psc: 'Октомври – Декември',
  And: 'Септември – Януари', Per: 'Октомври – Март', Peg: 'Август – Декември',
  Dra: 'Цяла година (север)', Her: 'Май – Август', CMa: 'Декември – Март',
  Cen: 'Април – Юни', Cru: 'Април – Юни', Lyr: 'Юни – Октомври', Aql: 'Юли – Октомври',
};

interface ConstellationEntry {
  abbr: string;
  nameBg: string;
}

// 27 rendered constellations from CONSTELLATION_NAMES_BG (deduplicated)
const RENDERED_CONSTELLATIONS: ConstellationEntry[] = (() => {
  const seen = new Set<string>();
  const result: ConstellationEntry[] = [];
  for (const [abbr, nameBg] of Object.entries(CONSTELLATION_NAMES_BG)) {
    const base = abbr.replace(/[12]$/, '');
    if (seen.has(base)) continue;
    seen.add(base);
    result.push({ abbr: base, nameBg });
  }
  return result.sort((a, b) => a.nameBg.localeCompare(b.nameBg, 'bg'));
})();

// IAU abbreviation → Bulgarian name map built from constellations.json at runtime
// Falls back to CONSTELLATION_NAMES_BG for known entries
let _iauConstellations: ConstellationEntry[] | null = null;
let _loadingIau: Promise<ConstellationEntry[]> | null = null;

async function loadIAUConstellations(): Promise<ConstellationEntry[]> {
  if (_iauConstellations) return _iauConstellations;
  _loadingIau ??= (async () => {
    try {
      const res = await fetch('/data/constellations.json');
      const data = (await res.json()) as { features: { id: string; properties: { name: string } }[] };
      const known = new Map(RENDERED_CONSTELLATIONS.map((c) => [c.abbr, c.nameBg]));
      const seen = new Set<string>();
      const result: ConstellationEntry[] = [];
      for (const f of data.features) {
        const abbr = f.id;
        if (seen.has(abbr)) continue;
        seen.add(abbr);
        // Use existing Bulgarian name if known, otherwise use English name from file
        result.push({ abbr, nameBg: known.get(abbr) ?? f.properties.name });
      }
      result.sort((a, b) => a.nameBg.localeCompare(b.nameBg, 'bg'));
      _iauConstellations = result;
      return result;
    } catch {
      // Fallback to rendered list on fetch error
      _iauConstellations = RENDERED_CONSTELLATIONS;
      return RENDERED_CONSTELLATIONS;
    }
  })();
  const result = await _loadingIau;
  _loadingIau = null;
  return result;
}

function groupConstellations(entries: ConstellationEntry[]) {
  const zodiac: ConstellationEntry[] = [];
  const famous: ConstellationEntry[] = [];
  const rest: ConstellationEntry[] = [];
  for (const c of entries) {
    if (ZODIAC_ABBRS.has(c.abbr)) zodiac.push(c);
    else if (FAMOUS_ABBRS.has(c.abbr)) famous.push(c);
    else rest.push(c);
  }
  return { zodiac, famous, rest };
}

// ─── ConstellationsContent ──────────────────────────────────────────────────

type ConstellationsTab = 'constellations' | 'stars' | 'systems' | 'exoplanets';

export function ConstellationsContent({ search, onDetail, rgb }: ContentProps) {
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();
  const [activeTab, setActiveTab] = useState<ConstellationsTab>('constellations');
  const [allConstellations, setAllConstellations] = useState<ConstellationEntry[]>(RENDERED_CONSTELLATIONS);

  // Load full IAU list on mount
  useEffect(() => {
    void loadIAUConstellations().then(setAllConstellations);
  }, []);

  const filteredConstellations = useMemo(() => {
    if (q.length < 2) return allConstellations;
    return allConstellations.filter(
      (c) => c.nameBg.toLowerCase().includes(q) || c.abbr.toLowerCase().includes(q),
    );
  }, [q, allConstellations]);

  const { zodiac, famous, rest } = useMemo(() => groupConstellations(filteredConstellations), [filteredConstellations]);

  const filteredStars = useMemo(() => {
    if (q.length < 2) return BRIGHT_STARS;
    return BRIGHT_STARS.filter((s) => s.nameBg.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  }, [q]);

  const filteredSystems = useMemo(() => {
    const systems = Object.values(STAR_SYSTEMS);
    if (q.length < 2) return systems;
    return systems.filter((s) => s.nameBg.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  }, [q]);

  // Click constellation → open Codex directly
  const handleClick = useCallback((abbr: string) => {
    const entry = allConstellations.find((c) => c.abbr === abbr);
    if (entry) onDetail(entry.nameBg, 'constellation');
  }, [allConstellations, onDetail]);

  const TABS: { id: ConstellationsTab; label: string }[] = [
    { id: 'constellations', label: `Съзвездия (${allConstellations.length})` },
    { id: 'stars', label: `Ярки звезди (${BRIGHT_STARS.length})` },
    { id: 'systems', label: `Системи (${Object.keys(STAR_SYSTEMS).length})` },
    { id: 'exoplanets', label: 'Екзопланети' },
  ];

  return (
    <div style={{ padding: '0' }}>
      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', marginBottom: 4, overflowX: 'auto' }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              style={{ flex: '0 0 auto', padding: '8px 14px', background: 'none', border: 'none', borderBottom: isActive ? `2px solid ${hoverColor}` : '2px solid transparent', color: isActive ? hoverColor : 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 600, letterSpacing: '0.04em', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'color 0.15s' }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
            >{tab.label}</button>
          );
        })}
      </div>

      {/* Constellations tab */}
      {activeTab === 'constellations' && (
        <div style={{ padding: '8px 0' }}>
          {zodiac.length > 0 && <ConstellationSection title="ЗОДИАКАЛНИ" items={zodiac} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onClick={handleClick} />}
          {famous.length > 0 && <ConstellationSection title="ИЗВЕСТНИ" items={famous} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onClick={handleClick} />}
          {rest.length > 0 && <ConstellationSection title="ВСИЧКИ 88 (IAU)" items={rest} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onClick={handleClick} />}
          {filteredConstellations.length === 0 && <div style={{ padding: '40px 24px', textAlign: 'center', color: '#666', fontSize: 13 }}>Няма намерени съзвездия</div>}
        </div>
      )}

      {/* Bright stars tab */}
      {activeTab === 'stars' && (
        <div style={{ padding: '8px 0' }}>
          <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">ИМЕНУВАНИ ЯРКИ ЗВЕЗДИ</span></div>
          {filteredStars.map((star) => (
            <div key={star.hr} className="nav-item-fly" style={{ position: 'relative' }}>
              <button onClick={() => onDetail(star.nameBg, 'star')}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', width: '100%', background: 'none', border: 'none', borderLeft: '2px solid transparent', color: '#e0e0e0', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, opacity: 0.5, flexShrink: 0 }} />
                <span style={{ flex: 1, fontWeight: 500 }}>{star.nameBg}</span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>mag {star.magnitude.toFixed(1)}</span>
              <span className="glow-text" style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', fontFamily: "'JetBrains Mono', monospace", color: hoverColor, cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s' } as React.CSSProperties}
                onClick={(e) => { e.stopPropagation(); flyToBrightStar(star.position, star.hr); }}
              >ЛЕТИ</span>
              </button>
              <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
            </div>
          ))}
          {filteredStars.length === 0 && <div style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.25)', fontSize: 12 }}>Няма намерени звезди</div>}
        </div>
      )}

      {/* Star systems tab */}
      {activeTab === 'systems' && (
        <div style={{ padding: '8px 0' }}>
          <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">КУРИРАНИ ЗВЕЗДНИ СИСТЕМИ</span></div>
          {filteredSystems.map((system) => (
            <div key={system.id} className="nav-item-fly" style={{ position: 'relative' }}>
              <button onClick={() => onDetail(system.nameBg, 'star')}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', width: '100%', background: 'none', border: 'none', borderLeft: '2px solid transparent', color: '#e0e0e0', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, opacity: 0.5, flexShrink: 0 }} />
                <span style={{ flex: 1, fontWeight: 500 }}>{system.nameBg}</span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{system.distanceLy.toFixed(1)} св.г.</span>
              <span className="glow-text" style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', fontFamily: "'JetBrains Mono', monospace", color: hoverColor, cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s' } as React.CSSProperties}
                onClick={(e) => { e.stopPropagation(); flyToSystem({ id: system.id, name: system.name, nameBg: system.nameBg, distance: system.distance, ra: null, dec: null, planetCount: system.planets?.length ?? 0, hasHabitable: system.planets?.some((p) => p.habitable) ?? false } as UnifiedSystem); }}
              >ЛЕТИ</span>
              </button>
              <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
            </div>
          ))}
          {filteredSystems.length === 0 && <div style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.25)', fontSize: 12 }}>Няма намерени системи</div>}
        </div>
      )}

      {/* Exoplanets tab — search-filtered from 4,560 NASA systems */}
      {activeTab === 'exoplanets' && (
        <ExoplanetGateway search={q} onDetail={onDetail} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} />
      )}
    </div>
  );
}

function ConstellationSection({ title, items, hoverColor, hoverBg, rgb, onClick }: {
  title: string; items: ConstellationEntry[]; hoverColor: string; hoverBg: string; rgb: [number, number, number]; onClick: (abbr: string) => void;
}) {
  const r = rgb[0], g = rgb[1], b = rgb[2];
  return (
    <>
      <div className="readout-section" style={{ padding: '2px 20px', '--ne-r': String(r), '--ne-g': String(g), '--ne-b': String(b) } as React.CSSProperties}><span className="readout-section-title">{title}</span></div>
      {items.map((c) => {
        const stars = CONSTELLATION_STARS[c.abbr];
        return (
          <div key={c.abbr} className="nav-item-fly" style={{ position: 'relative' }}>
            <button onClick={() => onClick(c.abbr)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', width: '100%', background: 'none', border: 'none', borderLeft: '2px solid transparent', color: '#e0e0e0', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
              onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, opacity: 0.6, flexShrink: 0 }} />
              <span style={{ flex: 1, fontWeight: 500 }}>{c.nameBg}</span>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{c.abbr}{stars ? ` · ${stars[0]}` : ''}</span>
              <span className="glow-text" style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', fontFamily: "'JetBrains Mono', monospace", color: hoverColor, cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s', '--ne-r': String(r), '--ne-g': String(g), '--ne-b': String(b) } as React.CSSProperties}
                onClick={(e) => { e.stopPropagation(); flyToConstellation(c.abbr); }}
              >ЛЕТИ</span>
            </button>
            <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
          </div>
        );
      })}
    </>
  );
}

// ─── Deep Space ─────────────────────────────────────────────────────────────

const NEBULA_TYPE_BG: Record<NebulaData['type'], string> = {
  emission: 'Емисионна мъглявина', reflection: 'Отражателна мъглявина', dark: 'Тъмна мъглявина',
  planetary: 'Планетарна мъглявина', supernova_remnant: 'Остатък от свръхнова',
  cluster: 'Звезден куп', galaxy: 'Галактика',
};

const DSO_TYPE_BG: Record<string, string> = {
  oc: 'Разсеян куп', gc: 'Кълбовиден куп', sfr: 'Звездообразуване',
  s: 'Спирална галактика', sd: 'Неправилна галактика', en: 'Емисионна мъглявина',
  i: 'Неправилна', pos: 'Астеризъм', e: 'Елиптична галактика',
  pn: 'Планетарна мъглявина', snr: 'Остатък от свръхнова', rn: 'Отражателна мъглявина',
};

interface BrightDSOFeature {
  id: string;
  properties: { desig: string; type: string; mag: number; dim: string; morph: string; bv: string };
}

type DeepSpaceTab = 'nebulae' | 'dso' | 'galaxies' | 'darkUniverse' | 'phenomena' | 'structures';

export function DeepSpaceContent({ search, onDetail, rgb }: ContentProps) {
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();
  const [activeTab, setActiveTab] = useState<DeepSpaceTab>('nebulae');
  const [brightDSOs, setBrightDSOs] = useState<BrightDSOFeature[]>([]);
  const [galaxyTypes, setGalaxyTypes] = useState<Record<string, EducationalEntry>>({});
  const [darkUniverse, setDarkUniverse] = useState<Record<string, EducationalEntry>>({});
  const [phenomena, setPhenomena] = useState<Record<string, EducationalEntry>>({});
  const [structures, setStructures] = useState<Record<string, EducationalEntry>>({});

  useEffect(() => {
    fetch('/data/dsos.bright.json')
      .then((r) => r.json())
      .then((geojson: { features: BrightDSOFeature[] }) => setBrightDSOs(geojson.features))
      .catch(() => setBrightDSOs([]));
    void getCosmicExtrasByCategory('galaxyTypes').then(setGalaxyTypes);
    void getCosmicObjectsByCategory('darkUniverse').then(setDarkUniverse);
    void getCosmicObjectsByCategory('phenomena').then(setPhenomena);
    void getCosmicObjectsByCategory('structures').then(setStructures);
  }, []);

  const filteredNebulae = useMemo(() => {
    if (q.length < 2) return NEBULAE;
    return NEBULAE.filter((n) => n.nameBg.toLowerCase().includes(q) || n.catalog.toLowerCase().includes(q) || n.name.toLowerCase().includes(q));
  }, [q]);

  const filteredDSOs = useMemo(() => {
    if (q.length < 2) return brightDSOs;
    return brightDSOs.filter((d) => d.id.toLowerCase().includes(q) || d.properties.desig.toLowerCase().includes(q));
  }, [brightDSOs, q]);

  const filteredGalaxies = useMemo(() => filterEntries(galaxyTypes, q), [galaxyTypes, q]);
  const filteredDark = useMemo(() => filterEntries(darkUniverse, q), [darkUniverse, q]);
  const filteredPhenomena = useMemo(() => filterEntries(phenomena, q), [phenomena, q]);
  const filteredStructures = useMemo(() => filterEntries(structures, q), [structures, q]);

  const TABS: { id: DeepSpaceTab; label: string; count: number }[] = [
    { id: 'nebulae', label: 'Мъглявини', count: NEBULAE.length },
    { id: 'dso', label: 'DSO', count: brightDSOs.length },
    { id: 'galaxies', label: 'Галактики', count: Object.keys(galaxyTypes).length },
    { id: 'darkUniverse', label: 'Тъмна вселена', count: Object.keys(darkUniverse).length },
    { id: 'phenomena', label: 'Явления', count: Object.keys(phenomena).length },
    { id: 'structures', label: 'Структури', count: Object.keys(structures).length },
  ];

  return (
    <div>
      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', overflowX: 'auto' }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              style={{ flex: '0 0 auto', padding: '8px 12px', background: 'none', border: 'none', borderBottom: isActive ? `2px solid ${hoverColor}` : '2px solid transparent', color: isActive ? hoverColor : 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 600, letterSpacing: '0.04em', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'color 0.15s' }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
            >{tab.label}{tab.count > 0 ? ` (${tab.count})` : ''}</button>
          );
        })}
      </div>

      {/* Nebulae */}
      {activeTab === 'nebulae' && (
        <div style={{ padding: '8px 0' }}>
          {filteredNebulae.map((n) => (
            <div key={n.id} className="nav-item-fly" style={{ position: 'relative' }}>
              <button onClick={() => onDetail(n.nameBg, 'dso')}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', width: '100%', background: 'none', border: 'none', borderLeft: '2px solid transparent', color: '#e0e0e0', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, opacity: 0.5, flexShrink: 0 }} />
                <span style={{ flex: 1, fontWeight: 500 }}>{n.nameBg}</span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{n.catalog}</span>
                <span style={{ fontSize: 8, color: 'rgba(255,255,255,0.20)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{NEBULA_TYPE_BG[n.type]}</span>
              </button>
              <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
            </div>
          ))}
          {filteredNebulae.length === 0 && <EmptyState />}
        </div>
      )}

      {/* Bright DSOs */}
      {activeTab === 'dso' && (
        <div style={{ padding: '8px 0' }}>
          {filteredDSOs.map((d) => (
            <div key={d.id} className="nav-item-fly" style={{ position: 'relative' }}>
              <button onClick={() => onDetail(d.id, 'dso')}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 20px', width: '100%', background: 'none', border: 'none', borderLeft: '2px solid transparent', color: '#e0e0e0', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, opacity: 0.4, flexShrink: 0 }} />
                <span style={{ flex: 1, fontWeight: 500, minWidth: 0 }}>{d.id}</span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>mag {Number(d.properties.mag).toFixed(1)}</span>
              </button>
              <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
            </div>
          ))}
          {filteredDSOs.length === 0 && brightDSOs.length === 0 && (
            <div style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.25)', fontSize: 12 }}>Зареждане...</div>
          )}
          {filteredDSOs.length === 0 && brightDSOs.length > 0 && <EmptyState />}
        </div>
      )}

      {/* Galaxy types */}
      {activeTab === 'galaxies' && (
        <CosmicEntryList entries={filteredGalaxies} hoverBg={hoverBg} hoverColor={hoverColor} onSelect={(id) => onDetail(id, 'dso')} />
      )}
      {activeTab === 'darkUniverse' && (
        <CosmicEntryList entries={filteredDark} hoverBg={hoverBg} hoverColor={hoverColor} onSelect={(id) => onDetail(id, 'dso')} />
      )}
      {activeTab === 'phenomena' && (
        <CosmicEntryList entries={filteredPhenomena} hoverBg={hoverBg} hoverColor={hoverColor} onSelect={(id) => onDetail(id, 'dso')} />
      )}
      {activeTab === 'structures' && (
        <CosmicEntryList entries={filteredStructures} hoverBg={hoverBg} hoverColor={hoverColor} onSelect={(id) => onDetail(id, 'dso')} />
      )}
    </div>
  );
}

// ─── Shared helpers ──────────────────────────────────────────────────────────

function filterEntries(rec: Record<string, EducationalEntry>, q: string): [string, EducationalEntry][] {
  const entries = Object.entries(rec);
  if (q.length < 2) return entries;
  return entries.filter(([id, e]) =>
    id.toLowerCase().includes(q) ||
    (e.intro ?? '').toLowerCase().includes(q) ||
    (e.description ?? '').toLowerCase().includes(q),
  );
}

function CosmicEntryList({ entries, hoverBg, hoverColor, onSelect }: {
  entries: [string, EducationalEntry][];
  hoverBg: string;
  hoverColor: string;
  onSelect: (id: string, entry: EducationalEntry) => void;
}) {
  if (entries.length === 0) return <EmptyState />;
  return (
    <div style={{ padding: '8px 0' }}>
      {entries.map(([id, entry]) => (
        <button key={id} onClick={() => onSelect(id, entry)}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
        >
          <span style={{ color: '#555', fontSize: 8 }}>●</span>
          <span style={{ flex: 1 }}>{entry.id ?? id}</span>
        </button>
      ))}
    </div>
  );
}

function EmptyState() {
  return <div style={{ padding: '40px 24px', textAlign: 'center', color: '#666', fontSize: 13 }}>Няма намерени обекти</div>;
}

// ─── Exoplanet search gateway ─────────────────────────────────────────────────

interface ExoSystem {
  name: string;
  distanceLy: number | null;
  planetCount: number;
  hasHabitable: boolean;
  facility: string;
}

let _exoCache: ExoSystem[] | null = null;
let _exoLoading: Promise<ExoSystem[]> | null = null;

async function loadExoSystems(): Promise<ExoSystem[]> {
  if (_exoCache) return _exoCache;
  _exoLoading ??= (async () => {
    const res = await fetch('/data/exoplanets.json');
    const data = (await res.json()) as { name: string; distanceLy?: number; planets?: { habitable?: boolean; facility?: string }[]; hasHabitable?: boolean }[];
    return data.map((s) => ({
      name: s.name,
      distanceLy: s.distanceLy ?? null,
      planetCount: s.planets?.length ?? 0,
      hasHabitable: s.hasHabitable ?? s.planets?.some((p) => p.habitable) ?? false,
      facility: s.planets?.[0]?.facility ?? 'Unknown',
    }));
  })();
  _exoCache = await _exoLoading;
  _exoLoading = null;
  return _exoCache;
}

// Normalized facility names (raw data has long names)
function normFacility(f: string): string {
  if (f.includes('TESS') || f.includes('Transiting Exoplanet')) return 'TESS';
  if (f.includes('Kepler') && !f.includes('K2')) return 'Kepler';
  if (f.startsWith('K2')) return 'K2';
  if (f.includes('La Silla') || f.includes('HARPS')) return 'HARPS';
  if (f.includes('Keck')) return 'Keck';
  if (f.includes('SuperWASP') || f.includes('WASP')) return 'WASP';
  if (f.includes('OGLE')) return 'OGLE';
  if (f.includes('KMTNet')) return 'KMTNet';
  if (f.includes('HATSouth') || f.includes('HATNet') || f.includes('HAT-')) return 'HAT';
  if (f.includes('CoRoT')) return 'CoRoT';
  if (f.includes('Multiple')) return 'Множество';
  return f.length > 15 ? f.slice(0, 12) + '…' : f;
}

interface ExoGroup {
  id: string;
  label: string;
  count: number;
  filter: (s: ExoSystem) => boolean;
}

function ExoplanetGateway({ search, onDetail, hoverColor, hoverBg, rgb }: {
  search: string; onDetail: (label: string, type?: ObjectType) => void; hoverColor: string; hoverBg: string; rgb: [number, number, number];
}) {
  const [systems, setSystems] = useState<ExoSystem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [showLimit, setShowLimit] = useState(30);

  useEffect(() => {
    void loadExoSystems().then((s) => { setSystems(s); setLoaded(true); });
  }, []);

  // Reset limit when switching groups
  useEffect(() => { setShowLimit(30); }, [openGroup]);

  // Search results (from main search bar)
  const searchResults = useMemo(() => {
    if (search.length < 2) return null;
    return systems.filter((s) => s.name.toLowerCase().includes(search)).slice(0, 50);
  }, [search, systems]);

  // Build groups with counts
  const groups = useMemo((): ExoGroup[] => {
    if (!loaded) return [];
    // Facility counts
    const facCounts = new Map<string, number>();
    for (const s of systems) {
      const f = normFacility(s.facility);
      facCounts.set(f, (facCounts.get(f) ?? 0) + 1);
    }
    const topFacilities = [...facCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

    return [
      { id: 'habitable', label: 'ОБИТАЕМА ЗОНА', count: systems.filter((s) => s.hasHabitable).length, filter: (s) => s.hasHabitable },
      { id: 'nearby', label: 'БЛИЗКИ (<100 СВ.Г.)', count: systems.filter((s) => s.distanceLy != null && s.distanceLy < 100).length, filter: (s) => s.distanceLy != null && s.distanceLy < 100 },
      { id: 'multi', label: 'МНОГОПЛАНЕТНИ (3+)', count: systems.filter((s) => s.planetCount >= 3).length, filter: (s) => s.planetCount >= 3 },
      { id: 'rich', label: 'БОГАТИ СИСТЕМИ (5+)', count: systems.filter((s) => s.planetCount >= 5).length, filter: (s) => s.planetCount >= 5 },
      ...topFacilities.map(([fac, count]) => ({
        id: `fac-${fac}`,
        label: fac.toUpperCase(),
        count,
        filter: (s: ExoSystem) => normFacility(s.facility) === fac,
      })),
    ];
  }, [systems, loaded]);

  // Items for open group
  const groupItems = useMemo(() => {
    if (!openGroup) return [];
    const group = groups.find((g) => g.id === openGroup);
    if (!group) return [];
    const items = systems.filter(group.filter);
    // Sort: habitable first, then by distance
    items.sort((a, b) => {
      if (a.hasHabitable !== b.hasHabitable) return a.hasHabitable ? -1 : 1;
      return (a.distanceLy ?? 99999) - (b.distanceLy ?? 99999);
    });
    return items;
  }, [openGroup, groups, systems]);

  const handleToggle = useCallback((id: string) => {
    setOpenGroup((prev) => (prev === id ? null : id));
  }, []);

  const accentColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;

  // Search mode — show results
  if (searchResults != null) {
    return (
      <div style={{ padding: '12px 0' }}>
        <div style={{ padding: '6px 20px', fontSize: 11, fontWeight: 500, color: '#555', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          РЕЗУЛТАТИ ({searchResults.length}{searchResults.length === 50 ? '+' : ''})
        </div>
        {searchResults.length === 0 && (
          <div style={{ padding: '24px 20px', textAlign: 'center', color: '#666', fontSize: 13 }}>Няма системи за &ldquo;{search}&rdquo;</div>
        )}
        {searchResults.map((s) => (
          <ExoRow key={s.name} system={s} hoverColor={hoverColor} hoverBg={hoverBg} onClick={() => onDetail(s.name, 'star')} />
        ))}
      </div>
    );
  }

  // Browse mode — collapsible groups
  return (
    <div style={{ padding: '12px 0' }}>
      <div style={{ padding: '4px 20px 12px', fontSize: 12, color: '#888', lineHeight: 1.5 }}>
        {loaded ? `${systems.length.toLocaleString()} системи от NASA Exoplanet Archive` : 'Зареждане на каталога...'}
      </div>

      {groups.map((group) => {
        const isOpen = openGroup === group.id;
        const isScience = group.id === 'habitable' || group.id === 'nearby' || group.id === 'multi' || group.id === 'rich';
        return (
          <div key={group.id}>
            <button onClick={() => handleToggle(group.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', width: '100%', background: isOpen ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.04)` : 'none', border: 'none', color: isOpen ? accentColor : '#ddd', cursor: 'pointer', transition: 'all 0.2s', fontSize: 13, textAlign: 'left' }}
              onMouseEnter={(e) => { if (!isOpen) { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; } }}
              onMouseLeave={(e) => { if (!isOpen) { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; } }}
            >
              <span style={{ color: isOpen ? accentColor : '#555', fontSize: 10, width: 20, textAlign: 'center', fontFamily: 'monospace', flexShrink: 0 }}>{isOpen ? '[−]' : '[+]'}</span>
              <span style={{ flex: 1, fontWeight: isScience ? 500 : 400 }}>{group.label}</span>
              <span style={{ fontSize: 11, color: isOpen ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.7)` : '#666', fontWeight: 400, flexShrink: 0 }}>{group.count.toLocaleString()}</span>
            </button>

            {isOpen && (
              <div>
                {groupItems.slice(0, showLimit).map((s) => (
                  <ExoRow key={s.name} system={s} hoverColor={hoverColor} hoverBg={hoverBg} onClick={() => onDetail(s.name, 'star')} />
                ))}
                {groupItems.length > showLimit && (
                  <button onClick={() => setShowLimit((l) => l + 30)}
                    style={{ display: 'block', width: '100%', padding: '10px 20px', background: 'none', border: 'none', color: accentColor, cursor: 'pointer', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textAlign: 'center', transition: 'opacity 0.2s' }}
                  >
                    Покажи още ({Math.min(30, groupItems.length - showLimit)} от {groupItems.length - showLimit} оставащи)
                  </button>
                )}
                <div style={{ padding: '8px 20px 4px' }}>
                  <AnimatedDashedLine color={accentColor} opacity={0.15} speed={2} />
                </div>
              </div>
            )}

            {/* Separator between science groups and facility groups */}
            {group.id === 'rich' && (
              <div style={{ padding: '4px 20px 2px' }}>
                <AnimatedDashedLine color="white" opacity={0.06} speed={2} />
                <div style={{ padding: '8px 0 4px', fontSize: 10, color: '#444', letterSpacing: '0.08em', textTransform: 'uppercase' }}>ПО МИСИЯ НА ОТКРИТИЕ</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ExoRow({ system, hoverColor, hoverBg, onClick }: { system: ExoSystem; hoverColor: string; hoverBg: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
      onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
    >
      <span style={{ color: system.hasHabitable ? '#4ade80' : '#555', fontSize: 8 }}>●</span>
      <span style={{ flex: 1 }}>{system.name}</span>
      <span style={{ fontSize: 11, color: '#777', fontWeight: 400, flexShrink: 0 }}>{system.planetCount} пл.</span>
      {system.distanceLy != null && (
        <span style={{ fontSize: 11, color: '#666', flexShrink: 0 }}>{system.distanceLy < 100 ? system.distanceLy.toFixed(1) : Math.round(system.distanceLy)} св.г.</span>
      )}
      {system.hasHabitable && (
        <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 3, background: 'rgba(74,222,128,0.12)', color: '#4ade80', fontWeight: 600, flexShrink: 0 }}>HZ</span>
      )}
    </button>
  );
}
