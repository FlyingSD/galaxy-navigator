#!/usr/bin/env node
/**
 * Parse Open Exoplanet Catalogue XML and extract systems with descriptions.
 * Uses only Node.js built-in modules (no npm dependencies).
 * Downloads and decompresses the gzip in-process via https + zlib.
 *
 * Usage: node scripts/parse-oec-descriptions.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import https from 'node:https';

const xmlPath = '/tmp/oec_systems.xml';
const gzUrl = 'https://github.com/OpenExoplanetCatalogue/oec_gzip/raw/master/systems.xml.gz';

/** Follow redirects and return the response body as a Buffer */
function fetchBuffer(url, maxRedirects = 5) {
  return new Promise((res, rej) => {
    if (maxRedirects <= 0) return rej(new Error('Too many redirects'));
    https.get(url, (resp) => {
      if (resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location) {
        resp.resume();
        return res(fetchBuffer(resp.headers.location, maxRedirects - 1));
      }
      if (resp.statusCode !== 200) {
        resp.resume();
        return rej(new Error(`HTTP ${resp.statusCode}`));
      }
      const chunks = [];
      resp.on('data', (c) => chunks.push(c));
      resp.on('end', () => res(Buffer.concat(chunks)));
      resp.on('error', rej);
    }).on('error', rej);
  });
}

let xml;
if (existsSync(xmlPath)) {
  console.log('Using cached XML...');
  xml = readFileSync(xmlPath, 'utf-8');
} else {
  console.log('Downloading OEC gzip...');
  const gzBuf = await fetchBuffer(gzUrl);
  console.log(`Downloaded ${(gzBuf.length / 1024).toFixed(0)} KB, decompressing...`);
  const xmlBuf = gunzipSync(gzBuf);
  writeFileSync(xmlPath, xmlBuf);
  xml = xmlBuf.toString('utf-8');
}

console.log(`XML size: ${(xml.length / 1024 / 1024).toFixed(1)} MB`);

// --- Parse systems via regex ---
const systemRegex = /<system>([\s\S]*?)<\/system>/g;
const nameRegex = /<name>(.*?)<\/name>/g;
const descRegex = /<description>([\s\S]*?)<\/description>/g;
const starBlockRegex = /<star>([\s\S]*?)<\/star>/g;
const planetBlockRegex = /<planet>([\s\S]*?)<\/planet>/g;

function extractAll(regex, text) {
  const results = [];
  let m;
  while ((m = regex.exec(text)) !== null) results.push(m[1].trim());
  regex.lastIndex = 0;
  return results;
}

function toKebab(name) {
  return name
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

let totalSystems = 0;
const output = {};

let sysMatch;
while ((sysMatch = systemRegex.exec(xml)) !== null) {
  totalSystems++;
  const sysBlock = sysMatch[1];

  // System-level names (before first <star>)
  const firstStarIdx = sysBlock.indexOf('<star>');
  const sysHeader = firstStarIdx >= 0 ? sysBlock.slice(0, firstStarIdx) : sysBlock;
  const sysNames = extractAll(nameRegex, sysHeader);

  // System-level descriptions
  const sysDescs = extractAll(descRegex, sysHeader);

  // Stars
  const starBlocks = extractAll(starBlockRegex, sysBlock);
  const starNames = [];
  const allPlanetNames = [];
  const planetDescriptions = {};

  for (const starBlock of starBlocks) {
    // Star names (outside planet blocks)
    const firstPlanetIdx = starBlock.indexOf('<planet>');
    const starHeader = firstPlanetIdx >= 0 ? starBlock.slice(0, firstPlanetIdx) : starBlock;
    const sNames = extractAll(nameRegex, starHeader);
    starNames.push(...sNames);

    // Star-level descriptions
    const starDescs = extractAll(descRegex, starHeader);
    if (starDescs.length > 0) sysDescs.push(...starDescs);

    // Planets within this star
    const pBlocks = extractAll(planetBlockRegex, starBlock);
    for (const pBlock of pBlocks) {
      const pNames = extractAll(nameRegex, pBlock);
      allPlanetNames.push(...pNames);
      const pDescs = extractAll(descRegex, pBlock);
      if (pDescs.length > 0 && pNames.length > 0) {
        planetDescriptions[toKebab(pNames[0])] = pDescs.join(' ');
      }
      // Also count planet descriptions toward system having descriptions
      if (pDescs.length > 0) sysDescs.push(...pDescs);
    }
  }

  // Free-floating planets (directly under system, not in a star)
  let sysWithoutStars = sysBlock;
  for (const sb of starBlocks) {
    sysWithoutStars = sysWithoutStars.replace(`<star>${sb}</star>`, '');
  }
  const freeFloatingPlanets = extractAll(planetBlockRegex, sysWithoutStars);
  for (const pBlock of freeFloatingPlanets) {
    const pNames = extractAll(nameRegex, pBlock);
    allPlanetNames.push(...pNames);
    const pDescs = extractAll(descRegex, pBlock);
    if (pDescs.length > 0 && pNames.length > 0) {
      planetDescriptions[toKebab(pNames[0])] = pDescs.join(' ');
    }
    if (pDescs.length > 0) sysDescs.push(...pDescs);
  }

  // Skip systems with no descriptions at all
  if (sysDescs.length === 0) continue;

  const primaryName = sysNames[0] || starNames[0] || 'Unknown';
  const key = toKebab(primaryName);

  // Build the main description: system-level descriptions first,
  // deduplicate by removing planet descs from the main list
  const planetDescTexts = new Set(Object.values(planetDescriptions));
  const mainDescs = sysDescs.filter(d => !planetDescTexts.has(d));
  const description = mainDescs.length > 0
    ? mainDescs.join(' ')
    : sysDescs[0]; // fallback: use first description

  const entry = {
    names: [...new Set([...sysNames, ...starNames])].filter(Boolean),
    description,
    planets: [...new Set(allPlanetNames)],
  };

  if (Object.keys(planetDescriptions).length > 0) {
    entry.planetDescriptions = planetDescriptions;
  }

  output[key] = entry;
}

// --- Write JSON ---
const outDir = resolve('docs/codex-data');
mkdirSync(outDir, { recursive: true });

const result = {
  _meta: {
    source: 'Open Exoplanet Catalogue',
    license: 'MIT',
    fetchedAt: new Date().toISOString(),
    totalSystems,
    withDescriptions: Object.keys(output).length,
  },
  systems: output,
};

const outPath = resolve(outDir, 'oec-descriptions.json');
writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf-8');

console.log(`\nDone!`);
console.log(`  Total systems in OEC: ${totalSystems}`);
console.log(`  Systems with descriptions: ${Object.keys(output).length}`);
console.log(`  Output: ${outPath}`);

// Show 5 examples
const keys = Object.keys(output).slice(0, 5);
console.log('\n--- First 5 entries ---');
for (const k of keys) {
  const e = output[k];
  console.log(`\n[${k}]`);
  console.log(`  Names: ${e.names.join(', ')}`);
  console.log(`  Planets: ${e.planets.join(', ')}`);
  console.log(`  Description: ${e.description.slice(0, 200)}${e.description.length > 200 ? '...' : ''}`);
  if (e.planetDescriptions) {
    console.log(`  Planet descriptions: ${Object.keys(e.planetDescriptions).join(', ')}`);
  }
}
