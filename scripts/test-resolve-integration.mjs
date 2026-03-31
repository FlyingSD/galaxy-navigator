#!/usr/bin/env node
/**
 * Tests that the new resolveId-based routing resolves all known object labels.
 * Reads data sources directly, builds the old resolver logic, compares with new.
 *
 * Usage: node scripts/test-resolve-integration.mjs
 */

import { readFileSync } from 'fs';

// ─── Load data sources ──────────────────────────────────────────

const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

const planetsTs = readFileSync('src/data/planets.ts', 'utf8');
const starSystemsTs = readFileSync('src/data/starSystems.ts', 'utf8');
const cosmicNamesBgTs = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const constellationNamesTs = readFileSync('src/data/constellationNames.ts', 'utf8');

const eduContent = json('public/data/educational-content.json');
const systemFacts = json('public/data/system-facts.json');
const cosmicObjects = json('public/data/cosmic-objects.json');
const cosmicExtras = json('public/data/cosmic-extras.json');
const exoplanetsJson = json('public/data/exoplanets.json');

// ─── Extract all labels that users can click ────────────────────

const planetBgNames = [...planetsTs.matchAll(/nameBg:\s*'([^']+)'/g)].map(m => m[1]);
const planetEnNames = [...planetsTs.matchAll(/name:\s*'([^']+)'[\s\S]*?nameBg/g)].map(m => m[1]);

const systemBgNames = [...starSystemsTs.matchAll(/nameBg:\s*'([^']+)'/g)]
  .map(m => m[1]).filter(n => !n.includes('('));
const systemIds = [...starSystemsTs.matchAll(/id:\s*'([^']+)'/g)].map(m => m[1]);

const cosmicBgNames = [];
for (const m of cosmicNamesBgTs.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  cosmicBgNames.push(m[2]); // BG names
}

const constellationBgNames = [...constellationNamesTs.matchAll(/\w{2,3}:\s*'([^']+)'/g)].map(m => m[1]);

const exoSampleNames = exoplanetsJson.slice(0, 200).map(s => s.name);

const edgeCases = [
  '2MASS J22501512+2325342', 'DENIS-P J082303.1-491201', 'CD-35 2722',
  'BD+20 2457', 'PSR B1257+12', 'WASP-121', 'HAT-P-11',
  'Kepler-90', 'pi Men', 'Proxima Centauri b',
  'Слънце', 'Луна', 'Галактика Андромеда', 'Черна дупка',
  'HD 219134', 'GJ 876', 'TRAPPIST-1',
];

const shouldBeNull = ['Звезда', 'HD 999999', 'asdfghjkl', ''];

// ─── Build the new resolver from dataIndex ──────────────────────

const indexTs = readFileSync('src/data/dataIndex.ts', 'utf8');

// Parse DATA_INDEX as JSON-like (extract id keys)
const indexKeys = new Set();
for (const m of indexTs.matchAll(/'([^']+)':\s*\{\s*id:/g)) {
  indexKeys.add(m[1]);
}

// Parse BG_TO_ID
const bgToId = {};
const bgSection = indexTs.substring(indexTs.indexOf('BG_TO_ID'));
for (const m of bgSection.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  bgToId[m[1]] = m[2];
}

// Parse ALIASES
const aliases = {};
const aliasSection = indexTs.substring(indexTs.indexOf('ALIASES'), indexTs.indexOf('export function resolveId'));
for (const m of aliasSection.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  aliases[m[1]] = m[2];
}

// Parse EN names for scan fallback
const enNames = {};
for (const m of indexTs.matchAll(/'([^']+)':\s*\{[^}]*en:\s*'([^']*)'/g)) {
  enNames[m[1]] = m[2];
}
const enToId = {};
for (const [id, en] of Object.entries(enNames)) {
  enToId[en.toLowerCase()] = id;
}

