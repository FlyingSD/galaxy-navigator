import { useCallback, useEffect, useRef, useMemo, type CSSProperties } from 'react';
import * as THREE from 'three';
import { usePanelStore, type SelectedObject, type PanelState } from '../../stores/usePanelStore';
import { useMinimapStore } from '../../stores/useMinimapStore';
import { useAppStore } from '../../stores/useAppStore';
import { flyToTarget } from '../../core/flyTo';
import { PLANETS } from '../../data/planets';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { planetPositions } from '../../core/planetPositions';
import { MISSIONS } from './MissionsContent';
import { NEBULAE } from '../../data/nebulae';

export type Category = 'solar-system' | 'constellations' | 'deep-space' | 'missions';

interface CategoryDef { id: Category; label: string; icon: string; rgb: [number, number, number]; }

const CATEGORIES: CategoryDef[] = [
  { id: 'solar-system',   label: 'Слънчева система', icon: '☉', rgb: [62, 218, 224] },
  { id: 'constellations', label: 'Съзвездия',        icon: '⟡', rgb: [232, 168, 64] },
  { id: 'deep-space',     label: 'Дълбок космос',    icon: '✦', rgb: [224, 96, 85] },
  { id: 'missions',       label: 'Мисии',             icon: '△', rgb: [74, 222, 128] },
];

// ── Constellation data (inline for dropdown — top 27) ─────────────────────

const ZODIAC_ABBRS = new Set([
  'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir',
  'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc',
]);

const FAMOUS_ABBRS = new Set([
  'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Aql', 'Lyr',
  'And', 'Per', 'Peg', 'Dra', 'Her', 'CMa', 'Cru', 'Cen',
]);

const TOP_CONSTELLATIONS: { abbr: string; nameBg: string }[] = (() => {
  const seen = new Set<string>();
  const result: { abbr: string; nameBg: string }[] = [];
  for (const [abbr, nameBg] of Object.entries(CONSTELLATION_NAMES_BG)) {
    const base = abbr.replace(/[12]$/, '');
    if (seen.has(base)) continue;
    seen.add(base);
    if (ZODIAC_ABBRS.has(base) || FAMOUS_ABBRS.has(base)) {
      result.push({ abbr: base, nameBg });
    }
  }
  return result.sort((a, b) => a.nameBg.localeCompare(b.nameBg, 'bg'));
})();

// ── Component ─────────────────────────────────────────────────────────────

