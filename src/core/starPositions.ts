import { OctreeNode } from './Octree';
import hygData from '../data/hyg_stars.json';

// Scale: 1 parsec = 0.7 units → max 500pc = 350 units = HALF_SIZE
const PARSEC_SCALE = 5;
const HALF_SIZE = 2500;

// Stars closer than this get pushed outward (well beyond solar system orbits ~52 units)
const MIN_STAR_DIST = 250;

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

// Convert magnitude to point size (brighter = bigger, but not enormous)
function magToSize(mag: number): number {
  if (mag < 1.5) return 8 - mag * 1.5; // bright: ~6-10
  if (mag < 3.5) return 4 - mag * 0.5; // medium: 2.2-3.2
  return Math.max(0.4, 1.8 - mag * 0.2); // dim: 0.4-0.5
}

const entries = hygData as HygEntry[];
const stars: StarPosition[] = [];
const octree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);

for (const entry of entries) {
  let x = entry.x * PARSEC_SCALE;
  let y = entry.y * PARSEC_SCALE;
  let z = entry.z * PARSEC_SCALE;

  // Push nearby stars outward — preserves direction, clears solar system zone
  const rawDist = Math.sqrt(x * x + y * y + z * z);
  if (rawDist > 0.01 && rawDist < MIN_STAR_DIST) {
    const scale = MIN_STAR_DIST / rawDist;
    x *= scale;
    y *= scale;
    z *= scale;
  }

  const star: StarPosition = {
    x,
    y,
    z,
    bv: entry.ci,
    mag: entry.m,
    size: magToSize(entry.m),
    hr: entry.hr ?? 0,
    name: entry.n,
    constellation: entry.c,
  };
  stars.push(star);
  octree.insert(star, 5, 6);
}

const STAR_COUNT = stars.length;

export { stars, octree, STAR_COUNT };
