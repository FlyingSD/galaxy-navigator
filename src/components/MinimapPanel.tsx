/**
 * MinimapPanel — Left DOM panel showing objects in the selected globe zone.
 *
 * Appears when user clicks a marker on the holographic minimap.
 * Two sections: "ОБЕКТИ" (3D objects, flyable) and "НАУЧИ ОЩЕ" (read-only, opens Codex).
 * Reuses glass.css design tokens and MainHUD visual style.
 */
import { useMemo, useCallback, type CSSProperties } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { useMinimapStore } from '../stores/useMinimapStore';
import { usePanelStore, type SelectedObject } from '../stores/usePanelStore';
import { CONSTELLATION_NAMES_BG } from '../data/constellationNames';
import { STAR_SYSTEMS, HR_TO_SYSTEM } from '../data/starSystems';
import { PLANETS } from '../data/planets';
import { BRIGHT_STARS } from '../data/brightStars';
import { flyToTarget } from '../core/flyTo';
import { flyToConstellation, flyToBrightStar } from '../core/navigationHandlers';
import { planetPositions } from '../core/planetPositions';
import * as THREE from 'three';

// ── Types ────────────────────────────────────────────────────────────────

interface ZoneItem {
  label: string;
  type: SelectedObject['type'];
  rgb: [number, number, number];
  flyable: boolean;
  onFly?: () => void;
}

// ── Color configs per zone type ──────────────────────────────────────────

const ZONE_COLORS: Record<string, { rgb: [number, number, number]; label: string }> = {
  solar: { rgb: [62, 218, 224], label: 'СЛЪНЧЕВА СИСТЕМА' },
  constellation: { rgb: [232, 168, 64], label: 'СЪЗВЕЗДИЕ' },
  system: { rgb: [62, 218, 224], label: 'ЗВЕЗДНА СИСТЕМА' },
};

// ── Data builders ────────────────────────────────────────────────────────

function _buildSolarItems(): { flyable: ZoneItem[]; readOnly: ZoneItem[] } {
  const flyable: ZoneItem[] = [];
  const readOnly: ZoneItem[] = [];

  // Sun
  flyable.push({
    label: 'Слънце',
    type: 'sun',
    rgb: [62, 218, 224],
    flyable: true,
    onFly: () => flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце' }),
  });

  // Planets
  for (const planet of PLANETS) {
    flyable.push({
      label: planet.nameBg ?? planet.name,
      type: 'planet',
      rgb: [62, 218, 224],
      flyable: true,
      onFly: () => {
        const pos = planetPositions.get(planet.name);
        if (pos) {
          flyToTarget({
            position: pos.clone().add(new THREE.Vector3(0, planet.radius * 3, planet.radius * 5)),
            lookAt: pos.clone(),
            label: planet.nameBg ?? planet.name,
          });
        }
        useAppStore.getState().selectPlanet(planet);
      },
    });
  }

  // Read-only educational items
  readOnly.push(
    { label: 'Астероидни пояси', type: 'dso', rgb: [62, 218, 224], flyable: false },
    { label: 'Комети и метеори', type: 'dso', rgb: [62, 218, 224], flyable: false },
    { label: 'МКС (мисия)', type: 'mission', rgb: [74, 222, 128], flyable: false },
    { label: 'JWST (мисия)', type: 'mission', rgb: [74, 222, 128], flyable: false },
  );

  return { flyable, readOnly };
}

function buildConstellationItems(abbr: string): { flyable: ZoneItem[]; readOnly: ZoneItem[] } {
  const flyable: ZoneItem[] = [];
  const readOnly: ZoneItem[] = [];

  // Find bright stars in this constellation
  // Match by constellation field or by checking HR_TO_SYSTEM
  for (const star of BRIGHT_STARS) {
    flyable.push({
      label: star.nameBg,
      type: 'star',
      rgb: [232, 168, 64],
      flyable: true,
      onFly: () => flyToBrightStar(star.position, star.hr),
    });
  }

  // Limit to first 8 stars
  flyable.splice(8);

  // Constellation itself as flyable
  flyable.unshift({
    label: CONSTELLATION_NAMES_BG[abbr] ?? abbr,
    type: 'constellation',
    rgb: [232, 168, 64],
    flyable: true,
    onFly: () => flyToConstellation(abbr),
  });

  readOnly.push({
    label: 'Митология',
    type: 'constellation',
    rgb: [232, 168, 64],
    flyable: false,
  });

  return { flyable, readOnly };
}