export function MainHUD() {
  const atlasState: PanelState = usePanelStore((s) => s.panels.atlas);
  const panelRef = useRef<HTMLDivElement>(null);

  // Planet dot colors
  const dotColors: Record<string, string> = { Mercury: '#b0a898', Venus: '#dcc080', Earth: '#4a9ad0', Mars: '#d07040', Jupiter: '#c8a870', Saturn: '#c8b070', Uranus: '#80c8d0', Neptune: '#4060c0' };

  const handleItemDetail = useCallback((label: string, type: SelectedObject['type'] = 'planet', catId?: Category) => {
    const catDef = CATEGORIES.find((c) => c.id === (catId ?? 'solar-system'));
    const rgb = catDef?.rgb ?? [62, 218, 224] as [number, number, number];
    usePanelStore.getState().selectObject({ label, type, rgb });
    // Close dropdown after selection (quick-menu pattern)
    usePanelStore.getState().minimize('atlas');
  }, []);

  const handlePlanetHover = useCallback((planetName: string | null) => {
    useAppStore.getState().setHighlightedObject(
      planetName ? { type: 'planet', id: planetName } : null,
    );
    if (useMinimapStore.getState().visible) {
      useMinimapStore.getState().highlight(planetName ? `planet-${planetName}` : null);
    }
  }, []);

  const handlePlanetNav = useCallback((planet: typeof PLANETS[number]) => {
    const store = useAppStore.getState();
    if (store.activeScene.type !== 'galaxy') {
      store.setPreviewTarget(planet);
      return;
    }
    const target = buildPlanetNavTarget(planet);
    store.selectPlanet(planet);
    store.setHighlightedObject({ type: 'planet', id: planet.name });
    flyToTarget(target);
  }, []);

  // Active missions (top 8 for dropdown)
  const activeMissions = useMemo(
    () => MISSIONS.filter((m) => m.status === 'active').slice(0, 10),
    [],
  );

  // Top nebulae
  const topNebulae = useMemo(
    () => NEBULAE.slice(0, 10),
    [],
  );

  // Pulse on minimized icon when 3D planet clicked
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const pulseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selectedPlanet && atlasState === 'minimized' && pulseRef.current) {
      const el = pulseRef.current;
      el.animate([
        { boxShadow: '0 0 0 rgba(62,218,224,0)' },
        { boxShadow: '0 0 18px rgba(62,218,224,0.5)' },
        { boxShadow: '0 0 0 rgba(62,218,224,0)' },
      ], { duration: 800, easing: 'ease-in-out' });
    }
  }, [selectedPlanet, atlasState]);

  if (atlasState === 'hidden') return null;

  // When open, WorkspacePanel renders the full overlay — MainHUD only shows minimized bar
  if (atlasState === 'open') return null;

  // ── Minimized ─────────────────────────────────────────────────────────

  if (atlasState === 'minimized') {
    return (
      <div
        data-ui-panel="navigator-mini"
        style={{
          position: 'absolute', top: 6, left: '50%', transform: 'translateX(-50%)',
          zIndex: 35, display: 'flex', alignItems: 'center', gap: 2,
          pointerEvents: 'auto', borderRadius: 8,
          background: 'rgba(6,10,18,0.75)',
          border: '1px solid rgba(255,255,255,0.06)',
          padding: '4px 6px',
          backdropFilter: 'blur(12px)',
        }}
      >
        {CATEGORIES.map((cat) => (
          <button
            ref={cat.id === 'solar-system' ? pulseRef : undefined}
            key={cat.id}
            onClick={() => usePanelStore.getState().open('atlas')}
            style={{
              width: 30, height: 30, display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 14, borderRadius: 6,
              background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.3)', cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = `rgb(${cat.rgb[0]},${cat.rgb[1]},${cat.rgb[2]})`;
              e.currentTarget.style.background = `rgba(${cat.rgb[0]},${cat.rgb[1]},${cat.rgb[2]},0.08)`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'rgba(255,255,255,0.3)';
              e.currentTarget.style.background = 'none';
            }}
            title={cat.label}
          >{cat.icon}</button>
        ))}
      </div>
    );
  }

  // ── Open — Dropdown ────────────────────────────────────────────────────

  return (
    <div
      ref={panelRef}
      data-ui-panel="navigator"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '32vh',
        minHeight: 260,
        maxHeight: 420,
        zIndex: 40,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        pointerEvents: 'auto',
        color: '#e0e0e0',
        background: 'rgba(6,10,18,0.97)',
        borderBottom: '1px solid rgba(62,218,224,0.12)',
        boxShadow: '0 4px 32px rgba(0,0,0,0.6), 0 1px 0 rgba(62,218,224,0.08)',
        backdropFilter: 'blur(20px)',
        fontFamily: "'Outfit', system-ui, sans-serif",
      }}
    >
      {/* Header row */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 24px 10px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        flexShrink: 0,
      }}>
        <span style={{
          fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
          textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)',
          fontFamily: "'JetBrains Mono', monospace",
        }}>НАВИГАТОР</span>
        <button
          onClick={() => usePanelStore.getState().minimize('atlas')}
          style={{
            background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)',
            fontSize: 18, cursor: 'pointer', padding: '0 4px',
            transition: 'color 0.15s', lineHeight: 1,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
          title="Затвори"
        >×</button>
      </div>

      {/* 4-column grid */}
      <div style={{
        flex: 1,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 0,
        overflow: 'hidden',
        padding: '0 8px',
      }}>
        {/* ═══ Column 1: Слънчева система ═══ */}
        <DropdownColumn title="Слънчева система" rgb={CATEGORIES[0].rgb}>
          {PLANETS.map((planet) => (
            <DropdownItem
              key={planet.name}
              label={planet.nameBg ?? planet.name}
              detail={planet.info.diameter}
              dotColor={dotColors[planet.name] ?? '#888'}
              onClick={() => { handleItemDetail(planet.nameBg ?? planet.name, 'planet', 'solar-system'); useAppStore.getState().selectPlanet(planet); }}
              onMouseEnter={() => handlePlanetHover(planet.name)}
              onMouseLeave={() => handlePlanetHover(null)}
              flyLabel="ЛЕТИ"
              onFly={() => handlePlanetNav(planet)}
              rgb={CATEGORIES[0].rgb}
            />
          ))}
        </DropdownColumn>

        {/* ═══ Column 2: Съзвездия ═══ */}
        <DropdownColumn title="Съзвездия" rgb={CATEGORIES[1].rgb} count={88}>
          {TOP_CONSTELLATIONS.map((c) => (
            <DropdownItem
              key={c.abbr}
              label={c.nameBg}
              dotColor={`rgb(${CATEGORIES[1].rgb.join(',')})`}
              onClick={() => handleItemDetail(c.nameBg, 'constellation', 'constellations')}
              rgb={CATEGORIES[1].rgb}
            />
          ))}
        </DropdownColumn>

        {/* ═══ Column 3: Дълбок космос ═══ */}
        <DropdownColumn title="Дълбок космос" rgb={CATEGORIES[2].rgb} count={NEBULAE.length}>
          {topNebulae.map((neb) => (
            <DropdownItem
              key={neb.id}
              label={neb.nameBg}
              detail={neb.catalog}
              dotColor={`rgb(${CATEGORIES[2].rgb.join(',')})`}
              onClick={() => handleItemDetail(neb.nameBg, 'dso', 'deep-space')}
              rgb={CATEGORIES[2].rgb}
            />
          ))}
        </DropdownColumn>

        {/* ═══ Column 4: Мисии ═══ */}
        <DropdownColumn title="Мисии" rgb={CATEGORIES[3].rgb} count={MISSIONS.length}>
          {activeMissions.map((m) => (
            <DropdownItem
              key={m.id}
              label={m.nameBg}
              detail={m.target}
              dotColor={`rgb(${CATEGORIES[3].rgb.join(',')})`}
              onClick={() => handleItemDetail(m.nameBg, 'mission', 'missions')}
              rgb={CATEGORIES[3].rgb}
            />
          ))}
        </DropdownColumn>
      </div>
    </div>
  );
}

