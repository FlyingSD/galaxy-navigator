// Loads NASA exoplanet data from static JSON and merges with hand-curated star systems.
// The JSON is fetched lazily on first access and cached.

import { STAR_SYSTEMS, type StarSystem } from './starSystems';
import { assetPath } from '../core/assetPath';

/** Compact format from NASA TAP (public/data/exoplanets.json) */
interface NasaPlanet {
  name: string;
  mass: number | null;
  radius: number | null;
  orbitRadius: number | null;
  orbitPeriod: number | null;
  eqTemp: number | null;
  habitable: boolean;
  inclination: number | null; // degrees
  eccentricity: number | null; // 0-1
  longPericenter: number | null; // degrees
  discoveryYear: number | null;
  facility: string | null;
}

export interface NasaStar {
  name: string;
  type: string | null;
  temperature: number | null; // Kelvin
  mass: number | null; // solar masses
  radius: number | null; // solar radii
  luminosity: number | null; // log10(solar luminosities)
  age: number | null; // Gyr
  logg: number | null; // log10(cm/s^2) surface gravity
  density: number | null; // g/cm^3
  metallicity: number | null; // [Fe/H] dex
  rotationPeriod: number | null; // days
  radialVelocity: number | null; // km/s
  rotationalVelocity: number | null; // km/s (v sin i)
  bv: number | null;
}

interface NasaSystem {
  id: string;
  name: string;
  ra: number | null; // degrees (J2000)
  dec: number | null; // degrees (J2000)
  distance: number | null;
  distanceLy: number | null;
  // Catalog identifiers
  hd: number | null;
  hip: number | null;
  tic: string | null;
  gaia: string | null;
  // System composition
  starCount: number | null;
  moonCount: number | null;
  star: NasaStar;
  planets: NasaPlanet[];
}

/** Unified system type used by the app */
export interface UnifiedSystem {
  id: string;
  name: string;
  nameBg: string | null;
  ra: number | null;
  dec: number | null;
  distance: number | null;
  distanceLy: number | null;
  // Catalog identifiers
  hd: number | null;
  hip: number | null;
  tic: string | null;
  gaia: string | null;
  // System composition
  starCount: number | null;
  moonCount: number | null;
  // Detailed stellar data from NASA (null for curated-only systems)
  nasaStar: NasaStar | null;
  stars: StarSystem['stars'];
  planets: StarSystem['planets'];
  description: string | null;
  planetCount: number;
  hasHabitable: boolean;
  source: 'curated' | 'nasa' | 'merged';
}

let _cache: UnifiedSystem[] | null = null;
let _loading: Promise<UnifiedSystem[]> | null = null;

/** Load and merge all star systems. Cached after first call. */
export async function loadAllSystems(): Promise<UnifiedSystem[]> {
  if (_cache) return _cache;
  if (_loading) return _loading;

  _loading = doLoad();
  _cache = await _loading;
  _loading = null;
  return _cache;
}

/** Synchronous access — returns null if not loaded yet */
export function getAllSystemsCached(): UnifiedSystem[] | null {
  return _cache;
}

