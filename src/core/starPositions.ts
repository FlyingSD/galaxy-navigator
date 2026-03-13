import { OctreeNode } from './Octree';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import hygData from '../data/hyg_stars.json';

// Logarithmic scale: preserves direction, compresses distance
// log10(1 pc + 1) * 800 = 241 units (nearest star)
// log10(500 pc + 1) * 800 = 2160 units (farthest naked-eye star)
// Solar system at 0-52 units is well separated
const LOG_SCALE = 800;
const HALF_SIZE = 2500;

export interface StarPosition {
  x: number;
  y: number;
  z: number;
  bv: number;
  mag: number;
  size: number;
  hr: number;
  name?: string;
  constellation?: string;
  isConstellationStar: boolean;
}

interface HygEntry {
  x: number;
  y: number;
  z: number;
  m: number;
  ci: number;
  hr?: number;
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

// Convert magnitude to point size (brighter = bigger)
function magToSize(mag: number, isConstellation: boolean): number {
  // Constellation stars get a boost to stand out
  const boost = isConstellation ? 3 : 0;

  if (mag < 1.5) return 10 - mag * 2 + boost; // bright: 7-10 (+3)
  if (mag < 3.5) return 5 - mag * 0.6 + boost; // medium: 2.9-4.1 (+3)
  return Math.max(0.5, 2.0 - mag * 0.2) + boost; // dim: 0.5-0.7 (+3)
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

  // Log-compress distance, preserve direction
  const logDist = Math.log10(realDist + 1) * LOG_SCALE;
  const scale = logDist / realDist;

  const x = ry * scale; // HYG y (RA=6h) → Three.js x
  const y = rz * scale; // HYG z (NCP)   → Three.js y
  const z = rx * scale; // HYG x (RA=0h) → Three.js z

  const hr = entry.hr ?? 0;
  const isConstellation = constellationHRs.has(hr);

  const star: StarPosition = {
    x,
    y,
    z,
    bv: entry.ci,
    mag: entry.m,
    size: magToSize(entry.m, isConstellation),
    hr,
    name: entry.n,
    constellation: entry.c,
    isConstellationStar: isConstellation,
  };
  stars.push(star);
  octree.insert(star, 5, 6);
}

const STAR_COUNT = stars.length;

export { stars, octree, STAR_COUNT, LOG_SCALE };