function buildSystemItems(zoneId: string): { flyable: ZoneItem[]; readOnly: ZoneItem[] } {
  const flyable: ZoneItem[] = [];
  const readOnly: ZoneItem[] = [];

  // Extract system id from zone id (format: "sys-alpha-centauri")
  const sysId = zoneId.replace(/^sys-/, '');
  const sys = STAR_SYSTEMS[sysId];

  if (sys) {
    // Stars
    for (const star of sys.stars) {
      flyable.push({
        label: star.nameBg,
        type: 'star',
        rgb: [62, 218, 224],
        flyable: true,
        onFly: () => {
          const hr = Object.entries(HR_TO_SYSTEM).find(([, id]) => id === sysId)?.[0];
          if (hr) {
            const brightStar = BRIGHT_STARS.find((s) => s.hr === Number(hr));
            if (brightStar) flyToBrightStar(brightStar.position, brightStar.hr);
          }
        },
      });
    }

    // Planets
    for (const planet of sys.planets) {
      const habLabel = planet.habitable ? ' 🟢' : '';
      readOnly.push({
        label: `${planet.nameBg}${habLabel}`,
        type: 'planet',
        rgb: planet.habitable ? [74, 222, 128] : [62, 218, 224],
        flyable: false,
      });
    }
  }

  return { flyable, readOnly };
}

// ── Component ────────────────────────────────────────────────────────────

export function MinimapPanel() {
  const selectedConstellation = useMinimapStore((s) => s.selectedConstellation);
  const selectedSystem = useMinimapStore((s) => s.selectedSystem);
  const drillLevel = useMinimapStore((s) => s.drillLevel);

  // Derive zone type from drill level
  const minimapZoneType = drillLevel === 'constellation' ? 'constellation' : drillLevel === 'system' ? 'system' : null;
  const minimapSelectedZone = minimapZoneType === 'constellation'
    ? (selectedConstellation ? `const-${selectedConstellation}` : null)
    : minimapZoneType === 'system'
      ? (selectedSystem ? `sys-${selectedSystem}` : null)
      : null;

  const items = useMemo(() => {
    if (!minimapSelectedZone || !minimapZoneType) return null;
    switch (minimapZoneType) {
      case 'constellation': {
        // Extract abbr from zone id (format: "const-Ori")
        const abbr = minimapSelectedZone.replace(/^const-/, '');
        return buildConstellationItems(abbr);
      }
      case 'system':
        return buildSystemItems(minimapSelectedZone);
      default:
        return null;
    }
  }, [minimapSelectedZone, minimapZoneType]);

  if (!items || !minimapZoneType) return null;

  const zoneConfig = ZONE_COLORS[minimapZoneType] ?? ZONE_COLORS.solar;
  const [r, g, b] = zoneConfig.rgb;

  // Zone title
  let title = zoneConfig.label;
  if (minimapZoneType === 'constellation' && minimapSelectedZone) {
    const abbr = minimapSelectedZone.replace(/^const-/, '');
    title = CONSTELLATION_NAMES_BG[abbr] ?? abbr;
  } else if (minimapZoneType === 'system' && minimapSelectedZone) {
    const sysId = minimapSelectedZone.replace(/^sys-/, '');
    const sys = STAR_SYSTEMS[sysId];
    title = sys?.nameBg ?? sysId;
  }

  return (
    <MinimapPanelInner
      title={title}
      zoneType={minimapZoneType}
      r={r} g={g} b={b}
      flyable={items.flyable}
      readOnly={items.readOnly}
    />
  );
}

interface InnerProps {
  title: string;
  zoneType: string;
  r: number; g: number; b: number;
  flyable: ZoneItem[];
  readOnly: ZoneItem[];
}

