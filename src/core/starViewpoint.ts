/**
 * Computes star positions from an arbitrary viewpoint in the galaxy.
 *
 * Given an observer position in HYG parsec coordinates, recalculates
 * all ~119K star positions with parallax shift + magnitude correction.
 * Nearby stars shift dramatically; distant stars barely move.
 * Constellation patterns deform realistically.
 *
 * Computation is ~3-5ms synchronous — called once per system entry, not per frame.
 */

import { OctreeNode } from './Octree';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { VISIBLE_CONSTELLATIONS, CONSTELLATION_SKY_RADIUS } from '../data/constellationNames';
import { PARSEC_TO_UNIT } from './starPositions';
import { getRgbFromTemperature } from '../lib/specrend';
import hygData from '../data/hyg_stars.json';
import exoplanetHDs from '../data/exoplanetHDs.json';

interface HygEntry {
  x: number; // parsecs (equatorial: x→RA=0h)
  y: number; // parsecs (equatorial: y→RA=6h)
  z: number; // parsecs (equatorial: z→NCP)
  m: number; // apparent magnitude from Earth
  ci: number; // B-V color index
  hr?: number;
  hd?: number;
  n?: string;
  c?: string;
}

// Constellation HR numbers (same logic as starPositions.ts)
const constellationHRs = new Set<number>();
for (const data of Object.values(constelations)) {
  for (const hr of data.stars) {
    constellationHRs.add(hr);
  }
}

const exoplanetHDSet = new Set(exoplanetHDs);

function magToSize(mag: number, isNotable: boolean): number {
  let base: number;
  if (mag < 1.5) base = 10 - mag * 2;
  else if (mag < 3.5) base = 5 - mag * 0.6;
  else base = Math.max(0.5, 2.0 - mag * 0.2);
  if (isNotable) return Math.max(3.5, base + 3);
  return base;
}

// --- Public interfaces ---

export interface ShiftedStar {
  x: number; // Galaxy (Earth-centric) position — used for render, octree, hover
  y: number;
  z: number;
  gx: number; // Alias for x (galaxy position, used by RemoteStarInteraction fly-to)
  gy: number;
  gz: number;
  bv: number;
  mag: number; // apparent magnitude from new viewpoint (for brightness)
  earthMag: number; // original apparent magnitude from Earth
  size: number; // visual size derived from shifted mag
  hr: number;
  hd: number;
  name?: string;
  constellation?: string;
  isConstellationStar: boolean;
  hasExoplanets: boolean;
}

export interface ShiftedBrightStar {
  name: string;
  nameBg: string;
  position: [number, number, number];
  magnitude: number;
  hr: number;
}

export interface ShiftedConstellationCenter {
  abbr: string;
  nameBg: string;
  center: [number, number, number]; // on sky sphere
}

export interface ViewpointData {
  /** All stars with positions shifted to new viewpoint */
  stars: ShiftedStar[];
  /** Octree for efficient hover/click detection on shifted stars */
  octree: OctreeNode;
  /** GPU-ready buffers for Points geometry */
  positions: Float32Array;
  sizes: Float32Array;
  colors: Float32Array;
  starCount: number;
  /** Bright star labels (top ~21 brightest from new viewpoint) */
  brightStars: ShiftedBrightStar[];
  /** Constellation line segments as Float32Array (projected onto sky sphere) */
  constellationLineVertices: Float32Array;
  constellationLineCount: number;
  /** Constellation label centers (on sky sphere) */
  constellationCenters: ShiftedConstellationCenter[];
  /** The Sun's position from this viewpoint (for SunBeacon equivalent) */
  sunPosition: [number, number, number] | null;
  sunMagnitude: number;
}

