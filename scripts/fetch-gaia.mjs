#!/usr/bin/env node
/**
 * Fetch stars from ESA Gaia DR3 in magnitude batches and merge into binary file.
 *
 * Usage:  node scripts/fetch-gaia.mjs
 * Output: public/data/gaia_stars.bin
 *
 * Binary format: 20 bytes per star (5 × Float32, little-endian)
 *   [x, y, z, magnitude, bp_rp_color]
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'data');
const OUT_FILE = join(OUT_DIR, 'gaia_stars.bin');

const TAP_URL = 'https://gea.esac.esa.int/tap-server/tap/sync';
const MAX_DIST_PC = 10000;
const BYTES_PER_STAR = 20;

// Magnitude ranges — each batch fetches up to 2M stars
const MAG_RANGES = [
  { min: -2, max: 8, label: 'bright (mag < 8)' },
  { min: 8, max: 10, label: 'medium-bright (8-10)' },
  { min: 10, max: 12, label: 'medium (10-12)' },
  { min: 12, max: 13, label: 'medium-dim (12-13)' },
  { min: 13, max: 14, label: 'dim (13-14)' },
  { min: 14, max: 15, label: 'faint (14-15)' },
  { min: 15, max: 16, label: 'very faint (15-16)' },
];

function buildQuery(minMag, maxMag) {
  return `SELECT TOP 2000000
  ra, dec, parallax, phot_g_mean_mag, bp_rp
FROM gaiadr3.gaia_source
WHERE parallax > 0.1
  AND phot_g_mean_mag >= ${minMag}
  AND phot_g_mean_mag < ${maxMag}
  AND phot_g_mean_mag IS NOT NULL
ORDER BY phot_g_mean_mag ASC`;
}

async function fetchBatch(minMag, maxMag, label) {
  console.log(`  Fetching ${label}...`);

  const params = new URLSearchParams({
    REQUEST: 'doQuery',
    LANG: 'ADQL',
    FORMAT: 'csv',
    QUERY: buildQuery(minMag, maxMag),
  });

  const response = await fetch(TAP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });

  if (!response.ok) {
    console.error(`  FAILED ${label}: ${response.status}`);
    return [];
  }

  const csv = await response.text();
  const lines = csv.trim().split('\n');
  const stars = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 5) continue;

    const ra = parseFloat(cols[0]);
    const dec = parseFloat(cols[1]);
    const parallax = parseFloat(cols[2]);
    const mag = parseFloat(cols[3]);
    const bpRp = parseFloat(cols[4]);

    if (isNaN(ra) || isNaN(dec) || isNaN(parallax) || parallax <= 0) continue;

    const distPc = 1000.0 / parallax;
    if (distPc > MAX_DIST_PC || distPc < 0) continue;

    const raRad = (ra * Math.PI) / 180;
    const decRad = (dec * Math.PI) / 180;
    const cosD = Math.cos(decRad);

    stars.push({
      x: distPc * cosD * Math.cos(raRad),
      y: distPc * cosD * Math.sin(raRad),
      z: distPc * Math.sin(decRad),
      mag,
      bpRp: isNaN(bpRp) ? 0 : bpRp,
    });
  }

  console.log(`  ✓ ${label}: ${stars.length} stars`);
  return stars;
}

async function main() {
  console.log('Fetching Gaia DR3 stars in magnitude batches...');
  console.log(`Batches: ${MAG_RANGES.length}, max 2M per batch\n`);

  const allStars = [];

  for (const range of MAG_RANGES) {
    const stars = await fetchBatch(range.min, range.max, range.label);
    for (let i = 0; i < stars.length; i++) allStars.push(stars[i]);
    console.log(`  Running total: ${allStars.length}\n`);
  }

  console.log(`\nTotal stars: ${allStars.length}`);

  const buffer = new ArrayBuffer(allStars.length * BYTES_PER_STAR);
  const view = new DataView(buffer);

  for (let i = 0; i < allStars.length; i++) {
    const off = i * BYTES_PER_STAR;
    const s = allStars[i];
    view.setFloat32(off, s.x, true);
    view.setFloat32(off + 4, s.y, true);
    view.setFloat32(off + 8, s.z, true);
    view.setFloat32(off + 12, s.mag, true);
    view.setFloat32(off + 16, s.bpRp, true);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, Buffer.from(buffer));

  const sizeMB = (buffer.byteLength / (1024 * 1024)).toFixed(2);
  console.log(`\nWrote ${OUT_FILE}`);
  console.log(`  Stars: ${allStars.length}`);
  console.log(`  Size: ${sizeMB} MB (${buffer.byteLength} bytes)`);
}

main().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
