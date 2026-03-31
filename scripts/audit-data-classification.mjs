#!/usr/bin/env node
/**
 * Full data classification audit.
 *
 * Scans every data source (JSON + TS), classifies:
 *   - Key format (kebab-case, camelCase, PascalCase, etc.)
 *   - Key language (ASCII / Cyrillic / mixed)
 *   - Field completeness (null rates per field)
 *   - Cross-file ID matching (which keys overlap between files)
 *   - Quiz generator coverage (what can/cannot generate questions)
 *
 * Usage: node scripts/audit-data-classification.mjs
 */

import { readFileSync } from 'fs';

// ─── Helpers ────────────────────────────────────────────────────

const CYAN = '\x1b[36m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

function hasCyrillic(s) { return /[\u0400-\u04FF]/.test(s); }
function isAsciiOnly(s) { return /^[a-zA-Z0-9\-_./+ ()':]+$/.test(s); }

function detectKeyFormat(key) {
  if (hasCyrillic(key)) return 'cyrillic';
  if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) return 'kebab-case';
  if (/^[a-z][a-zA-Z0-9]*$/.test(key)) return 'camelCase';
  if (/^[A-Z][a-zA-Z0-9]*$/.test(key)) return 'PascalCase';
  if (/^[A-Z][A-Z0-9_]*$/.test(key)) return 'UPPER_CASE';
  if (/^[a-z0-9_]+$/.test(key)) return 'snake_case';
  if (/^[A-Z]{2,3}$/.test(key)) return 'abbreviation';
  return 'mixed';
}

function detectLanguage(obj) {
  const text = JSON.stringify(obj);
  const cyrCount = (text.match(/[\u0400-\u04FF]/g) || []).length;
  const latCount = (text.match(/[a-zA-Z]/g) || []).length;
  if (cyrCount === 0) return 'EN';
  if (latCount === 0) return 'BG';
  const ratio = cyrCount / (cyrCount + latCount);
  if (ratio > 0.6) return 'BG';
  if (ratio > 0.2) return 'BG+EN';
  return 'EN+bg';
}

function fieldCompleteness(records) {
  if (!records || typeof records !== 'object') return {};
  const entries = Object.values(records);
  if (entries.length === 0) return {};

  // Collect all possible fields
  const allFields = new Set();
  for (const entry of entries) {
    if (entry && typeof entry === 'object') {
      for (const key of Object.keys(entry)) allFields.add(key);
    }
  }

  const result = {};
  for (const field of allFields) {
    let present = 0;
    let empty = 0;
    let total = entries.length;
    for (const entry of entries) {
      if (entry && entry[field] != null && entry[field] !== '') {
        present++;
      } else {
        empty++;
      }
    }
    result[field] = { present, empty, total, pct: Math.round((present / total) * 100) };
  }
  return result;
}

function keyFormatDistribution(keys) {
  const dist = {};
  for (const key of keys) {
    const fmt = detectKeyFormat(key);
    dist[fmt] = (dist[fmt] || 0) + 1;
  }
  return dist;
}

function printSection(title) {
  console.log(`\n${BOLD}${CYAN}${'═'.repeat(70)}${RESET}`);
  console.log(`${BOLD}${CYAN}  ${title}${RESET}`);
  console.log(`${CYAN}${'═'.repeat(70)}${RESET}`);
}

function printSubsection(title) {
  console.log(`\n  ${BOLD}${YELLOW}── ${title} ──${RESET}`);
}

function printKV(label, value, indent = 4) {
  console.log(`${' '.repeat(indent)}${DIM}${label}:${RESET} ${value}`);
}

function printFieldTable(completeness, maxFields = 20) {
  const sorted = Object.entries(completeness)
    .sort(([, a], [, b]) => a.pct - b.pct)
    .slice(0, maxFields);
  for (const [field, { present, total, pct }] of sorted) {
    const bar = pct === 100 ? GREEN : pct >= 50 ? YELLOW : RED;
    console.log(`      ${bar}${String(pct).padStart(3)}%${RESET} ${field} ${DIM}(${present}/${total})${RESET}`);
  }
}

// ─── Load data ──────────────────────────────────────────────────

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

const DATA = {
  eduContent: json('public/data/educational-content.json'),
  eduExtra: json('public/data/educational-extra.json'),
  systemFacts: json('public/data/system-facts.json'),
  cosmicObjects: json('public/data/cosmic-objects.json'),
  cosmicExtras: json('public/data/cosmic-extras.json'),
  gaiaEnrichment: json('public/data/gaia-enrichment.json'),
  stellariumMythology: json('public/data/stellarium-mythology.json'),
  quizMisconceptions: json('public/data/quiz-misconceptions.json'),
  exoplanets: json('public/data/exoplanets.json'),
};

// Extract TS data via regex
const planetsTs = readFileSync('src/data/planets.ts', 'utf8');
const starSystemsTs = readFileSync('src/data/starSystems.ts', 'utf8');
const cosmicNamesBg = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');

// ─── Extract TS IDs ─────────────────────────────────────────────

const planetIds = {};
for (const m of planetsTs.matchAll(/name:\s*'(\w+)'[\s\S]*?nameBg:\s*'([^']+)'/g)) {
  planetIds[m[1]] = m[2]; // EN → BG
}