// --- Bulgarian bright star names (same as brightStars.ts) ---
const BRIGHT_NAMES_BG: Record<number, string> = {
  2491: 'Сириус',
  2326: 'Канопус',
  5340: 'Арктур',
  5459: 'Ригил Кентавър',
  7001: 'Вега',
  1708: 'Капела',
  1713: 'Ригел',
  2943: 'Процион',
  472: 'Ахернар',
  2061: 'Бетелгейз',
  5267: 'Хадар',
  7557: 'Алтаир',
  4730: 'Акрукс',
  1457: 'Алдебаран',
  5056: 'Спика',
  6134: 'Антарес',
  2990: 'Полукс',
  8728: 'Фомалхаут',
  4853: 'Мимоза',
  7924: 'Денеб',
  3982: 'Регул',
};

// --- Constellation names (same as constellationNames.ts) ---
const CONSTELLATION_NAMES_BG: Record<string, string> = {
  Ari: 'Овен',
  Tau: 'Телец',
  Gem: 'Близнаци',
  Cnc: 'Рак',
  Leo: 'Лъв',
  Vir: 'Дева',
  Lib: 'Везни',
  Sco: 'Скорпион',
  Sgr: 'Стрелец',
  Cap: 'Козирог',
  Aqr: 'Водолей',
  Psc: 'Риби',
  Ori: 'Орион',
  UMa: 'Голяма мечка',
  UMi: 'Малка мечка',
  Cas: 'Касиопея',
  Cyg: 'Лебед',
  Aql: 'Орел',
  Lyr: 'Лира',
  And: 'Андромеда',
  Per: 'Персей',
  Peg: 'Пегас',
  Dra: 'Дракон',
  Her: 'Херкулес',
  CMa: 'Голямо куче',
  Cru: 'Южен кръст',
  Cen: 'Кентавър',
};

// --- Pre-compute constellation line segments (same as ConstellationLines.tsx) ---
interface ConstellationSegment {
  hrA: number;
  hrB: number;
}

const constellationSegments: ConstellationSegment[] = [];
for (const [abbr, constellation] of Object.entries(constelations)) {
  const base = abbr.replace(/[12]$/, '');
  if (!VISIBLE_CONSTELLATIONS.has(abbr) && !VISIBLE_CONSTELLATIONS.has(base)) continue;
  const { stars: hrs } = constellation;
  for (let i = 0; i < hrs.length - 1; i++) {
    constellationSegments.push({ hrA: hrs[i], hrB: hrs[i + 1] });
  }
}

// Merged constellation HR lists (for computing centers)
const mergedConstellations = new Map<string, number[]>();
for (const [abbr, data] of Object.entries(constelations)) {
  const base = abbr.replace(/[12]$/, '');
  if (!CONSTELLATION_NAMES_BG[base] && !CONSTELLATION_NAMES_BG[abbr]) continue;
  const existing = mergedConstellations.get(base) ?? [];
  existing.push(...data.stars);
  mergedConstellations.set(base, existing);
}

const entries = hygData as HygEntry[];

/**
 * Convert system RA/Dec/distance to HYG parsec coordinates.
 * RA and Dec in degrees, distance in parsecs.
 */
export function systemToParsecsXYZ(
  ra: number,
  dec: number,
  distance: number,
): [number, number, number] {
  const raRad = (ra * Math.PI) / 180;
  const decRad = (dec * Math.PI) / 180;
  const cosDec = Math.cos(decRad);
  // HYG convention: x→RA=0h, y→RA=6h, z→NCP
  const hx = distance * cosDec * Math.cos(raRad);
  const hy = distance * cosDec * Math.sin(raRad);
  const hz = distance * Math.sin(decRad);
  return [hx, hy, hz];
}

/**
 * B-V color index → effective temperature (Ballesteros 2012)
 */
