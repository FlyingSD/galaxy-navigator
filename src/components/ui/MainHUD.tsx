import { useState, useCallback, useEffect, useRef, useMemo, type CSSProperties } from 'react';
import * as THREE from 'three';
import { HoverLabel, AnimatedDashedLine } from './HudAnimations';
import type { NavigationTarget } from './NavigationSelector';
import { usePanelStore, type SelectedObject, type PanelState } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { resolveStarName } from '../../core/displayNames';
import { flyToTarget } from '../../core/flyTo';
import { PLANETS } from '../../data/planets';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { ConstellationsContent, DeepSpaceContent } from './MainHUDContent';
import { MissionsContent } from './MissionsContent';
import { planetPositions } from '../../core/planetPositions';
import { getCosmicObjectsByCategory, type EducationalEntry } from '../../data/contentAccess';
import { STAR_SYSTEMS } from '../../data/starSystems';
import { BRIGHT_STARS } from '../../data/brightStars';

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



// Zone color configs for minimap mode
const ZONE_RGB: Record<string, [number, number, number]> = {
  solar: [62, 218, 224],
  constellation: [232, 168, 64],
  system: [62, 218, 224],
};

// Notable stars per constellation for zone content
const CONSTELLATION_ZONE_STARS: Record<string, { nameBg: string; hr: number }[]> = {
  Ori: [{ nameBg: 'Бетелгейз', hr: 2061 }, { nameBg: 'Ригел', hr: 1713 }, { nameBg: 'Белатрикс', hr: 1790 }],
  UMa: [{ nameBg: 'Дубхе', hr: 4301 }, { nameBg: 'Мерак', hr: 4295 }],
  UMi: [{ nameBg: 'Полярна звезда', hr: 424 }],
  Cas: [{ nameBg: 'Шедар', hr: 168 }],
  Cyg: [{ nameBg: 'Денеб', hr: 7924 }, { nameBg: 'Албирео', hr: 7417 }],
  Leo: [{ nameBg: 'Регул', hr: 3982 }, { nameBg: 'Денебола', hr: 4534 }],
  Sco: [{ nameBg: 'Антарес', hr: 6134 }],
  CMa: [{ nameBg: 'Сириус', hr: 2491 }],
  Lyr: [{ nameBg: 'Вега', hr: 7001 }],
  Aql: [{ nameBg: 'Алтаир', hr: 7557 }],
  Tau: [{ nameBg: 'Алдебаран', hr: 1457 }],
  Gem: [{ nameBg: 'Полукс', hr: 2990 }],
  Vir: [{ nameBg: 'Спика', hr: 5056 }],
  Cen: [{ nameBg: 'Ригил Кентавър', hr: 5459 }, { nameBg: 'Хадар', hr: 5267 }],
  Cru: [{ nameBg: 'Акрукс', hr: 4730 }, { nameBg: 'Мимоза', hr: 4853 }],
};