function MinimapPanelInner({ title, zoneType, r, g, b, flyable, readOnly }: InnerProps) {
  const handleItemClick = useCallback((item: ZoneItem) => {
    usePanelStore.getState().selectObject({
      label: item.label,
      type: item.type,
      rgb: item.rgb,
    });
  }, []);

  const handleClose = useCallback(() => {
    useMinimapStore.getState().drillBack();
  }, []);

  const panelStyle: CSSProperties = {
    position: 'absolute',
    bottom: 120,
    left: 16,
    width: 280,
    maxHeight: 'calc(100vh - 240px)',
    zIndex: 35,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    pointerEvents: 'auto',
    color: '#e0e0e0',
    background: 'var(--panel-bg)',
    borderRadius: 'var(--panel-radius)',
    border: '1px solid var(--panel-border)',
    clipPath: 'polygon(0 0, 100% 0, 100% 15%, 92% 25%, 92% 75%, 100% 85%, 100% 100%, 0 100%)',
    animation: 'hud-slide-left 0.3s ease-out',
  };

  const typeLabel = zoneType === 'constellation' ? 'СЪЗВЕЗДИЕ' : zoneType === 'system' ? 'ЗВЕЗДНА СИСТЕМА' : 'СИСТЕМА';

  return (
    <div data-ui-panel="minimap-panel" style={panelStyle}>
      {/* Neon edge */}
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: `rgb(${r},${g},${b})`, zIndex: 2, boxShadow: `0 0 12px rgba(${r},${g},${b},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, left: 3, bottom: 0, width: 20, background: `linear-gradient(to right, rgba(${r},${g},${b},0.25), transparent)`, zIndex: 1, pointerEvents: 'none' }} />

      {/* Header */}
      <div style={{ padding: '14px 18px 10px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: `rgba(${r},${g},${b},0.6)`, fontFamily: "'JetBrains Mono', monospace" }}>{typeLabel}</span>
          <button onClick={handleClose} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)', fontSize: 14, cursor: 'pointer', padding: '2px 4px', transition: 'color 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; }} title="Затвори">✕</button>
        </div>
        <div style={{ fontSize: 14, fontWeight: 700, color: `rgb(${r},${g},${b})`, marginTop: 4, textShadow: `0 0 12px rgba(${r},${g},${b},0.3)` }}>{title}</div>
      </div>

      {/* Content — scrollable */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 18px 14px' }}>
        {/* ОБЕКТИ section */}
        {flyable.length > 0 && (
          <>
            <div style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.25)', margin: '8px 0 6px', fontFamily: "'JetBrains Mono', monospace" }}>ОБЕКТИ</div>
            {flyable.map((item) => (
              <ItemRow key={item.label} item={item} r={r} g={g} b={b} onClick={() => handleItemClick(item)} />
            ))}
          </>
        )}

        {/* НАУЧИ ОЩЕ section */}
        {readOnly.length > 0 && (
          <>
            <div style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.18)', margin: '12px 0 6px', fontFamily: "'JetBrains Mono', monospace" }}>НАУЧИ ОЩЕ</div>
            {readOnly.map((item) => (
              <ItemRow key={item.label} item={item} r={r} g={g} b={b} onClick={() => handleItemClick(item)} hollow />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

// ── Item row ─────────────────────────────────────────────────────────────

interface ItemRowProps {
  item: ZoneItem;
  r: number; g: number; b: number;
  onClick: () => void;
  hollow?: boolean;
}

function ItemRow({ item, r, g, b, onClick, hollow }: ItemRowProps) {
  const dotStyle: CSSProperties = {
    width: 6,
    height: 6,
    borderRadius: '50%',
    flexShrink: 0,
    background: hollow ? 'transparent' : `rgb(${r},${g},${b})`,
    border: hollow ? `1px solid rgba(${r},${g},${b},0.4)` : 'none',
    boxShadow: hollow ? 'none' : `0 0 6px rgba(${r},${g},${b},0.3)`,
  };

  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '5px 4px',
        cursor: 'pointer',
        borderRadius: 3,
        transition: 'background 0.15s',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = `rgba(${r},${g},${b},0.06)`; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <div style={dotStyle} />
      <span style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,0.7)', fontFamily: "'Outfit', system-ui, sans-serif" }}>{item.label}</span>
    </div>
  );
}
