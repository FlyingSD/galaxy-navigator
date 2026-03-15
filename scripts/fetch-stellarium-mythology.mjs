#!/usr/bin/env node
// Fetches constellation mythology data from the Stellarium sky cultures
// GitHub repository and generates a JSON file for the app.
//
// Usage: node scripts/fetch-stellarium-mythology.mjs
// Output: public/data/stellarium-mythology.json

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = join(__dirname, '..', 'public', 'data', 'stellarium-mythology.json');

const BASE_RAW =
  'https://raw.githubusercontent.com/Stellarium/stellarium-skycultures/master';

const USER_AGENT = 'MilkyWayExplorer/1.0';
const DELAY_MS = 300;

// Culture folder name → display name
const CULTURES = {
  western: 'Western',
  western_hlad: 'Western (Hlad)',
  western_rey: 'Western (Rey)',
  egyptian: 'Egyptian',
  arabic_arabian_peninsula: 'Arabic (Arabian Peninsula)',
  arabic_al_sufi: 'Arabic (Al-Sufi)',
  chinese: 'Chinese',
  chinese_contemporary: 'Chinese (Contemporary)',
  greek: 'Greek',
  norse: 'Norse',
  indian: 'Indian',
  japanese: 'Japanese',
  korean: 'Korean',
  roman: 'Roman',
  aztec: 'Aztec',
  navajo: 'Navajo',
  inuit: 'Inuit',
  hawaiian: 'Hawaiian',
  mongolian: 'Mongolian',
  belarusian: 'Belarusian',
  macedonian: 'Macedonian',
  romanian: 'Romanian',
  sami: 'Sami',
};

/** Pause for the given number of milliseconds. */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Fetch text from a URL, returning null on failure. */
async function fetchText(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/** Fetch JSON from a URL, returning null on failure. */
async function fetchJSON(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function main() {
  console.log('Fetching Stellarium sky culture mythology data...\n');

  const cultures = {};
  const fetchedNames = [];
  let skipped = 0;

  const entries = Object.entries(CULTURES);

  for (let i = 0; i < entries.length; i++) {
    const [folder, displayName] = entries[i];
    process.stdout.write(`[${i + 1}/${entries.length}] ${displayName} (${folder})... `);

    // Fetch description.md
    const descUrl = `${BASE_RAW}/${folder}/description.md`;
    const description = await fetchText(descUrl);
    await sleep(DELAY_MS);

    // Fetch index.json for constellation names
    const indexUrl = `${BASE_RAW}/${folder}/index.json`;
    const indexData = await fetchJSON(indexUrl);
    await sleep(DELAY_MS);

    if (description == null && indexData == null) {
      console.log('NOT FOUND — skipped');
      skipped++;
      continue;
    }

    const entry = {
      name: displayName,
      description: description ?? '',
    };

    // Extract constellation names from index.json if available
    if (indexData != null) {
      try {
        const constellationNames = {};
        const constellations = indexData.constellations;
        if (Array.isArray(constellations)) {
          for (const c of constellations) {
            if (c.id && c.common_name) {
              const nameObj = c.common_name;
              // common_name can be { english: "...", native: "..." } or just a string
              const name =
                typeof nameObj === 'string'
                  ? nameObj
                  : nameObj.english || nameObj.native || JSON.stringify(nameObj);
              constellationNames[c.id] = name;
            }
          }
        }
        if (Object.keys(constellationNames).length > 0) {
          entry.constellationNames = constellationNames;
        }
      } catch {
        // index.json parsing issue — ignore silently
      }
    }

    cultures[folder] = entry;
    fetchedNames.push(displayName);
    const descLen = description ? description.length : 0;
    const constCount = entry.constellationNames
      ? Object.keys(entry.constellationNames).length
      : 0;
    console.log(
      `OK (desc: ${descLen} chars` +
        (constCount > 0 ? `, ${constCount} constellation names` : '') +
        ')'
    );
  }

  const output = {
    _meta: {
      generatedAt: new Date().toISOString(),
      source: 'Stellarium Sky Cultures (GitHub)',
      cultures: fetchedNames,
    },
    cultures,
  };

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  const json = JSON.stringify(output, null, 2);
  writeFileSync(OUTPUT_PATH, json, 'utf-8');

  const sizeMB = (Buffer.byteLength(json, 'utf-8') / (1024 * 1024)).toFixed(2);
  console.log(`\nDone!`);
  console.log(`  Cultures fetched: ${fetchedNames.length}`);
  console.log(`  Cultures skipped: ${skipped}`);
  console.log(`  Output: ${OUTPUT_PATH}`);
  console.log(`  File size: ${sizeMB} MB (${Buffer.byteLength(json, 'utf-8')} bytes)`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