const starSystemIds = {};
const starSystemIdSet = new Set();
for (const m of starSystemsTs.matchAll(/\['([^']+)'\][\s\S]*?id:\s*'([^']+)'[\s\S]*?nameBg:\s*'([^']+)'/g)) {
  starSystemIds[m[2]] = { key: m[1], nameBg: m[3] };
  starSystemIdSet.add(m[2]);
}
// Fallback: also capture id fields directly
for (const m of starSystemsTs.matchAll(/id:\s*'([^']+)'/g)) {
  starSystemIdSet.add(m[1]);
}

const cosmicKeyToBg = {};
const bgToCosmicKey = {};
for (const m of cosmicNamesBg.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  cosmicKeyToBg[m[1]] = m[2];
  bgToCosmicKey[m[2]] = m[1];
}

// ─── 1. FILE INVENTORY ─────────────────────────────────────────

printSection('1. FILE INVENTORY');

const files = [
  { name: 'educational-content.json', data: DATA.eduContent, type: 'JSON' },
  { name: 'educational-extra.json', data: DATA.eduExtra, type: 'JSON' },
  { name: 'system-facts.json', data: DATA.systemFacts, type: 'JSON' },
  { name: 'cosmic-objects.json', data: DATA.cosmicObjects, type: 'JSON' },
  { name: 'cosmic-extras.json', data: DATA.cosmicExtras, type: 'JSON' },
  { name: 'gaia-enrichment.json', data: DATA.gaiaEnrichment, type: 'JSON' },
  { name: 'stellarium-mythology.json', data: DATA.stellariumMythology, type: 'JSON' },
  { name: 'quiz-misconceptions.json', data: DATA.quizMisconceptions, type: 'JSON' },
  { name: 'exoplanets.json', data: DATA.exoplanets, type: 'JSON' },
  { name: 'planets.ts', data: null, type: 'TS', ids: Object.keys(planetIds) },
  { name: 'starSystems.ts', data: null, type: 'TS', ids: [...starSystemIdSet] },
  { name: 'cosmicNamesBg.ts', data: null, type: 'TS-map', ids: Object.keys(cosmicKeyToBg) },
];

for (const f of files) {
  if (f.type === 'JSON') {
    const cats = Object.keys(f.data).filter(k => k !== '_meta');
    let totalEntries = 0;
    for (const cat of cats) {
      const val = f.data[cat];
      if (Array.isArray(val)) totalEntries += val.length;
      else if (typeof val === 'object' && val) totalEntries += Object.keys(val).length;
    }
    printKV(f.name, `${cats.length} categories, ${totalEntries} entries`, 2);
  } else if (f.type === 'TS') {
    printKV(f.name, `${f.ids.length} IDs extracted`, 2);
  } else {
    printKV(f.name, `${f.ids.length} mappings`, 2);
  }
}

// ─── 2. PER-FILE CLASSIFICATION ────────────────────────────────

printSection('2. PER-FILE DEEP CLASSIFICATION');

