/**
 * Converts hyg_stars.json → hyg_stars.bin (pre-computed binary)
 * + hyg_stars_strings.json (name/constellation lookup)
 *
 * Pre-computes EVERYTHING that starPositions.ts currently does at runtime:
 * - Coordinate remap (HYG equatorial → Three.js) × PARSEC_TO_UNIT
 * - Absolute magnitude from apparent magnitude + distance
 * - Point size from magnitude + notable flags
 * - Constellation/exoplanet/system flags
 *
 * Binary format:
 *   Header: uint32 starCount
 *   Per star (44 bytes = 11 float32):
 *     [0] x          — Three.js position (HYG y × 200)
 *     [1] y          — Three.js position (HYG z × 200)
 *     [2] z          — Three.js position (HYG x × 200)
 *     [3] bv         — B-V color index
 *     [4] mag        — apparent magnitude
 *     [5] absMag     — absolute magnitude
 *     [6] size       — pre-computed point size
 *     [7] hr         — HR catalog number (0 if none)
 *     [8] hd         — HD catalog number (0 if none)
 *     [9] flags      — bitfield: bit0=isConstellationStar, bit1=hasExoplanets
 *     [10] reserved  — 0
 *
 * Usage: node scripts/build-star-binary.mjs
 */

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const SRC_STARS = join(process.cwd(), 'src', 'data', 'hyg_stars.json');
const SRC_EXOPLANETS = join(process.cwd(), 'src', 'data', 'exoplanetHDs.json');
const SRC_STAR_SYSTEMS = join(process.cwd(), 'src', 'data', 'starSystems.ts');
const OUT_BIN = join(process.cwd(), 'public', 'data', 'hyg_stars.bin');
const OUT_STRINGS = join(process.cwd(), 'public', 'data', 'hyg_stars_strings.json');

const PARSEC_TO_UNIT = 200;
const FIELDS_PER_STAR = 11;

// ── Load dependencies ──

console.log('Loading data...');
const entries = JSON.parse(readFileSync(SRC_STARS, 'utf8'));
const exoplanetHDs = new Set(JSON.parse(readFileSync(SRC_EXOPLANETS, 'utf8')));

// Extract HR_TO_SYSTEM keys from starSystems.ts (parse the export)
const starSystemsSrc = readFileSync(SRC_STAR_SYSTEMS, 'utf8');
const hrToSystemKeys = new Set();
const hrRegex = /(\d+):/g;
let match;
const hrBlockMatch = starSystemsSrc.match(/HR_TO_SYSTEM[^{]*\{([^}]+)\}/s);
if (hrBlockMatch) {
  const block = hrBlockMatch[1];
  while ((match = hrRegex.exec(block)) !== null) {
    hrToSystemKeys.add(Number(match[1]));
  }
}
console.log('  HR_TO_SYSTEM keys:', hrToSystemKeys.size);

// Build constellation HR set from three-starmap
const constellationHRs = new Set();
try {
  const modPath = join(process.cwd(), 'node_modules', 'three-starmap', 'src', 'data', 'ConstellationLines.js');
  const mod = await import('file:///' + modPath.replace(/\\/g, '/'));
  const constelations = mod.constelations || (mod.default && mod.default.constelations);
  if (constelations) {
    for (const data of Object.values(constelations)) {
      for (const hr of data.stars) {
        constellationHRs.add(hr);
      }
    }
  }
} catch (e) {
  console.warn('  Warning: Could not load ConstellationLines:', e.message);
}
console.log('  Constellation HRs:', constellationHRs.size);
console.log('  Exoplanet HDs:', exoplanetHDs.size);
console.log('  Star entries:', entries.length);

// ── Magnitude → size (same logic as starPositions.ts) ──
function magToSize(mag, isNotable) {
  let base;
  if (mag < 1.5) base = 10 - mag * 2;
  else if (mag < 3.5) base = 5 - mag * 0.6;
  else base = Math.max(0.5, 2.0 - mag * 0.2);
  if (isNotable) return Math.max(3.5, base + 3);
  return base;
}

// ── Build binary ──
console.log('\nBuilding binary...');
let skipped = 0;
const validEntries = [];