async function doLoad(): Promise<UnifiedSystem[]> {
  // Fetch NASA data
  const res = await fetch(assetPath('/data/exoplanets.json'));
  const nasaSystems = (await res.json()) as NasaSystem[];

  // Build curated systems set (keyed by id)
  const curatedIds = new Set(Object.keys(STAR_SYSTEMS));

  // Convert curated systems to unified format
  const unified: Map<string, UnifiedSystem> = new Map();

  for (const sys of Object.values(STAR_SYSTEMS)) {
    unified.set(sys.id, {
      id: sys.id,
      name: sys.name,
      nameBg: sys.nameBg,
      ra: null, // curated systems get RA/Dec from NASA merge
      dec: null,
      distance: sys.distance,
      distanceLy: sys.distanceLy,
      hd: null,
      hip: null,
      tic: null,
      gaia: null,
      starCount: sys.stars.length,
      moonCount: null,
      nasaStar: null,
      stars: sys.stars,
      planets: sys.planets,
      description: sys.description,
      planetCount: sys.planets.length,
      hasHabitable: sys.planets.some((p) => p.habitable),
      source: 'curated',
    });
  }

  // Convert NASA systems, merging with curated where they overlap
  for (const nasa of nasaSystems) {
    // Check if this NASA system matches a curated one
    const curatedId = findCuratedMatch(nasa.name, curatedIds);

    if (curatedId) {
      // Merge: keep curated data but add NASA identifiers and stellar data
      const existing = unified.get(curatedId)!;
      existing.source = 'merged';
      existing.ra = nasa.ra;
      existing.dec = nasa.dec;
      existing.hd = nasa.hd ?? null;
      existing.hip = nasa.hip ?? null;
      existing.tic = nasa.tic ?? null;
      existing.gaia = nasa.gaia ?? null;
      existing.nasaStar = nasa.star;

      // Enrich curated planets with NASA eqTemp + orbital data.
      // Name matching: curated uses short names ("Proxima b"), NASA uses full ("Proxima Cen b").
      // Match by trailing letter/number (the planet designation: "b", "c", "d", etc.)
      for (const nasaPlanet of nasa.planets) {
        const nasaDesignation = nasaPlanet.name.split(/\s+/).pop(); // "b", "c", "d"
        const curated = existing.planets.find((cp) => {
          const curDesignation = cp.name.split(/\s+/).pop();
          return curDesignation === nasaDesignation;
        });
        if (curated) {
          if (nasaPlanet.eqTemp != null && curated.eqTemp == null) curated.eqTemp = nasaPlanet.eqTemp;
          if (nasaPlanet.inclination != null && curated.inclination == null) curated.inclination = nasaPlanet.inclination;
          if (nasaPlanet.eccentricity != null && curated.eccentricity == null) curated.eccentricity = nasaPlanet.eccentricity;
          if (nasaPlanet.longPericenter != null && curated.longPericenter == null) curated.longPericenter = nasaPlanet.longPericenter;
        }
      }
      continue;
    }

    // Pure NASA system → convert to unified format
    const bv = nasa.star.bv ?? 0.65; // default solar-ish
    unified.set(nasa.id, {
      id: nasa.id,
      name: nasa.name,
      nameBg: null,
      ra: nasa.ra,
      dec: nasa.dec,
      distance: nasa.distance,
      distanceLy: nasa.distanceLy,
      hd: nasa.hd ?? null,
      hip: nasa.hip ?? null,
      tic: nasa.tic ?? null,
      gaia: nasa.gaia ?? null,
      starCount: nasa.starCount ?? 1,
      moonCount: nasa.moonCount ?? null,
      nasaStar: nasa.star,
      stars: [
        {
          name: nasa.star.name,
          nameBg: nasa.star.name,
          type: nasa.star.type ?? 'Unknown',
          temperature: nasa.star.temperature ?? 5500,
          mass: nasa.star.mass ?? 1.0,
          radius: nasa.star.radius ?? 1.0,
          bv,
        },
      ],
      planets: nasa.planets.map((p) => {
        const starMass = nasa.star.mass ?? 1.0;

        // Empirical mass-radius relations (Chen & Kipping 2017)
        // For missing mass: estimate from radius, and vice versa
        const mass = p.mass ?? estimateMassFromRadius(p.radius);
        const radius = p.radius ?? estimateRadiusFromMass(p.mass);

        // Kepler's 3rd law: P² = a³ / M★ (P in years, a in AU, M in solar masses)
        const orbitRadius =
          p.orbitRadius ?? keplerOrbitFromPeriod(p.orbitPeriod, starMass);
        const orbitPeriod =
          p.orbitPeriod ?? keplerPeriodFromOrbit(p.orbitRadius, starMass);

        return {
          name: p.name,
          nameBg: p.name,
          mass,
          radius,
          orbitRadius,
          orbitPeriod,
          habitable: p.habitable,
          confirmed: true,
          hostStar: nasa.star.name,
          inclination: p.inclination ?? undefined,
          eccentricity: p.eccentricity ?? undefined,
          longPericenter: p.longPericenter ?? undefined,
          eqTemp: p.eqTemp ?? undefined,
        };
      }),
      description: null,
      planetCount: nasa.planets.length,
      hasHabitable: nasa.planets.some((p) => p.habitable),
      source: 'nasa',
    });
  }

  // Sort: curated first, then by planet count, then distance
  const result = [...unified.values()].sort((a, b) => {
    // Curated/merged first
    const aScore = a.source === 'curated' || a.source === 'merged' ? 0 : 1;
    const bScore = b.source === 'curated' || b.source === 'merged' ? 0 : 1;
    if (aScore !== bScore) return aScore - bScore;
    // Then by planet count
    const diff = b.planetCount - a.planetCount;
    if (diff !== 0) return diff;
    // Then by distance
    if (a.distance === null) return 1;
    if (b.distance === null) return -1;
    return a.distance - b.distance;
  });

  return result;
}

