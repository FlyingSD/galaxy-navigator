#!/usr/bin/env node
/**
 * Downloads and parses the IAU star names CSV from cyschneck/iau-star-names
 * and saves as structured JSON for the Codex panel.
 *
 * Usage: node scripts/build-iau-star-etymology.mjs
 */

import { createWriteStream, readFileSync, mkdirSync } from 'fs';
import { get } from 'https';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const CSV_URL =
  'https://raw.githubusercontent.com/cyschneck/iau-star-names/main/iau_proper_stars.csv';
const CSV_TMP = resolve(ROOT, 'scripts', '_iau_tmp.csv');
const OUT_PATH = resolve(ROOT, 'docs', 'codex-data', 'iau-star-etymology.json');

// ── helpers ──────────────────────────────────────────────────────────────────

function download(url, dest) {
  return new Promise((res, rej) => {
    const file = createWriteStream(dest);
    get(url, (resp) => {
      if (resp.statusCode === 301 || resp.statusCode === 302) {
        file.close();
        download(resp.headers.location, dest).then(res).catch(rej);
        return;
      }
      resp.pipe(file);
      file.on('finish', () => file.close(res));
    }).on('error', rej);
  });
}

/**
 * Minimal RFC 4180 CSV parser — handles quoted fields with embedded commas
 * and doubled-quote escapes. Returns array of arrays.
 */
function parseCSV(text) {
  const rows = [];
  // Normalise line endings
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  let pos = 0;
  const len = lines.length;

  while (pos < len) {
    const row = [];
    // Skip leading blank lines
    if (lines[pos] === '\n') {
      pos++;
      continue;
    }

    while (pos < len && lines[pos] !== '\n') {
      if (lines[pos] === '"') {
        // Quoted field
        pos++; // skip opening quote
        let field = '';
        while (pos < len) {
          if (lines[pos] === '"') {
            if (lines[pos + 1] === '"') {
              // Escaped double-quote
              field += '"';
              pos += 2;
            } else {
              pos++; // skip closing quote
              break;
            }
          } else {
            field += lines[pos++];
          }
        }
        row.push(field.trim());
        // Skip comma or end-of-line
        if (lines[pos] === ',') pos++;
      } else {
        // Unquoted field
        let field = '';
        while (pos < len && lines[pos] !== ',' && lines[pos] !== '\n') {
          field += lines[pos++];
        }
        row.push(field.trim());
        if (lines[pos] === ',') pos++;
      }
    }

    if (pos < len && lines[pos] === '\n') pos++;

    if (row.length > 0) {
      rows.push(row);
    }
  }

  return rows;
}

// ── column indices (0-based) ──────────────────────────────────────────────────
// Proper Names,WGSN-id,Designation,HIP,Bayer ID,Simbad spelling,
// Constellation,Origin,Ethnic-Cultural_Group_or_Language,Reference,Date of Adoption
const COL_NAME = 0;
const COL_WGSN = 1;
const COL_HIP = 3;
const COL_BAYER = 4;
const COL_CONST = 6;
const COL_ORIGIN = 7;
const COL_CULTURE = 8;

// ── main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('Downloading CSV…');
  await download(CSV_URL, CSV_TMP);
  console.log(`Saved to ${CSV_TMP}`);

  const raw = readFileSync(CSV_TMP, 'utf8');
  const rows = parseCSV(raw);
  console.log(`Parsed ${rows.length} rows (including header)`);

  // Skip header row
  const data = rows.slice(1);

  const stars = {};
  let skipped = 0;

  for (const row of data) {
    const name = row[COL_NAME]?.trim();
    const origin = row[COL_ORIGIN]?.trim();

    // Skip if no name or no origin text
    if (!name || !origin) {
      skipped++;
      continue;
    }

    const key = name.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().replace(/\s+/g, ' ');

    const hipRaw = row[COL_HIP]?.trim();
    const wgsnRaw = row[COL_WGSN]?.trim();
    const hip = hipRaw && /^\d+$/.test(hipRaw) ? parseInt(hipRaw, 10) : null;
    const wgsnId = wgsnRaw && /^\d+$/.test(wgsnRaw) ? parseInt(wgsnRaw, 10) : null;

    stars[key] = {
      name,
      hip,
      constellation: row[COL_CONST]?.trim() || '',
      origin,
      culture: row[COL_CULTURE]?.trim() || '',
      bayer: row[COL_BAYER]?.trim() || '',
      wgsn_id: wgsnId,
    };
  }

  const count = Object.keys(stars).length;
  console.log(`Stars with origin: ${count}  |  Skipped (no origin): ${skipped}`);

  const output = {
    _meta: {
      source: 'cyschneck/iau-star-names',
      license: 'MIT',
      count,
    },
    stars,
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  const json = JSON.stringify(output, null, 2);

  // Write to file using Node built-ins
  const { writeFileSync } = await import('fs');
  writeFileSync(OUT_PATH, json, 'utf8');
  console.log(`Written → ${OUT_PATH}`);
  console.log(`File size: ${(json.length / 1024).toFixed(1)} KB`);
  console.log(`Total stars with etymology: ${count}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