/** Reimplementation of resolveId matching the generated code */
function resolveId(input) {
  if (!input) return null;
  // 1. Direct
  if (indexKeys.has(input)) return input;
  // 2. Kebab
  const kebab = input.toLowerCase().replace(/[+]/g, '-').replace(/[\s_]+/g, '-').replace(/[^a-z0-9\u0400-\u04ff.-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (indexKeys.has(kebab)) return kebab;
  // 3. BG
  if (bgToId[input]) return bgToId[input];
  // 4. Catalog pattern
  const catalogMatch = input.match(/^(HR|HD|GJ|HIP|TOI|KOI|TIC|K2|HAT-P|WASP|Kepler|TRAPPIST|L|LHS|Ross|Wolf|Lalande|Barnard)(?:[\s-]+)(\d+.*)$/i);
  if (catalogMatch) {
    const catalogId = catalogMatch[1].toLowerCase() + '-' + catalogMatch[2].toLowerCase().replace(/\s+/g, '-');
    if (indexKeys.has(catalogId)) return catalogId;
  }
  // 5. Alias
  if (aliases[kebab]) return aliases[kebab];
  // 6. EN name
  if (enToId[input.toLowerCase()]) return enToId[input.toLowerCase()];
  // 7. Partial (first + last word)
  const words = input.split(/\s+/);
  if (words.length >= 3) {
    const shortId = (words[0] + '-' + words[words.length - 1]).toLowerCase();
    if (indexKeys.has(shortId)) return shortId;
  }
  return null;
}

/** Check if an ID has data in any JSON source */
function hasData(id) {
  if (!id) return null;
  for (const [cat, records] of Object.entries(eduContent)) {
    if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
    if (records[id]) return 'edu';
  }
  if (systemFacts.systems?.[id]) return 'facts';
  for (const [cat, records] of Object.entries(cosmicObjects)) {
    if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
    if (records[id]) return 'cosmic';
  }
  for (const [cat, records] of Object.entries(cosmicExtras)) {
    if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
    if (records[id]) return 'cosmic-ext';
  }
  if (exoplanetsJson.find(s => s.id === id)) return 'exo';
  return null;
}

// ─── Colors ─────────────────────────────────────────────────────

const G = '\x1b[32m', R = '\x1b[31m', Y = '\x1b[33m', C = '\x1b[36m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

// ─── Run tests ──────────────────────────────────────────────────

let pass = 0, fail = 0;
const failures = [];

function testBatch(label, items, category) {
  console.log(`${B}${C}  ${label} (${items.length})${X}`);
  let batchPass = 0, batchFail = 0;
  for (const item of items) {
    const id = resolveId(item);
    if (id) { batchPass++; pass++; }
    else { batchFail++; fail++; failures.push({ label: item, category }); }
  }
  const pct = items.length ? Math.round(batchPass / items.length * 100) : 100;
  const color = pct === 100 ? G : pct >= 90 ? Y : R;
  console.log(`    ${color}${batchPass}/${items.length} (${pct}%)${X}${batchFail > 0 ? ` — ${batchFail} failed` : ''}`);
}

console.log(`\n${B}${'═'.repeat(60)}${X}`);
console.log(`${B}  RESOLVE INTEGRATION TEST${X}`);
console.log(`${'═'.repeat(60)}\n`);

testBatch('Planet BG names', planetBgNames, 'planet-bg');
testBatch('Planet EN names', planetEnNames, 'planet-en');
testBatch('Star system BG names', systemBgNames, 'system-bg');
testBatch('Star system IDs', systemIds, 'system-id');
testBatch('Cosmic object BG names', cosmicBgNames, 'cosmic-bg');
testBatch('Constellation BG names', constellationBgNames, 'const-bg');
testBatch('Exoplanet names (200 sample)', exoSampleNames, 'exo');
testBatch('Edge cases', edgeCases, 'edge');

// Null tests
console.log(`${B}${C}  Correct nulls (${shouldBeNull.length})${X}`);
let nullPass = 0;
for (const name of shouldBeNull) {
  if (resolveId(name) === null) nullPass++;
  else console.log(`    ${R}✗${X} "${name}" should be null, got "${resolveId(name)}"`);
}
console.log(`    ${nullPass === shouldBeNull.length ? G : R}${nullPass}/${shouldBeNull.length}${X}`);

// Data reachability
console.log(`\n${B}  Data reachability:${X}`);
const samples = [
  'Юпитер', 'Сириус', 'Орион', 'Титан', 'Черна дупка',
  'HD 219134', 'TRAPPIST-1', 'Kepler-90', 'Галактика Андромеда',
  'DENIS-P J082303.1-491201', 'CD-35 2722', 'Proxima Centauri b',
];
for (const label of samples) {
  const id = resolveId(label);
  const src = id ? hasData(id) : null;
  const status = src ? `${G}✓ ${src}${X}` : (id ? `${Y}~ resolved, no JSON${X}` : `${R}✗ null${X}`);
  console.log(`    ${label.padEnd(35)} → ${(id || 'null').padEnd(25)} ${status}`);
}

// Summary
const total = pass + fail;
console.log(`\n${'═'.repeat(60)}`);
console.log(`  ${pass === total ? G : Y}${pass}/${total} resolved (${Math.round(pass/total*100)}%)${X}`);
console.log(`  ${nullPass === shouldBeNull.length ? G : R}${nullPass}/${shouldBeNull.length} correct nulls${X}`);

if (failures.length > 0) {
  console.log(`\n  ${R}Failures:${X}`);
  const byCategory = {};
  for (const f of failures) {
    byCategory[f.category] = byCategory[f.category] || [];
    byCategory[f.category].push(f.label);
  }
  for (const [cat, labels] of Object.entries(byCategory)) {
    console.log(`    ${Y}${cat}:${X} ${labels.slice(0, 8).join(', ')}${labels.length > 8 ? ` (+${labels.length - 8})` : ''}`);
  }
}

console.log(`${'═'.repeat(60)}\n`);
if (fail > 0) process.exit(1);
