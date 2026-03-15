#!/usr/bin/env node
// Downloads the HYG star catalog and generates a compact JSON for the app.
// Source: https://github.com/astronexus/HYG-Database (hygdata_v41.csv)
//
// Usage: node scripts/build-hyg-stars.mjs
// Output: src/data/hyg_stars.json

import { writeFileSync } from 'fs';

const CSV_URL =
  'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const OUTPUT = 'src/data/hyg_stars.json';
const MAG_LIMIT = 9.0;

/** Parse a CSV line handling quoted fields (e.g. "","value","") */
function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

console.log('Downloading HYG catalog...');
const res = await fetch(CSV_URL);
if (!res.ok) {
  console.error(`HTTP ${res.status}`);
  process.exit(1);
}

const csv = await res.text();
const lines = csv.split('\n');
const header = parseCSVLine(lines[0]);

// Find column indices
const col = (name) => {
  const i = header.indexOf(name);
  if (i < 0) throw new Error(`Column "${name}" not found. Available: ${header.join(', ')}`);
  return i;
};

const iX = col('x');
const iY = col('y');
const iZ = col('z');
const iMag = col('mag');
const iCI = col('ci');
const iHR = col('hr');
const iHD = col('hd');
const iProper = col('proper');
const iCon = col('con');

const stars = [];

for (let i = 1; i < lines.length; i++) {
  const row = parseCSVLine(lines[i]);
  if (row.length < header.length) continue;

  const mag = parseFloat(row[iMag]);
  if (isNaN(mag) || mag > MAG_LIMIT) continue;

  const x = parseFloat(row[iX]);
  const y = parseFloat(row[iY]);
  const z = parseFloat(row[iZ]);
  if (isNaN(x) || isNaN(y) || isNaN(z)) continue;

  const ci = parseFloat(row[iCI]);
  const hr = parseInt(row[iHR], 10) || undefined;
  const hd = parseInt(row[iHD], 10) || undefined;
  const proper = row[iProper].trim() || undefined;
  const con = row[iCon].trim() || undefined;

  const entry = {
    x: +x.toFixed(2),
    y: +y.toFixed(2),
    z: +z.toFixed(2),
    m: +mag.toFixed(2),
    ci: isNaN(ci) ? 0 : +ci.toFixed(3),
  };

  if (hr) entry.hr = hr;
  if (hd) entry.hd = hd;
  if (proper) entry.n = proper;
  if (con) entry.c = con;

  stars.push(entry);
}

// Sort by magnitude (brightest first)
stars.sort((a, b) => a.m - b.m);

const json = JSON.stringify(stars);
writeFileSync(OUTPUT, json);

const sizeKB = (Buffer.byteLength(json) / 1024).toFixed(0);
console.log(`Written ${stars.length} stars to ${OUTPUT} (${sizeKB} KB)`);
console.log(`  With HR: ${stars.filter((s) => s.hr).length}`);
console.log(`  With HD: ${stars.filter((s) => s.hd).length}`);
console.log(`  With name: ${stars.filter((s) => s.n).length}`);