// --- Empirical estimation functions for missing NASA data ---

/**
 * Chen & Kipping (2017) mass-radius relation.
 * Piecewise power law: Terran → Neptunian → Jovian regimes.
 * Input: radius in Earth radii, Output: mass in Earth masses.
 */
function estimateMassFromRadius(radius: number | null): number {
  if (radius == null || radius <= 0) return 1.0; // truly unknown — safe Earth-like default
  if (radius < 1.23) {
    // Terran: M = R^3.45 (rocky composition)
    return Math.pow(radius, 3.45);
  }
  if (radius < 14.26) {
    // Neptunian: M = 2.69 * R^0.93 (volatile-rich)
    return 2.69 * Math.pow(radius, 0.93);
  }
  // Jovian: M ≈ 317.8 * (R/11.2)^0.53 (gas giant, weak R-M correlation)
  return 317.8 * Math.pow(radius / 11.2, 0.53);
}

/**
 * Inverse of Chen & Kipping — estimate radius from mass.
 * Input: mass in Earth masses, Output: radius in Earth radii.
 */
function estimateRadiusFromMass(mass: number | null): number {
  if (mass == null || mass <= 0) return 1.0;
  if (mass < 2.04) {
    // Terran: R = M^(1/3.45)
    return Math.pow(mass, 1 / 3.45);
  }
  if (mass < 132) {
    // Neptunian: R = (M / 2.69)^(1/0.93)
    return Math.pow(mass / 2.69, 1 / 0.93);
  }
  // Jovian: R = 11.2 * (M / 317.8)^(1/0.53)
  return 11.2 * Math.pow(mass / 317.8, 1 / 0.53);
}

/**
 * Kepler's 3rd law: derive semi-major axis from period.
 * P in days, M★ in solar masses → a in AU.
 */
function keplerOrbitFromPeriod(periodDays: number | null, starMass: number): number {
  if (periodDays == null || periodDays <= 0) return 1.0; // truly unknown
  const periodYears = periodDays / 365.25;
  return Math.pow(periodYears * periodYears * starMass, 1 / 3);
}

/**
 * Kepler's 3rd law: derive period from semi-major axis.
 * a in AU, M★ in solar masses → P in days.
 */
function keplerPeriodFromOrbit(orbitAU: number | null, starMass: number): number {
  if (orbitAU == null || orbitAU <= 0) return 365.25; // truly unknown
  const periodYears = Math.sqrt(Math.pow(orbitAU, 3) / starMass);
  return periodYears * 365.25;
}

/** Try to match NASA hostname to a curated system id */
function findCuratedMatch(nasaName: string, curatedIds: Set<string>): string | null {
  const slug = nasaName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  if (curatedIds.has(slug)) return slug;

  // Try common name mappings
  const aliases: Record<string, string> = {
    'alf-cen-b': 'alpha-centauri',
    'alpha-cen-b': 'alpha-centauri',
    'proxima-cen': 'alpha-centauri',
    'proxima-cen-b': 'alpha-centauri',
    'bet-gem': 'pollux',
    'alf-tau': 'aldebaran',
    fomalhaut: 'fomalhaut',
  };

  return aliases[slug] ?? null;
}

/**
 * Register a dynamically-created system (e.g. solo star from HYG data).
 * Added to the cache so StarDetail can find it by id.
 * Returns the system id.
 */
export function registerDynamicSystem(system: UnifiedSystem): string {
  _cache ??= [];
  // Avoid duplicates
  const existing = _cache.find((s) => s.id === system.id);
  if (!existing) {
    _cache.push(system);
  }
  return system.id;
}