for (const entry of entries) {
  const rx = entry.x, ry = entry.y, rz = entry.z;
  const realDist = Math.sqrt(rx * rx + ry * ry + rz * rz);
  if (realDist < 0.001) { skipped++; continue; }

  const x = ry * PARSEC_TO_UNIT;
  const y = rz * PARSEC_TO_UNIT;
  const z = rx * PARSEC_TO_UNIT;
  const absMag = entry.m - 5 * Math.log10(realDist) + 5;
  const hr = entry.hr ?? 0;
  const hd = entry.hd ?? 0;
  const isConstellation = constellationHRs.has(hr);
  const hasSystem = hr !== 0 && hrToSystemKeys.has(hr);
  const hasExoplanets = hd !== 0 && exoplanetHDs.has(hd);
  const isNotable = isConstellation || hasSystem || hasExoplanets || entry.n != null;
  const size = magToSize(entry.m, isNotable);
  const flags = (isConstellation ? 1 : 0) | (hasExoplanets ? 2 : 0);

  validEntries.push({
    x, y, z, bv: entry.ci, mag: entry.m, absMag, size, hr, hd, flags,
    name: entry.n, constellation: entry.c,
  });
}

console.log('  Skipped:', skipped, '(Sun/origin)');
console.log('  Valid stars:', validEntries.length);

const buffer = new ArrayBuffer(validEntries.length * FIELDS_PER_STAR * 4);
const floats = new Float32Array(buffer);
const names = {};
const constell = {};

for (let i = 0; i < validEntries.length; i++) {
  const s = validEntries[i];
  const o = i * FIELDS_PER_STAR;
  floats[o + 0] = s.x;
  floats[o + 1] = s.y;
  floats[o + 2] = s.z;
  floats[o + 3] = s.bv;
  floats[o + 4] = s.mag;
  floats[o + 5] = s.absMag;
  floats[o + 6] = s.size;
  floats[o + 7] = s.hr;
  floats[o + 8] = s.hd;
  floats[o + 9] = s.flags;
  floats[o + 10] = 0;

  if (s.name) names[i] = s.name;
  if (s.constellation) constell[i] = s.constellation;
}

// Header: uint32 starCount + float32 data
const headerBuf = new ArrayBuffer(4);
new Uint32Array(headerBuf)[0] = validEntries.length;
const finalBuf = Buffer.concat([Buffer.from(headerBuf), Buffer.from(buffer)]);

writeFileSync(OUT_BIN, finalBuf);
console.log('  Binary:', OUT_BIN, '(' + (finalBuf.length / 1024).toFixed(0) + ' KB)');

writeFileSync(OUT_STRINGS, JSON.stringify({ names, constell }));
const strSize = readFileSync(OUT_STRINGS).length;
console.log('  Strings:', OUT_STRINGS, '(' + (strSize / 1024).toFixed(0) + ' KB)');

// ── Verify ──
console.log('\nVerifying...');
const EPSILON = 0.01;
let mismatches = 0;

const readBin = readFileSync(OUT_BIN);
const starCount = new Uint32Array(readBin.buffer, readBin.byteOffset, 1)[0];
const readFloats = new Float32Array(
  readBin.buffer, readBin.byteOffset + 4, starCount * FIELDS_PER_STAR,
);

if (starCount !== validEntries.length) {
  console.error('  Star count mismatch:', starCount, 'vs', validEntries.length);
  process.exit(1);
}

for (let i = 0; i < validEntries.length; i++) {
  const s = validEntries[i];
  const o = i * FIELDS_PER_STAR;
  const checks = [
    ['x', s.x], ['y', s.y], ['z', s.z],
    ['bv', s.bv], ['mag', s.mag], ['absMag', s.absMag],
    ['size', s.size], ['hr', s.hr], ['hd', s.hd], ['flags', s.flags],
  ];
  for (let j = 0; j < checks.length; j++) {
    const expected = checks[j][1];
    const actual = readFloats[o + j];
    if (Math.abs(expected - actual) > EPSILON) {
      console.error('  MISMATCH star #' + i + ' ' + checks[j][0] + ': expected ' + expected + ', got ' + actual);
      mismatches++;
      if (mismatches > 10) { console.error('  ... stopping'); process.exit(1); }
    }
  }
}

const strData = JSON.parse(readFileSync(OUT_STRINGS, 'utf8'));
for (let i = 0; i < validEntries.length; i++) {
  const s = validEntries[i];
  if (s.name && strData.names[i] !== s.name) { mismatches++; }
  if (s.constellation && strData.constell[i] !== s.constellation) { mismatches++; }
}

if (mismatches === 0) {
  console.log('  ✓ ALL ' + validEntries.length + ' stars verified');
  const jsonSize = readFileSync(SRC_STARS).length;
  console.log('\nSize comparison:');
  console.log('  JSON: ' + (jsonSize / 1024 / 1024).toFixed(1) + ' MB');
  console.log('  Binary + strings: ' + ((finalBuf.length + strSize) / 1024 / 1024).toFixed(1) + ' MB');
  console.log('  Savings: ' + (100 - (finalBuf.length + strSize) / jsonSize * 100).toFixed(0) + '%');
} else {
  console.error('  ✗ ' + mismatches + ' mismatches!');
  process.exit(1);
}
