/**
 * minimapData.ts — Data aggregation and coordinate conversion for the holographic minimap globe.
 *
 * Maps constellation centers, curated star systems, and exoplanet systems onto a unit sphere
 * (radius=5 in Hud space) using RA/Dec or 3D galaxy positions.
 */
import * as THREE from 'three';
import { computeConstellationCenters, PROMINENT_CONSTELLATIONS } from '../data/constellationNames';
import { STAR_SYSTEMS, HR_TO_SYSTEM } from '../data/starSystems';
import { BRIGHT_STARS } from '../data/brightStars';
import { getAllSystemsCached, type UnifiedSystem } from '../data/exoplanetLoader';

// Globe radius in Hud space
export const GLOBE_RADIUS = 5;

// ── Types ────────────────────────────────────────────────────────────────

export interface GlobeMarker {
  id: string;
  nameBg: string;
  type: 'constellation' | 'system' | 'exoplanet' | 'solar';
  /** Position on globe surface (radius = GLOBE_RADIUS) */
  position: THREE.Vector3;
  /** Normalized direction from center (for dot-product culling) */
  normal: THREE.Vector3;
  color: string;
  size: number;
  /** Minimum zoom level to show this marker (1, 2, or 3) */
  minZoom: 1 | 2 | 3;
  /** Whether to show label at this zoom level */
  showLabel: boolean;
  /** For navigation — what to fly to */
  flyData: FlyData;
}

export type FlyData =
  | { kind: 'solar' }
  | { kind: 'constellation'; abbr: string }
  | { kind: 'bright-star'; position: [number, number, number]; hr: number }
  | { kind: 'system'; system: UnifiedSystem };

// ── Conversion utilities ─────────────────────────────────────────────────

/** Convert 3D galaxy position to a point on the globe surface */
function positionToGlobe(x: number, y: number, z: number): THREE.Vector3 {
  const len = Math.sqrt(x * x + y * y + z * z);
  if (len < 0.001) return new THREE.Vector3(0, GLOBE_RADIUS, 0);
  const s = GLOBE_RADIUS / len;
  return new THREE.Vector3(x * s, y * s, z * s);
}

// ── HR → 3D position lookup ─────────────────────────────────────────────

const HR_TO_POS: Record<number, [number, number, number]> = {};
for (const star of BRIGHT_STARS) {
  HR_TO_POS[star.hr] = star.position;
}

// Reverse map: system id → HR number
const SYSTEM_TO_HR: Record<string, number> = {};
for (const [hr, sysId] of Object.entries(HR_TO_SYSTEM)) {
  SYSTEM_TO_HR[sysId] = Number(hr);
}

// ── Data builders (memoized) ─────────────────────────────────────────────

let _constellationMarkers: GlobeMarker[] | null = null;
let _systemMarkers: GlobeMarker[] | null = null;

/** Build constellation markers (88 areas on the globe) */
export function getConstellationMarkers(): GlobeMarker[] {
  if (_constellationMarkers) return _constellationMarkers;

  const centers = computeConstellationCenters();
  _constellationMarkers = centers.map((c) => {
    const pos = positionToGlobe(c.center[0], c.center[1], c.center[2]);
    const normal = pos.clone().normalize();
    const isProminent = PROMINENT_CONSTELLATIONS.has(c.abbr);
    return {
      id: `const-${c.abbr}`,
      nameBg: c.nameBg,
      type: 'constellation' as const,
      position: pos,
      normal,
      color: '#e8a840',
      size: 0.05,
      minZoom: 1 as const,
      showLabel: isProminent,
      flyData: { kind: 'constellation' as const, abbr: c.abbr },
    };
  });

  return _constellationMarkers;
}

/** Build curated star system markers (21 systems) */
export function getSystemMarkers(): GlobeMarker[] {
  if (_systemMarkers) return _systemMarkers;

  _systemMarkers = [];

  for (const sys of Object.values(STAR_SYSTEMS)) {
    const hr = SYSTEM_TO_HR[sys.id];
    const hrPos = hr ? HR_TO_POS[hr] : null;
    if (!hrPos) continue;

    const pos = positionToGlobe(hrPos[0], hrPos[1], hrPos[2]);
    const normal = pos.clone().normalize();
    _systemMarkers.push({
      id: `sys-${sys.id}`,
      nameBg: sys.nameBg,
      type: 'system',
      position: pos,
      normal,
      color: '#3edae0',
      size: 0.04,
      minZoom: 2,
      showLabel: true,
      flyData: { kind: 'bright-star', position: hrPos, hr },
    });
  }

  return _systemMarkers;
}

/** Build exoplanet system markers from NASA data (only if loaded) */
export function getExoplanetMarkers(limit = 100): GlobeMarker[] {
  const cached = getAllSystemsCached();
  if (!cached) return [];

  // Filter: only NASA systems with valid RA/Dec, sort by distance (closest first)
  const withPos = cached
    .filter(
      (s) =>
        s.source !== 'curated' &&
        s.ra != null &&
        s.dec != null &&
        s.distance != null &&
        s.distance > 0,
    )
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
    .slice(0, limit);

  return withPos.map((sys) => {
    // Convert RA (degrees) / Dec (degrees) → globe position
    const raRad = (sys.ra! * Math.PI) / 180;
    const decRad = (sys.dec! * Math.PI) / 180;
    const cosDec = Math.cos(decRad);
    const gx = GLOBE_RADIUS * cosDec * Math.sin(raRad);
    const gy = GLOBE_RADIUS * Math.sin(decRad);
    const gz = GLOBE_RADIUS * cosDec * Math.cos(raRad);
    const pos = new THREE.Vector3(gx, gy, gz);
    const normal = pos.clone().normalize();

    return {
      id: `exo-${sys.id}`,
      nameBg: sys.nameBg ?? sys.name,
      type: 'exoplanet' as const,
      position: pos,
      normal,
      color: '#4ade80',
      size: 0.02,
      minZoom: 3 as const,
      showLabel: sys.hasHabitable,
      flyData: { kind: 'system' as const, system: sys },
    };
  });
}

/** Solar system "you are here" marker — always at origin direction */
export function getSolarMarker(): GlobeMarker {
  // Sun is at origin, so we place it at a default position on the globe
  // (pointing toward galactic center-ish for visual interest)
  const pos = new THREE.Vector3(0, 0, GLOBE_RADIUS);
  const normal = pos.clone().normalize();
  return {
    id: 'solar',
    nameBg: 'Слънчева система',
    type: 'solar',
    position: pos,
    normal,
    color: '#ffffff',
    size: 0.08,
    minZoom: 1,
    showLabel: true,
    flyData: { kind: 'solar' },
  };
}