// ── Dropdown subcomponents ─────────────────────────────────────────────────

function DropdownColumn({ title, rgb, count, children }: {
  title: string;
  rgb: [number, number, number];
  count?: number;
  children: React.ReactNode;
}) {
  const color = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      borderRight: '1px solid rgba(255,255,255,0.04)',
      overflow: 'hidden',
    }}>
      {/* Column header */}
      <div style={{
        padding: '12px 16px 8px',
        fontSize: 12, fontWeight: 700, letterSpacing: '0.06em',
        color, textTransform: 'uppercase',
        fontFamily: "'JetBrains Mono', monospace",
        flexShrink: 0,
      }}>
        {title}
      </div>

      {/* Scrollable items */}
      <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0 4px 8px' }}>
        {children}
      </div>

      {/* Footer count */}
      {count != null && (
        <div style={{
          padding: '6px 16px', flexShrink: 0,
          borderTop: '1px solid rgba(255,255,255,0.04)',
          fontSize: 11, color: 'rgba(255,255,255,0.25)',
          fontFamily: "'JetBrains Mono', monospace",
        }}>
          {count} обекта
        </div>
      )}
    </div>
  );
}

function DropdownItem({ label, detail, dotColor, onClick, onMouseEnter, onMouseLeave, flyLabel, onFly, rgb }: {
  label: string;
  detail?: string;
  dotColor: string;
  onClick: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  flyLabel?: string;
  onFly?: () => void;
  rgb: [number, number, number];
}) {
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  return (
    <div className="nav-item-fly" style={{ position: 'relative' }}>
      <button
        onClick={onClick}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
          onMouseEnter?.();
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'none';
          onMouseLeave?.();
        }}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '7px 12px', width: '100%',
          background: 'none', border: 'none', borderRadius: 4,
          color: '#d8d8dd', cursor: 'pointer',
          transition: 'background 0.12s',
          fontSize: 13, textAlign: 'left',
          fontFamily: "'Outfit', system-ui, sans-serif",
        }}
      >
        <span style={{ width: 5, height: 5, borderRadius: '50%', background: dotColor, opacity: 0.6, flexShrink: 0 }} />
        <span style={{ flex: 1, fontWeight: 400 }}>{label}</span>
        {detail && (
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{detail}</span>
        )}
        {flyLabel && onFly && (
          <span
            className="glow-text"
            style={{
              flexShrink: 0, fontSize: 11, fontWeight: 700,
              letterSpacing: '0.1em', fontFamily: "'JetBrains Mono', monospace",
              color: hoverColor, cursor: 'pointer',
              opacity: 0.4, transition: 'opacity 0.15s',
            } as CSSProperties}
            onClick={(e) => { e.stopPropagation(); onFly(); }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '0'; }}
          >{flyLabel}</span>
        )}
      </button>
    </div>
  );
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function buildPlanetNavTarget(planet: typeof PLANETS[number]) {
  const realPos = planetPositions.get(planet.name);
  if (realPos) {
    const pos = new THREE.Vector3(realPos.x, planet.radius * 2.5, realPos.z + planet.radius * 4);
    return { position: pos, lookAt: realPos.clone(), label: planet.nameBg, planetName: planet.name };
  }
  const pos = new THREE.Vector3(0, planet.radius * 2, planet.distance + planet.radius * 3);
  return { position: pos, lookAt: new THREE.Vector3(0, 0, planet.distance), label: planet.nameBg, planetName: planet.name };
}