export function MainHUD() {
  const atlasState: PanelState = usePanelStore((s) => s.panels.atlas);
  const [activeCategory, setActiveCategory] = useState<Category>('solar-system');
  const [search, setSearch] = useState('');
  const [selectedItemLabel, setSelectedItemLabel] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Minimap zone mode
  const minimapConstellation = useMinimapStore((s) => s.selectedConstellation);
  const minimapSystem = useMinimapStore((s) => s.selectedSystem);
  const drillLevel = useMinimapStore((s) => s.drillLevel);
  const isZoneMode = drillLevel !== 'overview';
  const minimapType = drillLevel === 'constellation' ? 'constellation' : drillLevel === 'system' ? 'system' : null;
  const minimapZone = minimapType === 'constellation'
    ? (minimapConstellation ? `const-${minimapConstellation}` : null)
    : minimapType === 'system'
      ? (minimapSystem ? `sys-${minimapSystem}` : null)
      : null;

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

  const activeDef = CATEGORIES.find((c) => c.id === activeCategory)!;
  // In zone mode, use zone-specific color; otherwise category color
  const zoneRgb = isZoneMode && minimapType ? (ZONE_RGB[minimapType] ?? [62, 218, 224]) : activeDef.rgb;
  const colorVars = catColorVars(isZoneMode ? zoneRgb : activeDef.rgb);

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

  // In zone mode, always show full panel (not minimized icons)
  if (atlasState === 'minimized' && !isZoneMode) {
    return (
      <div data-ui-panel="navigator-mini" style={{ position: 'absolute', top: 12, left: 0, bottom: 12, zIndex: 30, width: 46, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 20, gap: 16, pointerEvents: 'auto', background: 'linear-gradient(to right, rgba(8,12,20,0.6), transparent)' }}>
        {/* Neon edge — inner div */}
        <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 2, background: `rgb(${activeDef.rgb[0]},${activeDef.rgb[1]},${activeDef.rgb[2]})`, transition: 'background 1.2s ease', boxShadow: `0 0 8px rgba(${activeDef.rgb[0]},${activeDef.rgb[1]},${activeDef.rgb[2]},0.25)`, animation: 'neon-pulse 3s ease-in-out infinite' }} />
        <div style={{ position: 'absolute', top: 0, left: 2, bottom: 0, width: 14, background: `linear-gradient(to right, rgba(${activeDef.rgb[0]},${activeDef.rgb[1]},${activeDef.rgb[2]},0.2), transparent)`, pointerEvents: 'none', transition: 'background 1.2s ease' }} />
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
          return <button ref={cat.id === 'solar-system' ? pulseRef : undefined} key={cat.id} onClick={() => { usePanelStore.getState().open('atlas'); setActiveCategory(cat.id); }} style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, borderRadius: '50%', background: isActive ? `radial-gradient(circle, rgba(${r},${g},${b},0.15), transparent)` : 'none', border: 'none', color: isActive ? `rgb(${r},${g},${b})` : 'rgba(255,255,255,0.25)', cursor: 'pointer', transition: 'all 0.3s', boxShadow: isActive ? `0 0 12px rgba(${r},${g},${b},0.3)` : 'none' }} onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }} onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }} title={cat.label}>{cat.icon}</button>;
        })}
      </div>
    );
  }

  return (
    <div ref={panelRef} tabIndex={-1} data-ui-panel="navigator" className={`holo-panel-left hud-slide-left`} style={{ ...colorVars, position: 'absolute', top: 12, left: 0, bottom: 12, width: '28vw', minWidth: 340, maxWidth: 480, zIndex: 30, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', color: '#e0e0e0', outline: 'none' } as CSSProperties}>
      {/* Neon edge — inner div, not pseudo-element, so clip-path contains it */}
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: `rgb(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]})`, zIndex: 2, transition: 'background 1.2s ease', boxShadow: `0 0 12px rgba(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, left: 3, bottom: 0, width: 24, background: `linear-gradient(to right, rgba(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]},0.3), transparent)`, zIndex: 1, pointerEvents: 'none', transition: 'background 1.2s ease' }} />
      <div style={{ padding: '14px 20px 12px', flexShrink: 0 }}>
        {/* Row 1: title + back/minimize */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isZoneMode && (
              <button
                onClick={() => useMinimapStore.getState().drillBack()}
                style={{ background: 'none', border: 'none', color: `rgb(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]})`, fontSize: 12, cursor: 'pointer', padding: 0, transition: 'opacity 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7'; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
                title="Назад към категории"
              >←</button>
            )}
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.60)', fontFamily: "'Outfit', system-ui, sans-serif" }}>НАВИГАТОР</span>
          </div>
          <button onClick={() => usePanelStore.getState().minimize('atlas')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)', fontSize: 14, cursor: 'pointer', padding: '2px 4px', transition: 'color 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; }} title="Минимизирай">—</button>
        </div>
        {/* Row 2: breadcrumb path */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 0, overflow: 'hidden', marginTop: 6 }}>
          {isZoneMode ? (
            <>
              <button
                onClick={() => useMinimapStore.getState().drillBack()}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 9, fontWeight: 500, letterSpacing: '0.06em', color: 'rgba(255,255,255,0.30)', textTransform: 'uppercase', transition: 'color 0.15s', fontFamily: "'JetBrains Mono', monospace" }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.30)'; }}
              >Млечен път</button>
              <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 8, margin: '0 5px', userSelect: 'none' }}>›</span>
              <span style={{ fontSize: 9, fontWeight: 500, letterSpacing: '0.06em', color: `rgba(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]},0.7)`, textTransform: 'uppercase', fontFamily: "'JetBrains Mono', monospace" }}>
                {resolveZoneName(minimapZone ?? '', minimapType ?? '')}
              </span>
            </>
          ) : (
            breadcrumb.map((seg, i) => {
              const isLast = i === breadcrumb.length - 1;
              const canClick = !isLast && breadcrumb.length > 1;
              return (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                  {i > 0 && <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 8, margin: '0 5px', userSelect: 'none' }}>›</span>}
                  {canClick ? (
                    <button
                      onClick={() => useAppStore.getState().swapToGalaxy()}
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 9, fontWeight: 500, letterSpacing: '0.06em', color: 'rgba(255,255,255,0.30)', textTransform: 'uppercase', transition: 'color 0.15s', fontFamily: "'JetBrains Mono', monospace" }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.30)'; }}
                    >{seg}</button>
                  ) : (
                    <span style={{ fontSize: 9, fontWeight: 500, letterSpacing: '0.06em', color: isLast ? 'rgba(255,255,255,0.50)' : 'rgba(255,255,255,0.30)', textTransform: 'uppercase', fontFamily: "'JetBrains Mono', monospace" }}>{seg}</span>
                  )}
                </span>
              );
            })
          )}
        </div>
      </div>

      {/* Category tabs — hidden in zone mode */}
      {!isZoneMode && (
        <div style={{ display: 'flex', gap: 4, padding: '6px 20px 12px', flexShrink: 0 }}>
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
            return <button key={cat.id} onClick={() => handleCategory(cat.id)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '8px 4px', borderRadius: 6, cursor: 'pointer', transition: 'all 0.3s ease', border: isActive ? `1px solid rgba(${r},${g},${b},0.2)` : '1px solid transparent', background: isActive ? `radial-gradient(ellipse at 50% 80%, rgba(${r},${g},${b},0.08), transparent)` : 'none', color: isActive ? `rgb(${r},${g},${b})` : 'rgba(255,255,255,0.28)', boxShadow: isActive ? `0 0 16px rgba(${r},${g},${b},0.1)` : 'none' }}>
              <span style={{ fontSize: 16, lineHeight: 1 }}>{cat.icon}</span>
              <span style={{ fontSize: 8, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{cat.id === 'solar-system' ? 'СИСТЕМА' : cat.id === 'constellations' ? 'СЪЗВЕЗДИЯ' : cat.id === 'deep-space' ? 'КОСМОС' : 'МИСИИ'}</span>
            </button>;
          })}
        </div>
      )}

      {/* Search */}
      <div style={{ padding: '0 20px 10px', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', left: 30, top: 8, color: 'rgba(255,255,255,0.2)', fontSize: 13, pointerEvents: 'none' }}>⌕</span>
        <input type="text" placeholder="Търси обект..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: '100%', padding: '8px 12px 8px 34px', background: 'rgba(255,255,255,0.03)', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.08)', borderRadius: 0, fontSize: 12, fontFamily: "'Outfit', system-ui, sans-serif", color: '#ddd', outline: 'none', transition: 'border-color 0.2s' }} onFocus={(e) => { e.currentTarget.style.borderBottomColor = `rgb(${zoneRgb[0]},${zoneRgb[1]},${zoneRgb[2]})`; }} onBlur={(e) => { e.currentTarget.style.borderBottomColor = 'rgba(255,255,255,0.08)'; }} />
      </div>

      {/* Content — zone mode or category mode */}
      <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
        {isZoneMode ? (
          <ZoneContent zone={minimapZone ?? ''} type={minimapType ?? ''} search={search} onDetail={handleItemDetail} rgb={zoneRgb} selectedLabel={selectedItemLabel} />
        ) : (
          <>
            {activeCategory === 'solar-system' && <SolarSystemContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} selectedLabel={selectedItemLabel} />}
            {activeCategory === 'constellations' && <ConstellationsContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
            {activeCategory === 'deep-space' && <DeepSpaceContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
            {activeCategory === 'missions' && <MissionsContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
          </>
        )}
      </div>
    </div>
  );
}


// ─── Zone mode helpers ──────────────────────────────────────────────────────

function resolveZoneName(zone: string, type: string): string {
  if (type === 'solar') return 'Слънчева система';
  if (type === 'constellation') {
    const abbr = zone.replace(/^const-/, '');
    return CONSTELLATION_NAMES_BG[abbr] ?? abbr;
  }
  if (type === 'system') {
    const sysId = zone.replace(/^sys-/, '');
    const sys = STAR_SYSTEMS[sysId];
    return sys?.nameBg ?? sysId;
  }
  return zone;
}

type ObjectType = 'planet' | 'star' | 'constellation' | 'mission' | 'dso' | 'sun' | 'moon';

function ZoneContent({ zone, type, search, onDetail, rgb, selectedLabel }: {
  zone: string;
  type: string;
  search: string;
  onDetail: (label: string, type?: ObjectType) => void;
  rgb: [number, number, number];
  selectedLabel: string | null;
}) {
  if (type === 'solar') {
    return <SolarSystemContent search={search} onDetail={onDetail} rgb={rgb} selectedLabel={selectedLabel} />;
  }
  if (type === 'constellation') {
    const abbr = zone.replace(/^const-/, '');
    return <ConstellationZoneContent abbr={abbr} search={search} onDetail={onDetail} rgb={rgb} />;
  }
  if (type === 'system') {
    const sysId = zone.replace(/^sys-/, '');
    return <SystemZoneContent systemId={sysId} search={search} onDetail={onDetail} rgb={rgb} />;
  }
  return null;
}

/** Constellation zone — stars in this constellation + educational items */
function ConstellationZoneContent({ abbr, search, onDetail, rgb }: {
  abbr: string; search: string; onDetail: (label: string, type?: ObjectType) => void; rgb: [number, number, number];
}) {
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();
  const constellationName = CONSTELLATION_NAMES_BG[abbr] ?? abbr;

  // Stars in this constellation — abbr is stable per mount
  const matchedStars = useMemo(() => {
    const stars = CONSTELLATION_ZONE_STARS[abbr] ?? [];
    return stars.map((zs) => {
      const bright = BRIGHT_STARS.find((e) => e.hr === zs.hr);
      return { nameBg: zs.nameBg, hr: zs.hr, magnitude: bright?.magnitude ?? 0 };
    }).filter((s) => q.length < 2 || s.nameBg.toLowerCase().includes(q));
  }, [abbr, q]);

  return (
    <div style={{ padding: '12px 0' }}>
      {/* Constellation header */}
      <div style={{ padding: '4px 20px' }}>
        <button
          onClick={() => onDetail(constellationName, 'constellation')}
          style={{ background: 'none', border: 'none', color: hoverColor, cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: 0, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'opacity 0.15s' }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7'; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
        >⟡ {constellationName}</button>
      </div>
      <div style={{ padding: '4px 20px 8px' }}><AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} /></div>

      {/* ОБЕКТИ — stars */}
      <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">ЯРКИ ЗВЕЗДИ</span></div>
      {matchedStars.map((star) => (
        <button
          key={star.hr}
          onClick={() => onDetail(star.nameBg, 'star')}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: 'none', border: 'none', color: '#e8e8ed', cursor: 'pointer', transition: 'background 0.15s, color 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#e8e8ed'; }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, flexShrink: 0 }} />
          <span style={{ flex: 1, fontWeight: 500 }}>★ {star.nameBg}</span>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>mag {star.magnitude.toFixed(1)}</span>
        </button>
      ))}
      {matchedStars.length === 0 && (
        <div style={{ padding: '10px 20px', fontSize: 12, color: 'rgba(255,255,255,0.25)' }}>Няма данни за звезди</div>
      )}

      {/* НАУЧИ ОЩЕ */}
      <div style={{ padding: '4px 20px 8px', marginTop: 8 }}><AnimatedDashedLine color={hoverColor} opacity={0.08} speed={2} /></div>
      <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">НАУЧИ ОЩЕ</span></div>
      <button
        onClick={() => onDetail(constellationName, 'constellation')}
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
      >
        <span style={{ width: 6, height: 6, borderRadius: '50%', border: `1px solid rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.4)`, flexShrink: 0 }} />
        <span>Митология</span>
      </button>
    </div>
  );
}

/** Star system zone — stars + exoplanets */
function SystemZoneContent({ systemId, search, onDetail, rgb }: {
  systemId: string; search: string; onDetail: (label: string, type?: ObjectType) => void; rgb: [number, number, number];
}) {
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();
  const sys = STAR_SYSTEMS[systemId];
  if (!sys) return <div style={{ padding: '20px', color: 'rgba(255,255,255,0.3)' }}>Системата не е намерена</div>;

  const filteredStars = sys.stars.filter((s) => q.length < 2 || s.nameBg.toLowerCase().includes(q));
  const filteredPlanets = sys.planets.filter((p) => q.length < 2 || p.nameBg.toLowerCase().includes(q));

  return (
    <div style={{ padding: '12px 0' }}>
      {/* System header */}
      <div style={{ padding: '4px 20px' }}>
        <button
          onClick={() => onDetail(sys.nameBg, 'star')}
          style={{ background: 'none', border: 'none', color: hoverColor, cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: 0, fontFamily: "'Outfit', system-ui, sans-serif", transition: 'opacity 0.15s' }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7'; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
        >✦ {sys.nameBg}</button>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 2, fontFamily: "'JetBrains Mono', monospace" }}>{sys.distanceLy.toFixed(1)} св.г.</div>
      </div>
      <div style={{ padding: '4px 20px 8px' }}><AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} /></div>

      {/* ОБЕКТИ — stars */}
      <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">ЗВЕЗДИ</span></div>
      {filteredStars.map((star) => (
        <button
          key={star.name}
          onClick={() => onDetail(star.nameBg, 'star')}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: 'none', border: 'none', color: '#e8e8ed', cursor: 'pointer', transition: 'background 0.15s, color 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#e8e8ed'; }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoverColor, flexShrink: 0 }} />
          <span style={{ flex: 1, fontWeight: 500 }}>{star.nameBg}</span>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>{star.type}</span>
        </button>
      ))}

      {/* НАУЧИ ОЩЕ — exoplanets */}
      {filteredPlanets.length > 0 && (
        <>
          <div style={{ padding: '4px 20px 8px', marginTop: 8 }}><AnimatedDashedLine color={hoverColor} opacity={0.08} speed={2} /></div>
          <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">ЕКЗОПЛАНЕТИ</span></div>
          {filteredPlanets.map((planet) => (
            <button
              key={planet.name}
              onClick={() => onDetail(planet.nameBg, 'planet')}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', border: planet.habitable ? '1px solid #4ade80' : `1px solid rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.4)`, background: planet.habitable ? 'rgba(74,222,128,0.3)' : 'transparent', flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{planet.nameBg}</span>
              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.30)', fontFamily: "'JetBrains Mono', monospace" }}>{planet.orbitRadius.toFixed(2)} AU</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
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

function SolarSystemContent({ search, onDetail, rgb, selectedLabel }: { search: string; onDetail: (label: string, type?: SelectedObject['type']) => void; rgb: [number, number, number]; selectedLabel: string | null }) {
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


  const handlePlanetHover = useCallback((planetName: string | null) => {
    useAppStore.getState().setHighlightedObject(
      planetName ? { type: 'planet', id: planetName } : null,
    );
  }, []);

  const handlePlanetNav = useCallback((planet: typeof PLANETS[number]) => {
    const store = useAppStore.getState();
    // If user is NOT in galaxy scene, show preview hologram
    if (store.activeScene.type !== 'galaxy') {
      store.setPreviewTarget(planet);
      return;
    }
    // Fly directly — no NavigationSelector popup
    const target = buildPlanetNavTarget(planet);
    store.selectPlanet(planet);
    store.setHighlightedObject({ type: 'planet', id: planet.name });
    flyToTarget(target);
  }, []);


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
        const r = rgb[0], g = rgb[1], b = rgb[2];
        // Planet dot colors
        const dotColors: Record<string, string> = { Mercury: '#b0a898', Venus: '#dcc080', Earth: '#4a9ad0', Mars: '#d07040', Jupiter: '#c8a870', Saturn: '#c8b070', Uranus: '#80c8d0', Neptune: '#4060c0' };
        const dotColor = dotColors[planet.name] ?? '#888';
        return (
          <div key={planet.name} className="nav-item-fly" style={{ position: 'relative' }}>
            <button
              ref={(el) => { planetRowRefs.current[planet.name] = el; }}
              onClick={() => { onDetail(planet.nameBg); useAppStore.getState().selectPlanet(planet); }}
              onMouseEnter={() => { handlePlanetHover(planet.name); }}
              onMouseLeave={() => { handlePlanetHover(null); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: isSelected ? `radial-gradient(ellipse at 30% 50%, rgba(${r},${g},${b},0.06), transparent)` : 'none', border: 'none', borderLeft: isSelected ? `2px solid rgb(${r},${g},${b})` : '2px solid transparent', color: isSelected ? '#fff' : '#e8e8ed', cursor: 'pointer', transition: 'background 0.15s', fontSize: 14, textAlign: 'left', fontFamily: "'Outfit', system-ui, sans-serif" }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
              <span style={{ flex: 1, fontWeight: 500 }}>{planet.nameBg}</span>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{planet.info.diameter}{planet.info.moons > 0 ? ` · ${planet.info.moons}` : ''}</span>
              <span
                className="glow-text"
                style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', fontFamily: "'JetBrains Mono', monospace", color: `rgb(${r},${g},${b})`, cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s', '--ne-r': String(r), '--ne-g': String(g), '--ne-b': String(b) } as CSSProperties}
                onClick={(e) => { e.stopPropagation(); handlePlanetNav(planet); }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '0'; }}
              >ЛЕТИ</span>
            </button>
            {/* Gradient separator */}
            <div style={{ height: 1, marginLeft: 36, marginRight: 20, background: 'linear-gradient(to right, rgba(255,255,255,0.04), transparent)' }} />
            {/* Laser line on ЛЕТИ hover */}
            <div className="laser-line" style={{ '--ne-r': String(r), '--ne-g': String(g), '--ne-b': String(b) } as CSSProperties} />
          </div>
        );
      })}

      {/* Dwarf planets */}
      <SsSection title="ПЛАНЕТИ ДЖУДЖЕТА" entries={dwarfPlanets} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />

      {/* Asteroids */}
      <SsSection title="АСТЕРОИДИ" entries={asteroids} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />

      {/* Comets */}
      <SsSection title="КОМЕТИ" entries={comets} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />

      {/* Belts & regions */}
      <SsSection title="ПОЯСИ И РЕГИОНИ" entries={belts} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />

      {/* Meteors */}
      <SsSection title="МЕТЕОРИ И ПОТОЦИ" entries={meteors} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />

      {/* Notable moons */}
      <SsSection title="ЗАБЕЛЕЖИТЕЛНИ ЛУНИ" entries={moons} search={q} hoverColor={hoverColor} hoverBg={hoverBg} rgb={rgb} onSelect={(id) => onDetail(COSMIC_NAMES_BG[id] ?? id, 'dso')} />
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
      <div className="readout-section" style={{ padding: '2px 20px' }}><span className="readout-section-title">{title}</span></div>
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