function analyzeCategory(name, catName, records) {
  if (!records || typeof records !== 'object') return;
  const keys = Object.keys(records);
  if (keys.length === 0) return;

  const fmtDist = keyFormatDistribution(keys);
  const keyLangs = { ASCII: 0, Cyrillic: 0 };
  for (const k of keys) {
    if (hasCyrillic(k)) keyLangs.Cyrillic++;
    else keyLangs.ASCII++;
  }

  const contentLang = detectLanguage(records);
  const completeness = fieldCompleteness(records);

  printSubsection(`${name} → ${catName} (${keys.length} entries)`);
  printKV('Key format', Object.entries(fmtDist).map(([f, c]) => `${f}: ${c}`).join(', '));
  printKV('Key language', `ASCII: ${keyLangs.ASCII}, Cyrillic: ${keyLangs.Cyrillic}`);
  printKV('Content language', contentLang);
  printKV('Sample keys', keys.slice(0, 5).join(', '));

  if (Object.keys(completeness).length > 0) {
    console.log(`      ${DIM}Field completeness (lowest first):${RESET}`);
    printFieldTable(completeness);
  }
}

// JSON files with categories
for (const f of files) {
  if (f.type !== 'JSON') continue;
  const cats = Object.keys(f.data).filter(k => k !== '_meta');
  for (const cat of cats) {
    const val = f.data[cat];
    if (Array.isArray(val)) {
      // Arrays (like misconceptions)
      printSubsection(`${f.name} → ${cat} (${val.length} items, array)`);
      if (val.length > 0) {
        printKV('Fields', Object.keys(val[0]).join(', '));
        printKV('Content language', detectLanguage(val));
        // Check field completeness for arrays
        const asRecord = {};
        val.forEach((v, i) => { asRecord[i] = v; });
        const completeness = fieldCompleteness(asRecord);
        if (Object.keys(completeness).length > 0) {
          console.log(`      ${DIM}Field completeness:${RESET}`);
          printFieldTable(completeness);
        }
      }
    } else if (typeof val === 'object' && val) {
      analyzeCategory(f.name, cat, val);
    }
  }
}

// TS files
printSubsection('planets.ts (hardcoded)');
printKV('IDs', Object.keys(planetIds).join(', '));
printKV('Key format', 'PascalCase (English)');
printKV('BG names', Object.values(planetIds).join(', '));

printSubsection('starSystems.ts (hardcoded)');
const ssFmts = keyFormatDistribution([...starSystemIdSet]);
printKV('Key format', Object.entries(ssFmts).map(([f, c]) => `${f}: ${c}`).join(', '));
printKV('Sample IDs', [...starSystemIdSet].slice(0, 8).join(', '));

// ─── 3. CROSS-FILE ID MATCHING ─────────────────────────────────

printSection('3. CROSS-FILE ID MATCHING');

// Collect all key sets
const keySets = {};

// From JSON categories
function collectKeys(fileName, data) {
  for (const [cat, val] of Object.entries(data)) {
    if (cat === '_meta') continue;
    if (typeof val === 'object' && val && !Array.isArray(val)) {
      keySets[`${fileName}/${cat}`] = new Set(Object.keys(val));
    }
  }
}
collectKeys('edu', DATA.eduContent);
collectKeys('edu-extra', DATA.eduExtra);
collectKeys('system-facts', DATA.systemFacts);
collectKeys('cosmic-obj', DATA.cosmicObjects);
collectKeys('cosmic-ext', DATA.cosmicExtras);
collectKeys('gaia', DATA.gaiaEnrichment);

// TS sets
keySets['planets.ts'] = new Set(Object.keys(planetIds).map(k => k.toLowerCase()));
keySets['starSystems.ts'] = starSystemIdSet;
keySets['cosmicNamesBg.ts'] = new Set(Object.keys(cosmicKeyToBg));

// Exoplanets - check format
if (DATA.exoplanets.systems) {
  keySets['exoplanets.json'] = new Set(Object.keys(DATA.exoplanets.systems));
} else if (Array.isArray(DATA.exoplanets)) {
  // might be array with hostname field
  const hosts = new Set();
  for (const e of DATA.exoplanets) {
    if (e.hostname) hosts.add(e.hostname);
    if (e.pl_name) hosts.add(e.pl_name);
  }
  keySets['exoplanets.json'] = hosts;
}