function bvToTemperature(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

// Color computation uses the same specrend.ts as the original Starfield
// → identical star colors between galaxy and star-detail views

// --- HYG lookup maps for finding observer position by catalog number ---
const _hygByHR = new Map<number, HygEntry>();
const _hygByHD = new Map<number, HygEntry>();
for (const entry of entries) {
  if (entry.hr) _hygByHR.set(entry.hr, entry);
  if (entry.hd) _hygByHD.set(entry.hd, entry);
}

/**
 * Find observer parsec position for a system.
 * Tries RA/Dec/distance first, falls back to HYG catalog lookup by HR/HD.
 */
export function findObserverParsecs(system: {
  ra: number | null;
  dec: number | null;
  distance: number | null;
  hd: number | null;
  id: string;
}): [number, number, number] | null {
  // Primary: use RA/Dec/distance (NASA systems have this)
  if (system.ra != null && system.dec != null && system.distance != null && system.distance > 0) {
    return systemToParsecsXYZ(system.ra, system.dec, system.distance);
  }

  // Fallback: look up HYG by HD number
  if (system.hd != null) {
    const entry = _hygByHD.get(system.hd);
    if (entry) return [entry.x, entry.y, entry.z];
  }

  // Fallback: look up HYG by HR number (extract from system ID like "star-hr-1457")
  const hrMatch = system.id.match(/^star-hr-(\d+)$/);
  if (hrMatch) {
    const entry = _hygByHR.get(Number(hrMatch[1]));
    if (entry) return [entry.x, entry.y, entry.z];
  }

  // Fallback: look up by HD in system ID like "star-hd-29139"
  const hdMatch = system.id.match(/^star-hd-(\d+)$/);
  if (hdMatch) {
    const entry = _hygByHD.get(Number(hdMatch[1]));
    if (entry) return [entry.x, entry.y, entry.z];
  }

  return null;
}

/**
 * Compute viewpoint data for an arbitrary observer position.
 *
 * @param observerParsecs Observer position in HYG parsec coordinates [x, y, z]
 * @returns Complete data for rendering starfield, constellations, labels from this viewpoint
 */
export function computeViewpointData(observerParsecs: [number, number, number]): ViewpointData {
  const [ox, oy, oz] = observerParsecs;

  const shiftedStars: ShiftedStar[] = [];
  const hrToShifted = new Map<number, ShiftedStar>();

  // --- Pass 1: Compute shifted positions for all stars ---
  for (const entry of entries) {
    // Vector from observer to star (in parsecs)
    const dx = entry.x - ox;
    const dy = entry.y - oy;
    const dz = entry.z - oz;

    const newDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (newDist < 0.001) continue; // skip the star we're AT

    // Apparent magnitude shift: m_new = m_old + 5 * log10(newDist / oldDist)
    const oldDist = Math.sqrt(entry.x * entry.x + entry.y * entry.y + entry.z * entry.z);
    let newMag: number;
    if (oldDist < 0.001) {
      // Sun: absolute magnitude ~4.83, compute from distance
      newMag = 4.83 + 5 * Math.log10(newDist) - 5;
    } else {
      newMag = entry.m + 5 * Math.log10(newDist / oldDist);
    }

    // Clamp shifted magnitude — don't filter stars out.
    // We use Earth-centric positions, so ALL catalog stars must be present.
    // Shifted mag only affects visual SIZE (brightness from this viewpoint).
    // Very dim stars (high newMag) get tiny point sizes but remain in the scene.
    const clampedMag = Math.min(newMag, 12);

    const hr = entry.hr ?? 0;
    const hd = entry.hd ?? 0;
    const isConstellation = constellationHRs.has(hr);
    const hasExoplanets = hd !== 0 && exoplanetHDSet.has(hd);

    // Galaxy position (Earth-centric, for fly-to navigation)
    let gx = 0,
      gy = 0,
      gz = 0;
    if (oldDist > 0.001) {
      gx = entry.y * PARSEC_TO_UNIT; // HYG y → Three.js x
      gy = entry.z * PARSEC_TO_UNIT; // HYG z → Three.js y
      gz = entry.x * PARSEC_TO_UNIT; // HYG x → Three.js z
    }

    // x/y/z = galaxy positions (Earth-centric) — used for render, octree, hover
    // gx/gy/gz = same (alias for fly-to navigation in RemoteStarInteraction)
    const star: ShiftedStar = {
      x: gx,
      y: gy,
      z: gz,
      gx,
      gy,
      gz,
      bv: entry.ci,
      mag: clampedMag,
      earthMag: entry.m,
      // No notable boost — brightness purely from shifted magnitude.
      // A mag 11 star is tiny even if it has a name. Nearby bright stars stand out naturally.
      size: magToSize(clampedMag, false),
      hr,
      hd,
      name: entry.n,
      constellation: entry.c,
      isConstellationStar: isConstellation,
      hasExoplanets,
    };

    shiftedStars.push(star);
    if (hr > 0) hrToShifted.set(hr, star);
  }

  // --- Build GPU buffers ---
  // Positions use GALAXY (Earth-centric) coordinates for familiar sky layout.
  // Sizes use SHIFTED magnitudes — stars closer to observer are brighter.
  // Result: familiar constellation patterns, but brightness varies by viewpoint.
  const starCount = shiftedStars.length;
  const positions = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  const colors = new Float32Array(starCount * 3);

  for (let i = 0; i < starCount; i++) {
    const s = shiftedStars[i];
    positions[i * 3] = s.x;
    positions[i * 3 + 1] = s.y;
    positions[i * 3 + 2] = s.z;
    sizes[i] = s.size; // size from shifted magnitude (realistic brightness)

    const temp = bvToTemperature(s.bv);
    const [r, g, b] = getRgbFromTemperature(temp);
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  // --- Bright stars: top N brightest by SHIFTED magnitude ---
  // Shows which stars are prominent from THIS viewpoint, not just Earth-bright ones.
  // Named stars get their name; unnamed get "HR XXXX" or "HD XXXX".
  const MAX_BRIGHT_LABELS = 30;
  const brightStars: ShiftedBrightStar[] = shiftedStars
    .filter((s) => s.mag < 6 && (s.name != null || s.hr > 0 || s.hd > 0))
    .sort((a, b) => a.mag - b.mag)
    .slice(0, MAX_BRIGHT_LABELS)
    .map((s) => {
      // Use Bulgarian name if available, else catalog name
      const nameBg =
        s.hr > 0 && BRIGHT_NAMES_BG[s.hr]
          ? BRIGHT_NAMES_BG[s.hr]
          : (s.name ?? (s.hr > 0 ? `HR ${s.hr}` : `HD ${s.hd}`));
      return {
        name: s.name ?? (s.hr > 0 ? `HR ${s.hr}` : `HD ${s.hd}`),
        nameBg,
        position: [s.gx, s.gy, s.gz] as [number, number, number],
        magnitude: s.mag,
        hr: s.hr,
      };
    });

  // --- Constellation lines — use GALAXY (Earth-centric) directions ---
  // Constellation patterns are a human construct from Earth's perspective.
  // From distant systems, shifted positions collapse into a tiny patch.
  // Using Earth-centric directions preserves familiar sky patterns as visual reference.
  const validSegments: {
    ax: number;
    ay: number;
    az: number;
    bx: number;
    by: number;
    bz: number;
  }[] = [];

  for (const seg of constellationSegments) {
    const a = hrToShifted.get(seg.hrA);
    const b = hrToShifted.get(seg.hrB);
    if (!a || !b) continue;

    // Project GALAXY direction onto sky sphere (Earth-centric pattern)
    const lenA = Math.sqrt(a.gx * a.gx + a.gy * a.gy + a.gz * a.gz);
    const lenB = Math.sqrt(b.gx * b.gx + b.gy * b.gy + b.gz * b.gz);
    if (lenA < 0.001 || lenB < 0.001) continue;

    const sA = CONSTELLATION_SKY_RADIUS / lenA;
    const sB = CONSTELLATION_SKY_RADIUS / lenB;

    validSegments.push({
      ax: a.gx * sA,
      ay: a.gy * sA,
      az: a.gz * sA,
      bx: b.gx * sB,
      by: b.gy * sB,
      bz: b.gz * sB,
    });
  }

  const constellationLineVertices = new Float32Array(validSegments.length * 6);
  for (let i = 0; i < validSegments.length; i++) {
    const s = validSegments[i];
    constellationLineVertices[i * 6] = s.ax;
    constellationLineVertices[i * 6 + 1] = s.ay;
    constellationLineVertices[i * 6 + 2] = s.az;
    constellationLineVertices[i * 6 + 3] = s.bx;
    constellationLineVertices[i * 6 + 4] = s.by;
    constellationLineVertices[i * 6 + 5] = s.bz;
  }

  // --- Constellation centers — galaxy (Earth-centric) directions for familiar placement ---
  const constellationCenters: ShiftedConstellationCenter[] = [];
  for (const [abbr, starHrs] of mergedConstellations) {
    const nameBg = CONSTELLATION_NAMES_BG[abbr];
    if (!nameBg) continue;

    const unique = [...new Set(starHrs)];
    let sx = 0,
      sy = 0,
      sz = 0,
      count = 0;

    for (const hr of unique) {
      const s = hrToShifted.get(hr);
      if (s) {
        // Use GALAXY direction (Earth-centric) for familiar sky pattern
        const len = Math.sqrt(s.gx * s.gx + s.gy * s.gy + s.gz * s.gz);
        if (len > 0.001) {
          sx += s.gx / len;
          sy += s.gy / len;
          sz += s.gz / len;
          count++;
        }
      }
    }

    if (count > 0) {
      const ax = sx / count;
      const ay = sy / count;
      const az = sz / count;
      const len = Math.sqrt(ax * ax + ay * ay + az * az);
      const proj = len > 0.001 ? CONSTELLATION_SKY_RADIUS / len : 0;
      constellationCenters.push({
        abbr,
        nameBg,
        center: [ax * proj, ay * proj, az * proj],
      });
    }
  }

  // --- Sun position from this viewpoint ---
  // Sun is at HYG origin (0,0,0). From observer, it's at (-ox, -oy, -oz).
  const sunDist = Math.sqrt(ox * ox + oy * oy + oz * oz);
  let sunPosition: [number, number, number] | null = null;
  let sunMagnitude = 30; // effectively invisible

  if (sunDist > 0.001) {
    // HYG(-ox, -oy, -oz) → Three.js (direct scale, no log)
    sunPosition = [
      -oy * PARSEC_TO_UNIT, // HYG y → Three.js x
      -oz * PARSEC_TO_UNIT, // HYG z → Three.js y
      -ox * PARSEC_TO_UNIT, // HYG x → Three.js z
    ];
    // Sun absolute magnitude = 4.83
    sunMagnitude = 4.83 + 5 * Math.log10(sunDist) - 5;
  }

  // --- Build octree for efficient hover/click detection ---
  const HALF_SIZE = 200_000;
  const shiftedOctree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);
  for (const star of shiftedStars) {
    shiftedOctree.insert(star, 8, 6);
  }

  return {
    stars: shiftedStars,
    octree: shiftedOctree,
    positions,
    sizes,
    colors,
    starCount,
    brightStars,
    constellationLineVertices,
    constellationLineCount: validSegments.length,
    constellationCenters,
    sunPosition,
    sunMagnitude,
  };
}

// --- Cache: one viewpoint at a time (the active star system) ---
let cachedSystemId: string | null = null;
let cachedData: ViewpointData | null = null;

/**
 * Get or compute viewpoint data for a system.
 * Cached — recomputed only when systemId changes.
 */
export function getViewpointData(
  systemId: string,
  observerParsecs: [number, number, number],
): ViewpointData {
  if (cachedSystemId === systemId && cachedData) return cachedData;

  cachedData = computeViewpointData(observerParsecs);
  cachedSystemId = systemId;
  return cachedData;
}

/** Clear the viewpoint cache (e.g. when returning to galaxy view). */
export function clearViewpointCache(): void {
  cachedSystemId = null;
  cachedData = null;
}
