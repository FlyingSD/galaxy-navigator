import { OctreeNode } from './Octree';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { HR_TO_SYSTEM } from '../data/starSystems';
import hygData from '../data/hyg_stars.json';
import exoplanetHDs from '../data/exoplanetHDs.json';

// Real proportional scale: 1 parsec = 200 Three.js units
// Alpha Centauri: 1.3 pc = 260 units (well beyond solar system ~50 units)
// Deneb: 800 pc = 160,000 units (within float32 precision)
// Parallax is automatic — no log compression, real distances preserved
export const PARSEC_TO_UNIT = 200;
const HALF_SIZE = 200_000;

export interface StarPosition {
  x: number;
  y: number;
  z: number;
  bv: number;
  mag: number;
  absMag: number;
  size: number;
  hr: number;
  hd: number;
  name?: string;
  constellation?: string;
  isConstellationStar: boolean;
  hasExoplanets: boolean;
}

interface HygEntry {
  x: number;
  y: number;
  z: number;
  m: number;
  ci: number;
  hr?: number;
  hd?: number;
  n?: string;
  c?: string;
}

// Collect all HR numbers used in constellation lines
const constellationHRs = new Set<number>();
for (const data of Object.values(constelations)) {
  for (const hr of data.stars) {
    constellationHRs.add(hr);
  }
}

// HD numbers of stars with confirmed exoplanets (from NASA TAP API)
const exoplanetHDSet = new Set(exoplanetHDs);

// Convert magnitude to point size (brighter = bigger)
function magToSize(mag: number, isNotable: boolean): number {
  let base: number;
  if (mag < 1.5)
    base = 10 - mag * 2; // bright: 7-10
  else if (mag < 3.5)
    base = 5 - mag * 0.6; // medium: 2.9-4.1
  else base = Math.max(0.5, 2.0 - mag * 0.2); // dim: 0.5-0.7

  // Notable stars (constellation, named, has system) get a boost
  // and a minimum size so they're always visible
  if (isNotable) return Math.max(3.5, base + 3);
  return base;
}

const entries = hygData as HygEntry[];
const stars: StarPosition[] = [];
const octree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);

for (const entry of entries) {
  // HYG x,y,z are in parsecs (equatorial: x→RA=0h, y→RA=6h, z→NCP)
  // Three.js equirectangular convention: z→RA=0h, x→RA=6h, y→NCP
  // Remap: HYG(x,y,z) → Three.js(y→x, z→y, x→z)
  const rx = entry.x;
  const ry = entry.y;
  const rz = entry.z;

  const realDist = Math.sqrt(rx * rx + ry * ry + rz * rz);
  if (realDist < 0.001) continue; // skip origin/Sun

  // Direct scale — no log compression, real proportional distances
  const x = ry * PARSEC_TO_UNIT; // HYG y (RA=6h) → Three.js x
  const y = rz * PARSEC_TO_UNIT; // HYG z (NCP)   → Three.js y
  const z = rx * PARSEC_TO_UNIT; // HYG x (RA=0h) → Three.js z

  // Compute absolute magnitude: M = m - 5*log10(d) + 5
  const absMag = entry.m - 5 * Math.log10(realDist) + 5;

  const hr = entry.hr ?? 0;
  const hd = entry.hd ?? 0;
  const isConstellation = constellationHRs.has(hr);
  const hasSystem = hr !== 0 && HR_TO_SYSTEM[hr] != null;
  const hasExoplanets = hd !== 0 && exoplanetHDSet.has(hd);
  const isNotable = isConstellation || hasSystem || hasExoplanets || entry.n != null;

  const star: StarPosition = {
    x,
    y,
    z,
    bv: entry.ci,
    mag: entry.m,
    absMag,
    size: magToSize(entry.m, isNotable),
    hr,
    hd,
    name: entry.n,
    constellation: entry.c,
    isConstellationStar: isConstellation,
    hasExoplanets,
  };
  stars.push(star);
  octree.insert(star, 8, 6);
}

const STAR_COUNT = stars.length;

/** Recover real distance in light-years from a star position. */
function starDistanceLy(star: StarPosition): number {
  const dist = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
  const parsecs = dist / PARSEC_TO_UNIT;
  return parsecs * 3.26156;
}

export { stars, octree, STAR_COUNT, starDistanceLy };