// Find overlaps
printSubsection('Key overlap between files');

const setNames = Object.keys(keySets);
const overlaps = [];
for (let i = 0; i < setNames.length; i++) {
  for (let j = i + 1; j < setNames.length; j++) {
    const a = keySets[setNames[i]];
    const b = keySets[setNames[j]];
    const shared = [...a].filter(k => b.has(k));
    if (shared.length > 0) {
      overlaps.push({ a: setNames[i], b: setNames[j], count: shared.length, samples: shared.slice(0, 5) });
    }
  }
}

overlaps.sort((a, b) => b.count - a.count);
for (const o of overlaps) {
  console.log(`    ${GREEN}${o.count}${RESET} shared keys: ${BOLD}${o.a}${RESET} ↔ ${BOLD}${o.b}${RESET}`);
  console.log(`      ${DIM}samples: ${o.samples.join(', ')}${RESET}`);
}

if (overlaps.length === 0) {
  console.log(`    ${RED}NO key overlaps found between any files!${RESET}`);
}

// ─── 4. ORPHAN KEYS ────────────────────────────────────────────

printSection('4. ORPHAN KEYS (exist in one file only)');

// Build union of all keys from data JSONs
const allDataKeys = new Set();
for (const [name, keys] of Object.entries(keySets)) {
  if (name.includes('.ts')) continue; // skip TS
  for (const k of keys) allDataKeys.add(k);
}

// Keys in TS that don't exist in any JSON
printSubsection('starSystems.ts IDs missing from JSON data');
let ssMissing = 0;
for (const id of starSystemIdSet) {
  let found = false;
  for (const [name, keys] of Object.entries(keySets)) {
    if (name.includes('.ts')) continue;
    if (keys.has(id)) { found = true; break; }
  }
  if (!found) {
    console.log(`    ${RED}✗${RESET} "${id}" — not in any JSON`);
    ssMissing++;
  }
}
if (ssMissing === 0) console.log(`    ${GREEN}All star system IDs found in JSON${RESET}`);

printSubsection('system-facts.json keys missing from starSystems.ts');
const factsKeys = keySets['system-facts/systems'] || new Set();
let factsMissing = 0;
for (const id of factsKeys) {
  if (!starSystemIdSet.has(id)) {
    console.log(`    ${YELLOW}?${RESET} "${id}" — in system-facts but NOT in starSystems.ts`);
    factsMissing++;
  }
}
if (factsMissing === 0) console.log(`    ${GREEN}All system-facts keys match starSystems.ts${RESET}`);

printSubsection('gaia-enrichment keys missing from starSystems.ts');
const gaiaKeys = keySets['gaia/systems'] || new Set();
let gaiaMissing = 0;
for (const id of gaiaKeys) {
  if (!starSystemIdSet.has(id)) {
    console.log(`    ${YELLOW}?${RESET} "${id}" — in gaia but NOT in starSystems.ts`);
    gaiaMissing++;
  }
}
if (gaiaMissing === 0) console.log(`    ${GREEN}All gaia keys match starSystems.ts${RESET}`);

// ─── 5. QUIZ GENERATOR COVERAGE ────────────────────────────────

printSection('5. QUIZ GENERATOR COVERAGE ANALYSIS');

// What the quiz generator CAN access (from reading quizGenerator.ts)
const quizSources = {
  planets: new Set(Object.keys(planetIds)),
  starSystems: starSystemIdSet,
  systemFacts: factsKeys,
  misconceptions: new Set(DATA.quizMisconceptions.misconceptions.map(m => m.type)),
};

// What data exists that quiz CANNOT access
const unusedByQuiz = {
  cosmicObjects: new Set(),
  cosmicExtras: new Set(),
  eduContent: new Set(),
  eduExtra: new Set(),
  gaiaEnrichment: gaiaKeys,
  exoplanetsJson: keySets['exoplanets.json'] || new Set(),
};

