import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { usePanelStore } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { StellarCodex, type CodexMeta } from './StellarCodex';
import { UniversalSearch, type SearchResult } from './UniversalSearch';
import { flyToTarget } from '../../core/flyTo';
import { flyToConstellation, flyToBrightStar, flyToSystem } from '../../core/navigationHandlers';
import { getAllSystemsCached } from '../../data/exoplanetLoader';
import { PLANETS } from '../../data/planets';
import { planetPositions } from '../../core/planetPositions';
import { BRIGHT_STARS } from '../../data/brightStars';
import { STAR_SYSTEMS, HR_TO_SYSTEM } from '../../data/starSystems';
import { SPACECRAFT } from '../../components/Satellites';
import { type SpaceNode } from '../../core/spaceTree';
import { stars as HYG_STARS } from '../../core/starPositions';
import { getOrCreateSoloSystem } from '../../core/soloStarSystem';
import { isFlyable, findNodeByLabel, findParentByLabel } from '../../core/flyability';

// ── Chip colors by node type ───────────────────────────────────────────────

const CHIP_COLORS: Record<string, string> = {
  star: '#e8a840', system: '#3edae0', planet: '#4ade80',
  nebula: '#e06055', dso: '#e06055', constellation: '#e8a840',
  info: '#3edae0', galaxy: '#aa66ff',
};

const CHIP_ICONS: Record<string, string> = {
  star: '★', system: '☉', planet: '●', nebula: '◉',
  dso: '◎', constellation: '✦', info: 'ℹ',
};

const CHIP_TYPE_MAP: Record<string, 'planet' | 'star' | 'constellation' | 'dso' | 'moon'> = {
  star: 'star', system: 'star', planet: 'planet', moon: 'moon',
  nebula: 'dso', dso: 'dso', constellation: 'constellation',
  info: 'dso', galaxy: 'dso',
};

const RGB_BACK: Record<string, [number, number, number]> = {
  constellation: [232, 168, 64], system: [62, 218, 224], star: [232, 168, 64],
  planet: [74, 222, 128], nebula: [224, 96, 85], dso: [224, 96, 85],
  info: [62, 218, 224], galaxy: [170, 102, 255],
};

// isFlyable, findNodeByLabel, findParentByLabel imported from core/flyability.ts

