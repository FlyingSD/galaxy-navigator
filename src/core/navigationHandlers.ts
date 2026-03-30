/**
 * Shared navigation handlers — extracted from POIPanel for reuse in Navigator.
 * Each handler flies to a target in galaxy space.
 */
import * as THREE from 'three';
import { flyToTarget } from './flyTo';
import { useAppStore } from '../stores/useAppStore';
import { BRIGHT_STARS } from '../data/brightStars';
import { HR_TO_SYSTEM } from '../data/starSystems';
import { computeConstellationCenters } from '../data/constellationNames';
import { PARSEC_TO_UNIT } from './starPositions';
import type { UnifiedSystem } from '../data/exoplanetLoader';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

// Reverse map: system id → HR number
const SYSTEM_TO_HR: Record<string, number> = {};
for (const [hr, sysId] of Object.entries(HR_TO_SYSTEM)) {
  SYSTEM_TO_HR[sysId] = Number(hr);
}

// HR → 3D position
const HR_TO_POS: Record<number, [number, number, number]> = {};
for (const star of BRIGHT_STARS) {
  HR_TO_POS[star.hr] = star.position;
}

// Constellation centers (lazy singleton)
let _centers: ReturnType<typeof computeConstellationCenters> | null = null;
function getConstellationCenters() {
  _centers ??= computeConstellationCenters();
  return _centers;
}

/** Compute galaxy position for a star system from RA/Dec/distance */
export function systemGalaxyPosition(sys: UnifiedSystem): [number, number, number] | null {
  if (sys.ra != null && sys.dec != null && sys.distance != null && sys.distance > 0) {
    const raRad = (sys.ra * Math.PI) / 180;
    const decRad = (sys.dec * Math.PI) / 180;
    const cosDec = Math.cos(decRad);
    const hx = sys.distance * cosDec * Math.cos(raRad);
    const hy = sys.distance * cosDec * Math.sin(raRad);
    const hz = sys.distance * Math.sin(decRad);
    return [hy * PARSEC_TO_UNIT, hz * PARSEC_TO_UNIT, hx * PARSEC_TO_UNIT];
  }
  const hr = SYSTEM_TO_HR[sys.id];
  if (hr && HR_TO_POS[hr]) return HR_TO_POS[hr];
  return null;
}

/** Fly to constellation (mid-flight scene swap). Accepts abbreviation OR Bulgarian name. */
export function flyToConstellation(abbrOrName: string, instant?: boolean): void {
  const store = useAppStore.getState();
  const centers = getConstellationCenters();
  // Resolve: accept both abbreviation ("Ori") and BG name ("Орион")
  const entry = centers.find((c) => c.abbr === abbrOrName || c.nameBg === abbrOrName);
  if (!entry) return;
  const abbr = entry.abbr;

  if (store.viewingConstellation === abbr) return;
  // constellation-detail → swap immediately (lightweight, no coordinate issue)
  // star-detail → DON'T swap (constellationAbbr mid-flight swap handles it)
  if (!instant && store.activeScene.type === 'constellation-detail') store.swapToGalaxy();

  _pos.set(entry.center[0] * 0.55, entry.center[1] * 0.55, entry.center[2] * 0.55);
  _lookAt.set(entry.center[0], entry.center[1], entry.center[2]);
  flyToTarget({
    position: _pos.clone(),
    lookAt: _lookAt.clone(),
    label: entry.nameBg,
    constellationAbbr: abbr,
    instant,
  });
}

/** Fly to bright star (by HR number + position) */
export function flyToBrightStar(position: [number, number, number], hr: number, instant?: boolean): void {
  const store = useAppStore.getState();
  const systemId = HR_TO_SYSTEM[hr];

  if (!instant && store.activeScene.type === 'constellation-detail') {
    store.swapToGalaxy();
  }
  // star-detail without system: flight will handle returnToGalaxy mid-flight
  // (don't swapToGalaxy here — it causes instant scene flash)

  _pos.set(position[0], position[1], position[2]);
  const starPos = _pos.clone();
  const offset = starPos.clone().normalize().multiplyScalar(-40);

  const needsReturn = !systemId && store.activeScene.type === 'star-detail';
  flyToTarget({
    position: starPos.clone().add(offset),
    lookAt: starPos,
    label: '',
    systemId: systemId ?? undefined,
    galaxyPosition: position,
    instant,
    returnToGalaxy: needsReturn && !instant ? true : undefined,
  });
}

/** Fly to exoplanet system */
export function flyToSystem(system: UnifiedSystem, instant?: boolean): void {
  const store = useAppStore.getState();
  if (store.activeScene.type === 'constellation-detail') store.swapToGalaxy();

  const galaxyPos = systemGalaxyPosition(system);
  const gp: [number, number, number] = galaxyPos ?? [0, 50, 0];
  _pos.set(gp[0], gp[1], gp[2]);
  const starPos = _pos.clone();
  const offset = starPos.clone().normalize().multiplyScalar(-40);

  flyToTarget({
    position: starPos.clone().add(offset),
    lookAt: starPos,
    label: system.nameBg ?? system.name,
    systemId: system.id,
    galaxyPosition: gp,
    instant,
  });
}