for (const [cat, records] of Object.entries(DATA.cosmicObjects)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  for (const k of Object.keys(records)) unusedByQuiz.cosmicObjects.add(k);
}
for (const [cat, records] of Object.entries(DATA.cosmicExtras)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  for (const k of Object.keys(records)) unusedByQuiz.cosmicExtras.add(k);
}
for (const [cat, records] of Object.entries(DATA.eduContent)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  for (const k of Object.keys(records)) unusedByQuiz.eduContent.add(k);
}

printSubsection('Quiz CAN access');
printKV('planets.ts', `${quizSources.planets.size} planets (${[...quizSources.planets].join(', ')})`);
printKV('starSystems.ts', `${quizSources.starSystems.size} systems`);
printKV('system-facts.json', `${quizSources.systemFacts.size} systems (async cache)`);
printKV('misconceptions', `${DATA.quizMisconceptions.misconceptions.length} items (${[...quizSources.misconceptions].join(', ')})`);

printSubsection('Quiz CANNOT access (unused data)');
printKV('cosmic-objects.json', `${unusedByQuiz.cosmicObjects.size} entries`);
printKV('cosmic-extras.json', `${unusedByQuiz.cosmicExtras.size} entries`);
printKV('educational-content.json', `${unusedByQuiz.eduContent.size} entries`);
printKV('gaia-enrichment.json', `${unusedByQuiz.gaiaEnrichment.size} entries`);
printKV('exoplanets.json', `${unusedByQuiz.exoplanetsJson.size} systems/planets`);

const totalAccessible = quizSources.planets.size + quizSources.starSystems.size;
const totalData = totalAccessible +
  unusedByQuiz.cosmicObjects.size + unusedByQuiz.cosmicExtras.size +
  unusedByQuiz.eduContent.size + unusedByQuiz.exoplanetsJson.size;
const coveragePct = Math.round((totalAccessible / totalData) * 100);
console.log(`\n    ${BOLD}Quiz coverage: ${coveragePct}% of available data${RESET}`);

// ─── 6. MISCONCEPTION WIRING CHECK ─────────────────────────────

printSection('6. MISCONCEPTION WIRING CHECK');

const miscByType = {};
for (const m of DATA.quizMisconceptions.misconceptions) {
  miscByType[m.type] = (miscByType[m.type] || 0) + 1;
}
for (const [type, count] of Object.entries(miscByType)) {
  console.log(`    ${type}: ${count} misconceptions ${RED}(DEAD CODE — genMisconception never called)${RESET}`);
}

// ─── 7. ID FORMAT CONFLICT MATRIX ──────────────────────────────

printSection('7. ID FORMAT CONFLICT MATRIX');

console.log(`\n    ${'Source'.padEnd(30)} ${'Format'.padEnd(20)} ${'Example'}`);
console.log(`    ${'─'.repeat(70)}`);

const formatExamples = [
  ['planets.ts', 'PascalCase', 'Mercury, Jupiter'],
  ['starSystems.ts', 'kebab-case', 'proxima-centauri, trappist-1'],
  ['cosmic-objects.json', 'kebab-case', 'callisto, asteroid-belt'],
  ['cosmic-extras.json', 'kebab-case', 'black-hole, brown-dwarf'],
  ['system-facts.json', 'kebab-case', '(same as starSystems)'],
  ['gaia-enrichment.json', 'kebab-case', '(same as starSystems)'],
  ['edu solarSystem', '?', '(check below)'],
  ['edu stars', '?', '(check below)'],
  ['edu constellations', '?', '(check below)'],
  ['resolveKey() fallback', 'cyrillic-kebab', 'проксима-центавър-b'],
  ['ViewedObject.id', 'MIXED!', 'Mercury | proxima-centauri | кирилица'],
];

for (const [src, fmt, ex] of formatExamples) {
  console.log(`    ${src.padEnd(30)} ${fmt.padEnd(20)} ${DIM}${ex}${RESET}`);
}

// Actually detect edu formats
printSubsection('Detected formats in educational-content.json');
for (const cat of Object.keys(DATA.eduContent).filter(k => k !== '_meta')) {
  const keys = Object.keys(DATA.eduContent[cat]);
  if (keys.length === 0) continue;
  const fmts = keyFormatDistribution(keys);
  console.log(`    ${cat}: ${Object.entries(fmts).map(([f, c]) => `${f}(${c})`).join(', ')} — samples: ${keys.slice(0, 4).join(', ')}`);
}

