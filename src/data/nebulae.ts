/**
 * Real nebulae, clusters, and notable deep-sky objects with 3D positions.
 *
 * Coordinates: RA/Dec (J2000) → 3D Cartesian (same convention as HYG stars).
 * HYG remapping: Three.js x = HYG y, Three.js y = HYG z, Three.js z = HYG x
 *
 * Sources: SIMBAD, NASA/IPAC, Wikipedia (distances, sizes, coordinates)
 */

import { PARSEC_TO_UNIT } from '../core/starPositions';

export interface NebulaData {
  id: string;
  name: string;
  nameBg: string;
  /** Messier or NGC catalog ID */
  catalog: string;
  type:
    | 'emission'
    | 'reflection'
    | 'dark'
    | 'planetary'
    | 'supernova_remnant'
    | 'cluster'
    | 'galaxy';
  /** Right ascension in decimal hours (J2000) */
  raHours: number;
  /** Declination in decimal degrees (J2000) */
  decDeg: number;
  /** Distance in parsecs */
  distancePc: number;
  /** Physical diameter in parsecs */
  diameterPc: number;
  /** Base color [r, g, b] 0..1 */
  color: [number, number, number];
  /** Visual brightness 0..1 (relative) */
  brightness: number;
}

/** Convert RA/Dec/distance to Three.js 3D position (same as HYG star convention) */
export function nebulaPosition(n: NebulaData): [number, number, number] {
  const raRad = (n.raHours / 24) * 2 * Math.PI;
  const decRad = (n.decDeg / 180) * Math.PI;
  const d = n.distancePc;

  // Equatorial → Cartesian (HYG convention)
  const hygX = d * Math.cos(decRad) * Math.cos(raRad);
  const hygY = d * Math.cos(decRad) * Math.sin(raRad);
  const hygZ = d * Math.sin(decRad);

  // HYG → Three.js remapping (same as starPositions.ts)
  const x = hygY * PARSEC_TO_UNIT;
  const y = hygZ * PARSEC_TO_UNIT;
  const z = hygX * PARSEC_TO_UNIT;

  return [x, y, z];
}

/** Visual radius in scene units (exaggerated for visibility at distance) */
export function nebulaVisualRadius(n: NebulaData): number {
  // Real radius in scene units
  const realRadius = (n.diameterPc / 2) * PARSEC_TO_UNIT;
  // Exaggerate: at least 3000 units so they feel like massive cosmic structures
  // you can fly through, not tiny dots
  return Math.max(3000, realRadius * 2);
}

// ─── Nebula catalog ─────────────────────────────────────────────────────────