export function DetailPanel() {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const codexState = usePanelStore((s) => s.panels.codex);
  const [meta, setMeta] = useState<CodexMeta>({ thumbnail: null, subtitle: null });
  const handleMeta = useCallback((m: CodexMeta) => setMeta(m), []);

  // Parent-based back navigation (tree hierarchy, not browser history)
  const parentNode = useMemo(
    () => selectedObject ? findParentByLabel(selectedObject.label) : null,
    [selectedObject],
  );

  const handleBack = useCallback(() => {
    if (!parentNode) return;
    const type = CHIP_TYPE_MAP[parentNode.type] ?? 'dso';
    const rgb = RGB_BACK[parentNode.type] ?? [62, 218, 224] as [number, number, number];
    usePanelStore.getState().selectObject({ label: parentNode.nameBg, type, rgb });
  }, [parentNode]);

  // Track whether the slide-in animation has already played (BUG #15).
  const hasAnimatedRef = useRef(false);
  useEffect(() => {
    if (!selectedObject || codexState === 'hidden') {
      hasAnimatedRef.current = false;
    }
  }, [selectedObject, codexState]);

  // Navigation handler — must be before early returns (Rules of Hooks)
  const handleNavigate = useCallback((mode: 'fly' | 'teleport') => {
    const obj = usePanelStore.getState().selectedObject;
    if (!obj) return;
    const { label: objLabel, type: objType } = obj;
    const instant = mode === 'teleport';
    const store = useAppStore.getState();
    const scene = store.activeScene.type;

    // Smart swap logic (mirrors POIPanel):
    // - Star-to-star with systemId: direct hop (no swapToGalaxy)
    // - Instant/teleport: never swapToGalaxy (handleFlightInit does scene swap)
    // - Planet/sun from detail: swapToGalaxy first
    // - Constellation from star-detail: swapToGalaxy first

    if (objType === 'star') {
      // 1. Try bright stars (have 3D position + HR)
      const star = BRIGHT_STARS.find((s) => s.nameBg === objLabel || s.name === objLabel);
      if (star) {
        if (!instant && (scene === 'constellation-detail' || (scene === 'star-detail' && !HR_TO_SYSTEM[star.hr]))) {
          store.swapToGalaxy();
        }
        flyToBrightStar(star.position, star.hr, instant);
        return;
      }
      // 2. Try curated star systems by name
      for (const [sysId, sys] of Object.entries(STAR_SYSTEMS)) {
        if (sys.nameBg === objLabel || sys.name === objLabel) {
          const hr = Object.entries(HR_TO_SYSTEM).find(([, id]) => id === sysId)?.[0];
          if (hr) {
            const bStar = BRIGHT_STARS.find((s) => s.hr === Number(hr));
            if (bStar) {
              if (!instant && scene !== 'galaxy' && scene !== 'star-detail') store.swapToGalaxy();
              flyToBrightStar(bStar.position, bStar.hr, instant);
              return;
            }
          }
        }
      }
      // 3. NASA exoplanet systems (4500+)
      const allSystems = getAllSystemsCached();
      if (allSystems) {
        const nasaSys = allSystems.find((s) => s.nameBg === objLabel || s.name === objLabel);
        if (nasaSys) {
          flyToSystem(nasaSys, instant);
          return;
        }
      }
      // 4. HYG catalog — create solo system and fly with StarDetail
      // Match by proper name OR by HR/HD designation (e.g. "HR3347", "HR 5404", "HD12345")
      const hrMatch = objLabel.match(/^HR\s?(\d+)$/i);
      const hdMatch = objLabel.match(/^HD\s?(\d+)$/i);
      const hygStar = HYG_STARS.find((s) =>
        s.name === objLabel
        || (hrMatch && s.hr === Number(hrMatch[1]))
        || (hdMatch && s.hd === Number(hdMatch[1]))
      );
      if (hygStar) {
        const sysId = getOrCreateSoloSystem(hygStar);
        const gp: [number, number, number] = [hygStar.x, hygStar.y, hygStar.z];
        if (!instant && scene === 'constellation-detail') store.swapToGalaxy();
        const starPos = new THREE.Vector3(gp[0], gp[1], gp[2]);
        const offset = starPos.clone().normalize().multiplyScalar(-40);
        flyToTarget({
          position: starPos.clone().add(offset),
          lookAt: starPos,
          label: objLabel,
          systemId: sysId,
          galaxyPosition: gp,
          instant,
        });
        return;
      }
      // 5. Star within a system — fly to parent system
      const starParent = findParentByLabel(objLabel);
      if (starParent?.type === 'system') {
        const hrEntry = Object.entries(HR_TO_SYSTEM).find(([, id]) => id === starParent.id);
        if (hrEntry) {
          const bStar = BRIGHT_STARS.find((s) => s.hr === Number(hrEntry[0]));
          if (bStar) {
            if (!instant && scene !== 'galaxy' && scene !== 'star-detail') store.swapToGalaxy();
            flyToBrightStar(bStar.position, bStar.hr, instant);
            return;
          }
        }
      }
    }

    // "Слънчева система" — fly to solar system overview
    if (objLabel === 'Слънчева система') {
      const needsReturn = scene !== 'galaxy';
      if (needsReturn && instant) store.swapToGalaxy();
      flyToTarget({ position: new THREE.Vector3(0, 60, 160), lookAt: new THREE.Vector3(0, 0, 0), label: 'Слънчева система', instant, returnToGalaxy: needsReturn && !instant });
      return;
    }

    if (objType === 'constellation') {
      const needsReturn = scene !== 'galaxy';
      if (needsReturn && instant) store.swapToGalaxy();
      flyToConstellation(objLabel, instant);
      return;
    }

    if (objType === 'planet') {
      // Solar system planet or moon → fly to the planet (moons fly to parent planet)
      const planet = PLANETS.find((p) => p.nameBg === objLabel || p.name === objLabel)
        ?? PLANETS.find((p) => p.moons.some((m) => (m.nameBg ?? m.name) === objLabel || m.name === objLabel));
      if (planet) {
        const needsReturn = scene !== 'galaxy';
        if (needsReturn && instant) store.swapToGalaxy();
        store.selectPlanet(planet);
        const realPos = planetPositions.get(planet.name);
        // Set initial cameraTarget so Planet.tsx follow doesn't cancel (it checks cameraTarget != null)
        if (realPos) store.setCameraTarget(realPos, planet.radius);
        const pos = realPos
          ? new THREE.Vector3(realPos.x, planet.radius * 2.5, realPos.z + planet.radius * 4)
          : new THREE.Vector3(0, planet.radius * 2, planet.distance + planet.radius * 3);
        const lookAt = realPos?.clone() ?? new THREE.Vector3(0, 0, planet.distance);
        flyToTarget({ position: pos, lookAt, label: planet.nameBg ?? planet.name, instant, returnToGalaxy: needsReturn && !instant });
        return;
      }
      // Exoplanet within a star system — fly to parent system
      const planetParent = findParentByLabel(objLabel);
      if (planetParent?.type === 'system') {
        const hrEntry = Object.entries(HR_TO_SYSTEM).find(([, id]) => id === planetParent.id);
        if (hrEntry) {
          const bStar = BRIGHT_STARS.find((s) => s.hr === Number(hrEntry[0]));
          if (bStar) {
            if (!instant && scene !== 'galaxy' && scene !== 'star-detail') store.swapToGalaxy();
            flyToBrightStar(bStar.position, bStar.hr, instant);
            return;
          }
        }
      }
    }

    if (objType === 'sun' || objLabel === 'Слънце') {
      const needsReturn = scene !== 'galaxy';
      if (needsReturn && instant) store.swapToGalaxy();
      flyToTarget({ position: new THREE.Vector3(0, 5, 20), label: 'Слънце', instant, returnToGalaxy: needsReturn && !instant });
      return;
    }

    if (objType === 'mission') {
      const sc = SPACECRAFT.find((s) => s.nameBg === objLabel);
      if (sc) {
        store.swapToSpacecraft(sc.nameBg);
      }
    }
  }, []);

  const handleSearchSelect = useCallback((result: SearchResult) => {
    const typeMap: Record<string, 'planet' | 'star' | 'constellation' | 'dso'> = {
      star: 'star', system: 'star', planet: 'planet', moon: 'planet',
      nebula: 'dso', dso: 'dso', constellation: 'constellation',
      spacecraft: 'dso', comet: 'dso', asteroid: 'dso',
    };
    const rgbMap: Record<string, [number, number, number]> = {
      star: [232, 168, 64], system: [62, 218, 224], planet: [74, 222, 128],
      moon: [74, 222, 128], constellation: [232, 168, 64],
      nebula: [224, 96, 85], dso: [224, 96, 85], spacecraft: [74, 222, 128],
      comet: [170, 102, 255], asteroid: [170, 102, 255],
    };
    usePanelStore.getState().selectObject({
      label: result.label,
      type: typeMap[result.type] ?? 'dso',
      rgb: rgbMap[result.type] ?? [62, 218, 224],
    });
  }, []);

  if (!selectedObject || codexState === 'hidden') return null;

  const shouldSlide = !hasAnimatedRef.current;
  if (!hasAnimatedRef.current) hasAnimatedRef.current = true;

  const { label, rgb } = selectedObject;
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const accentColor = `rgb(${r}, ${g}, ${b})`;
  const handleMinimize = () => { usePanelStore.getState().minimize('codex'); };
  const handleClose = () => { usePanelStore.getState().selectObject(null); };

  // Minimized state — small tab on right edge with object name
  if (codexState === 'minimized' && selectedObject) {
    return (
      <div
        data-ui-panel="codex"
        onClick={() => usePanelStore.getState().open('codex')}
        style={{
          position: 'absolute', top: '50%', right: 0,
          transform: 'translateY(-50%)',
          zIndex: 25, pointerEvents: 'auto', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px 10px 16px',
          borderRadius: '8px 0 0 8px',
          background: 'rgba(6,10,18,0.9)',
          border: `1px solid rgba(${r},${g},${b},0.25)`,
          borderRight: 'none',
          boxShadow: `0 0 16px rgba(${r},${g},${b},0.15)`,
          backdropFilter: 'blur(12px)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.5)`; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.25)`; }}
      >
        <div style={{
          width: 3, height: 28, borderRadius: 2,
          background: accentColor,
          boxShadow: `0 0 8px rgba(${r},${g},${b},0.4)`,
        }} />
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>КОДЕКС</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: accentColor, fontFamily: "'Outfit', system-ui, sans-serif", whiteSpace: 'nowrap' }}>{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div data-ui-panel="codex" className={`holo-panel-right ${shouldSlide ? 'hud-slide-right' : ''}`} style={{ position: 'absolute', top: 12, right: 0, bottom: 12, width: '28vw', minWidth: 340, maxWidth: 480, zIndex: 25, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', color: '#e0e0e0' }}>
      {/* Neon edge — right side */}
      <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 3, background: accentColor, zIndex: 2, transition: 'background 1.2s ease', boxShadow: `0 0 12px rgba(${r},${g},${b},0.35)` }} />
      <div style={{ position: 'absolute', top: 0, right: 3, bottom: 0, width: 24, background: `linear-gradient(to left, rgba(${r},${g},${b},0.3), transparent)`, zIndex: 1, pointerEvents: 'none', transition: 'background 1.2s ease' }} />

      {/* Header — КОДЕКС | search | minimize close */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 20px 12px', flexShrink: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.60)', fontFamily: "'Outfit', system-ui, sans-serif", flexShrink: 0 }}>КОДЕКС</span>
        <UniversalSearch onSelect={handleSearchSelect} compact placeholder="Търси обект..." />
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button onClick={handleMinimize} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer', padding: '4px 10px', borderRadius: 4, transition: 'all 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }} title="Минимизирай">—</button>
          <button onClick={handleClose} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.35)', fontSize: 14, cursor: 'pointer', padding: '4px 10px', borderRadius: 4, transition: 'all 0.15s', fontFamily: "'Outfit', system-ui, sans-serif" }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }} title="Затвори">×</button>
        </div>
      </div>

      {/* Identity block — circular porthole + name + subtitle + scan reveal */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '4px 20px 16px', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
        {/* Scan line — plays once on mount/object change */}
        <div key={label} className="codex-scan-line" />
        {/* Porthole thumbnail (circle) */}
        <div style={{
          width: 64, height: 64, flexShrink: 0,
          borderRadius: '50%', overflow: 'hidden',
          border: `1px solid rgba(${r},${g},${b},0.35)`,
          boxShadow: `inset 0 0 12px rgba(0,0,0,0.4), 0 0 8px rgba(${r},${g},${b},0.1)`,
          background: 'rgba(255,255,255,0.02)',
          position: 'relative',
        }}>
          {meta.thumbnail ? (
            <img src={meta.thumbnail} alt={label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <div style={{ width: '100%', height: '100%', background: `radial-gradient(circle at 35% 30%, rgba(${r},${g},${b},0.15), rgba(${r},${g},${b},0.03))`, position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', left: 0, width: '100%', height: '15%', background: `linear-gradient(to bottom, transparent, rgba(${r},${g},${b},0.25), transparent)`, animation: 'scanner-slide 2.5s linear infinite' }} />
            </div>
          )}
        </div>

        {/* Name + subtitle */}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.04em', color: accentColor, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            {label}
          </div>
          {meta.subtitle && (
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', lineHeight: 1.3, fontFamily: "'Outfit', system-ui, sans-serif" }}>
              {meta.subtitle}
            </div>
          )}
        </div>
      </div>

      {/* Related items chips — shows children of current node */}
      <RelatedChips label={label} rgb={rgb} onBack={parentNode ? handleBack : undefined} backLabel={parentNode?.nameBg} />

      {/* Navigation buttons — fly / teleport (only for flyable objects) */}
      {isFlyable(selectedObject.type, label) && <div style={{ display: 'flex', gap: 8, padding: '0 20px 14px', flexShrink: 0 }}>
        <button
          onClick={() => handleNavigate('fly')}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '8px 12px', borderRadius: 4,
            background: `rgba(${r},${g},${b},0.08)`,
            border: `1px solid rgba(${r},${g},${b},0.2)`,
            color: accentColor, fontSize: 11, fontWeight: 600,
            letterSpacing: '0.08em', cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = `rgba(${r},${g},${b},0.15)`; e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.4)`; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = `rgba(${r},${g},${b},0.08)`; e.currentTarget.style.borderColor = `rgba(${r},${g},${b},0.2)`; }}
          title="Лети към обекта"
        >▷ ПОЛЕТ</button>
        <button
          onClick={() => handleNavigate('teleport')}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '8px 12px', borderRadius: 4,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: 600,
            letterSpacing: '0.08em', cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
          title="Телепортирай се директно"
        >⟐ ТЕЛЕПОРТ</button>
      </div>}

      {/* Content area with bottom fade */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <div
          className="hud-scroll"
          style={{
            height: '100%', overflowY: 'auto', overflowX: 'hidden',
            maskImage: 'linear-gradient(to bottom, black 88%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 88%, transparent 100%)',
          }}
        >
          <StellarCodex title={label} onMeta={handleMeta} />
        </div>
      </div>
    </div>
  );
}

// ── Related Chips — shows children of current node as clickable pills ──────

function RelatedChips({ label, rgb, onBack, backLabel }: { label: string; rgb: [number, number, number]; onBack?: () => void; backLabel?: string }) {
  const node = useMemo(() => findNodeByLabel(label), [label]);

  // All hooks before any early return
  const chips = useMemo(() => {
    if (!node || node.children.length === 0) return [];
    return [...node.children]
      .sort((a, b) => b.children.length - a.children.length)
      .slice(0, 8);
  }, [node]);

  const handleChipClick = useCallback((child: SpaceNode) => {
    const color = CHIP_COLORS[child.type] ?? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    const cr = parseInt(color.slice(1, 3), 16) || rgb[0];
    const cg = parseInt(color.slice(3, 5), 16) || rgb[1];
    const cb = parseInt(color.slice(5, 7), 16) || rgb[2];
    usePanelStore.getState().selectObject({
      label: child.nameBg,
      type: CHIP_TYPE_MAP[child.type] ?? 'dso',
      rgb: [cr, cg, cb],
    });
  }, [rgb]);

  // Show chips OR back button (or both)
  const hasChips = chips.length > 0;
  if (!hasChips && !onBack) return null;

  return (
    <div style={{ padding: '0 20px 12px', flexShrink: 0 }}>
      {hasChips && (
        <div style={{
          fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.3)', marginBottom: 6,
          fontFamily: "'JetBrains Mono', monospace",
          textTransform: 'uppercase',
        }}>
          В {node?.type === 'constellation' ? 'СЪЗВЕЗДИЕТО' : node?.type === 'system' ? 'СИСТЕМАТА' : 'ОБЕКТА'}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {/* Back chip — first in row */}
        {onBack && (
          <button
            onClick={onBack}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '3px 10px', borderRadius: 12,
              background: `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`,
              border: `1px solid rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.3)`,
              color: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
              fontSize: 11, fontWeight: 600, cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace",
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.15)`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`;
            }}
          >
            ← {backLabel ?? 'Назад'}
          </button>
        )}
        {chips.map((child) => {
          const chipColor = CHIP_COLORS[child.type] ?? '#888';
          const icon = CHIP_ICONS[child.type] ?? '·';
          const hasKids = child.children.length > 0;
          return (
            <button
              key={child.id}
              onClick={() => handleChipClick(child)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '3px 8px', borderRadius: 12,
                background: 'rgba(255,255,255,0.03)',
                border: `1px solid ${chipColor}30`,
                color: chipColor,
                fontSize: 11, fontWeight: 500, cursor: 'pointer',
                fontFamily: "'Outfit', system-ui, sans-serif",
                transition: 'all 0.15s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = `${chipColor}15`;
                e.currentTarget.style.borderColor = `${chipColor}60`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
                e.currentTarget.style.borderColor = `${chipColor}30`;
              }}
            >
              <span style={{ fontSize: 11 }}>{icon}</span>
              {child.nameBg}
              {hasKids && (
                <span style={{
                  fontSize: 11, opacity: 0.6,
                  fontFamily: "'JetBrains Mono', monospace",
                }}>{child.children.length}</span>
              )}
            </button>
          );
        })}
        {node && node.children.length > 8 && (
          <span style={{
            fontSize: 11, color: 'rgba(255,255,255,0.25)', alignSelf: 'center',
            fontFamily: "'JetBrains Mono', monospace",
          }}>+{node.children.length - 8}</span>
        )}
      </div>
    </div>
  );
}