printSubsection('Detected formats in educational-extra.json');
for (const cat of Object.keys(DATA.eduExtra).filter(k => k !== '_meta')) {
  const keys = Object.keys(DATA.eduExtra[cat]);
  if (keys.length === 0) continue;
  const fmts = keyFormatDistribution(keys);
  console.log(`    ${cat}: ${Object.entries(fmts).map(([f, c]) => `${f}(${c})`).join(', ')} — samples: ${keys.slice(0, 4).join(', ')}`);
}

// ─── 8. EXOPLANETS.JSON STRUCTURE ──────────────────────────────

printSection('8. EXOPLANETS.JSON STRUCTURE');

const exo = DATA.exoplanets;
if (exo.systems) {
  const sysKeys = Object.keys(exo.systems);
  printKV('Type', 'Object with .systems');
  printKV('Systems count', sysKeys.length);
  printKV('Key format', Object.entries(keyFormatDistribution(sysKeys.slice(0, 100))).map(([f, c]) => `${f}(${c})`).join(', '));
  printKV('Sample keys', sysKeys.slice(0, 5).join(', '));
  // Check first system structure
  const first = exo.systems[sysKeys[0]];
  if (first) {
    printKV('System fields', Object.keys(first).join(', '));
    if (first.planets && first.planets[0]) {
      printKV('Planet fields', Object.keys(first.planets[0]).join(', '));
    }
  }
} else if (Array.isArray(exo)) {
  printKV('Type', 'Array');
  printKV('Length', exo.length);
  if (exo[0]) printKV('Fields', Object.keys(exo[0]).join(', '));
} else {
  printKV('Type', 'Unknown');
  printKV('Top keys', Object.keys(exo).join(', '));
}

// ─── 9. BG↔EN MAPPING COVERAGE ─────────────────────────────────

printSection('9. BG↔EN MAPPING COVERAGE');

printKV('cosmicNamesBg.ts mappings', Object.keys(cosmicKeyToBg).length);
printKV('planets.ts EN→BG', Object.keys(planetIds).length);

// How many objects DON'T have a BG name?
let noBgName = 0;
const noBgSamples = [];
for (const [name, keys] of Object.entries(keySets)) {
  if (name.includes('.ts')) continue;
  for (const k of keys) {
    const hasBg = cosmicKeyToBg[k] || Object.keys(planetIds).find(p => p.toLowerCase() === k);
    if (!hasBg && !hasCyrillic(k)) {
      noBgName++;
      if (noBgSamples.length < 10) noBgSamples.push(`${k} (${name})`);
    }
  }
}
printKV('Data keys WITHOUT BG name', noBgName);
if (noBgSamples.length > 0) {
  console.log(`      ${DIM}Samples: ${noBgSamples.join(', ')}${RESET}`);
}

// ─── 10. SUMMARY ────────────────────────────────────────────────

printSection('SUMMARY');

console.log(`
    ${BOLD}Data files:${RESET} 9 JSON + 3 TS sources
    ${BOLD}Quiz coverage:${RESET} ${coveragePct}% of data accessible to quiz generator
    ${BOLD}Misconceptions:${RESET} ${DATA.quizMisconceptions.misconceptions.length} items — ${RED}ALL DEAD CODE${RESET}
    ${BOLD}ID format conflicts:${RESET} PascalCase (planets) vs kebab-case (everything else)
    ${BOLD}Language:${RESET} Content mostly BG, keys mostly EN, ViewedObject.id = MIXED
    ${BOLD}BG mapping gaps:${RESET} ${noBgName} data keys without Bulgarian name
    ${BOLD}CORS blocked:${RESET} SBDB, Exoplanet Archive (NASA TAP)
    ${BOLD}Translation:${RESET} MyMemory DISABLED — EN Wikipedia shown as-is
`);

console.log(`${BOLD}${CYAN}${'═'.repeat(70)}${RESET}`);