export const NEBULAE: NebulaData[] = [
  // === Emission nebulae (red/pink — Hα) ===
  {
    id: 'orion_nebula',
    name: 'Orion Nebula',
    nameBg: 'Мъглявината Орион',
    catalog: 'M42',
    type: 'emission',
    raHours: 5.588,
    decDeg: -5.39,
    distancePc: 412,
    diameterPc: 12,
    color: [0.9, 0.3, 0.35],
    brightness: 1.0,
  },
  {
    id: 'lagoon_nebula',
    name: 'Lagoon Nebula',
    nameBg: 'Мъглявината Лагуна',
    catalog: 'M8',
    type: 'emission',
    raHours: 18.063,
    decDeg: -24.38,
    distancePc: 1300,
    diameterPc: 55,
    color: [0.85, 0.25, 0.3],
    brightness: 0.8,
  },
  {
    id: 'eagle_nebula',
    name: 'Eagle Nebula',
    nameBg: 'Мъглявината Орел',
    catalog: 'M16',
    type: 'emission',
    raHours: 18.313,
    decDeg: -13.78,
    distancePc: 2000,
    diameterPc: 20,
    color: [0.8, 0.25, 0.25],
    brightness: 0.7,
  },
  {
    id: 'carina_nebula',
    name: 'Carina Nebula',
    nameBg: 'Мъглявината Карина',
    catalog: 'NGC 3372',
    type: 'emission',
    raHours: 10.752,
    decDeg: -59.87,
    distancePc: 2300,
    diameterPc: 90,
    color: [0.85, 0.3, 0.25],
    brightness: 0.9,
  },
  {
    id: 'rosette_nebula',
    name: 'Rosette Nebula',
    nameBg: 'Мъглявината Розета',
    catalog: 'NGC 2237',
    type: 'emission',
    raHours: 6.535,
    decDeg: 4.95,
    distancePc: 1600,
    diameterPc: 40,
    color: [0.9, 0.2, 0.3],
    brightness: 0.6,
  },

  // === Planetary nebulae (green/blue — OIII, compact) ===
  {
    id: 'ring_nebula',
    name: 'Ring Nebula',
    nameBg: 'Мъглявината Пръстен',
    catalog: 'M57',
    type: 'planetary',
    raHours: 18.893,
    decDeg: 33.03,
    distancePc: 700,
    diameterPc: 0.5,
    color: [0.3, 0.7, 0.6],
    brightness: 0.5,
  },
  {
    id: 'helix_nebula',
    name: 'Helix Nebula',
    nameBg: 'Мъглявината Спирала',
    catalog: 'NGC 7293',
    type: 'planetary',
    raHours: 22.494,
    decDeg: -20.84,
    distancePc: 200,
    diameterPc: 1.76,
    color: [0.3, 0.65, 0.7],
    brightness: 0.6,
  },
  {
    id: 'cats_eye_nebula',
    name: "Cat's Eye Nebula",
    nameBg: 'Мъглявината Котешко око',
    catalog: 'NGC 6543',
    type: 'planetary',
    raHours: 17.976,
    decDeg: 66.63,
    distancePc: 1000,
    diameterPc: 0.2,
    color: [0.2, 0.6, 0.8],
    brightness: 0.4,
  },

  // === Supernova remnants (multicolor) ===
  {
    id: 'crab_nebula',
    name: 'Crab Nebula',
    nameBg: 'Мъглявината Рак',
    catalog: 'M1',
    type: 'supernova_remnant',
    raHours: 5.575,
    decDeg: 22.01,
    distancePc: 2000,
    diameterPc: 3.4,
    color: [0.7, 0.4, 0.3],
    brightness: 0.5,
  },

  // === Dark nebulae (absorbing — reddish-brown silhouette) ===
  {
    id: 'horsehead_nebula',
    name: 'Horsehead Nebula',
    nameBg: 'Мъглявината Конска глава',
    catalog: 'Barnard 33',
    type: 'dark',
    raHours: 5.681,
    decDeg: -2.46,
    distancePc: 400,
    diameterPc: 1.0,
    color: [0.15, 0.08, 0.06],
    brightness: 0.3,
  },

  // === Reflection nebulae (blue — scattered starlight) ===
  {
    id: 'witch_head_nebula',
    name: 'Witch Head Nebula',
    nameBg: 'Мъглявината Вещица',
    catalog: 'IC 2118',
    type: 'reflection',
    raHours: 5.067,
    decDeg: -7.2,
    distancePc: 300,
    diameterPc: 20,
    color: [0.3, 0.4, 0.85],
    brightness: 0.35,
  },

  // === Star clusters ===
  {
    id: 'pleiades',
    name: 'Pleiades',
    nameBg: 'Плеядите',
    catalog: 'M45',
    type: 'cluster',
    raHours: 3.791,
    decDeg: 24.11,
    distancePc: 136,
    diameterPc: 5.3,
    color: [0.6, 0.7, 1.0],
    brightness: 0.9,
  },
  {
    id: 'omega_centauri',
    name: 'Omega Centauri',
    nameBg: 'Омега Кентавър',
    catalog: 'NGC 5139',
    type: 'cluster',
    raHours: 13.447,
    decDeg: -47.48,
    distancePc: 5200,
    diameterPc: 46,
    color: [1.0, 0.95, 0.7],
    brightness: 0.7,
  },

  // === Nearby galaxies (very far, but iconic) ===
  {
    id: 'andromeda',
    name: 'Andromeda Galaxy',
    nameBg: 'Галактика Андромеда',
    catalog: 'M31',
    type: 'galaxy',
    raHours: 0.712,
    decDeg: 41.27,
    distancePc: 778000,
    diameterPc: 67000,
    color: [0.8, 0.75, 0.6],
    brightness: 0.6,
  },
  {
    id: 'lmc',
    name: 'Large Magellanic Cloud',
    nameBg: 'Голям Магеланов облак',
    catalog: 'LMC',
    type: 'galaxy',
    raHours: 5.392,
    decDeg: -69.76,
    distancePc: 49970,
    diameterPc: 4300,
    color: [0.7, 0.7, 0.8],
    brightness: 0.5,
  },
];
