import { OctreeNode } from './Octree';

// Real proportional scale: 1 parsec = 200 Three.js units
// Alpha Centauri: 1.3 pc = 260 units (well beyond solar system ~50 units)
// Deneb: 800 pc = 160,000 units (within float32 precision)
// Parallax is automatic — no log compression, real distances preserved
export const PARSEC_TO_UNIT = 200;
const HALF_SIZE = 200_000;
const FIELDS_PER_STAR = 11;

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

// ── Load pre-computed binary (built by scripts/build-star-binary.mjs) ──
const stars: StarPosition[] = [];
const octree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);

const binResponse = await fetch('/data/hyg_stars.bin');
const binBuffer = await binResponse.arrayBuffer();
const headerView = new Uint32Array(binBuffer, 0, 1);
const starCount = headerView[0];
const floats = new Float32Array(binBuffer, 4, starCount * FIELDS_PER_STAR);

const strResponse = await fetch('/data/hyg_stars_strings.json');
const strData: { names: Record<string, string>; constell: Record<string, string> } =
  await strResponse.json();

for (let i = 0; i < starCount; i++) {
  const o = i * FIELDS_PER_STAR;
  const flags = floats[o + 9];

  const star: StarPosition = {
    x: floats[o + 0],
    y: floats[o + 1],
    z: floats[o + 2],
    bv: floats[o + 3],
    mag: floats[o + 4],
    absMag: floats[o + 5],
    size: floats[o + 6],
    hr: floats[o + 7],
    hd: floats[o + 8],
    name: strData.names[i],
    constellation: strData.constell[i],
    isConstellationStar: (flags & 1) !== 0,
    hasExoplanets: (flags & 2) !== 0,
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
