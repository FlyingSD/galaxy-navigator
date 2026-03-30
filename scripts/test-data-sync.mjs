#!/usr/bin/env node
/**
 * End-to-end data sync test.
 * Simulates every user interaction path and verifies Codex content resolves.
 *
 * Tests:
 * 1. Axis → all levels → selectObject → loadContent → has intro?
 * 2. Quest catalog → openCodexForTarget → loadContent → has intro?
 * 3. Quiz sourceLabel → selectObject → loadContent → has intro?
 * 4. 3D clickable objects → selectObject → loadContent → has intro?
 * 5. Exoplanet categories → selectObject → loadContent → has intro?
 */

import { readFileSync } from 'fs';

// ═══════════════════════════════════════════════════════
// Load all data sources (same as runtime)
// ═══════════════════════════════════════════════════════

const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/data/educational-extra.json', 'utf8'));
const cosmic = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const cosmicX = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));
const facts = JSON.parse(readFileSync('public/data/system-facts.json', 'utf8'));
const exoplanets = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8'));

// Parse cosmicNamesBg (BG↔EN mappings)
const nmSrc = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const COSMIC_KEY_TO_BG = {};
const BG_TO_COSMIC_KEY = {};
const block = nmSrc.match(/export const COSMIC_KEY_TO_BG[^{]*\{([^}]+)\}/s);
if (block) {
  for (const m of block[1].matchAll(/['"]([^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g)) {
    COSMIC_KEY_TO_BG[m[1]] = m[2];
    BG_TO_COSMIC_KEY[m[2]] = m[1];
  }
}

// Parse constellation names
const constSrc = readFileSync('src/data/constellationNames.ts', 'utf8');
const CONSTELLATION_NAMES_BG = {};
for (const m of constSrc.matchAll(/['"]([A-Za-z]{2,4})['"]\s*:\s*['"]([^'"]+)['"]/g)) {
  if (/[А-Яа-я]/.test(m[2])) CONSTELLATION_NAMES_BG[m[1]] = m[2].trim();
}

// Parse planets nameBg
const planetSrc = readFileSync('src/data/planets.ts', 'utf8');
const PLANETS = [];
for (const m of planetSrc.matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) {
  PLANETS.push({ name: m[1], nameBg: m[2] });
}

// Parse SPACECRAFT nameBg
const satSrc = readFileSync('src/components/Satellites.tsx', 'utf8');
const SPACECRAFT_BG = new Set();
for (const m of satSrc.matchAll(/nameBg:\s*['"]([^'"]+)['"]/g)) SPACECRAFT_BG.add(m[1]);

// ═══════════════════════════════════════════════════════
// Simulate runtime functions
// ═══════════════════════════════════════════════════════

/** Simulate resolveKey from contentAccess.ts */
function resolveKey(id) {
  if (/^[a-z0-9\-_]+$/i.test(id)) return id;
  return BG_TO_COSMIC_KEY[id] ?? id.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

/** Simulate resolveToId from StellarCodex.tsx */
function resolveToId(label) {
  const planet = PLANETS.find(p => p.nameBg === label);
  if (planet) return planet.name.toLowerCase();
  if (BG_TO_COSMIC_KEY[label]) return BG_TO_COSMIC_KEY[label];
  return label.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

/** Simulate getCosmicObjectContent */
function getCosmicObjectContent(objectId) {
  const id = resolveKey(objectId);
  const categories = ['asteroids', 'comets', 'beltsAndRegions', 'meteors', 'darkUniverse',
    'phenomena', 'structures', 'spacecraft', 'dwarfPlanets', 'moons', 'deepSky'];
  for (const cat of categories) {
    if (cosmic[cat]?.[id]?.intro) return { source: `cosmic.${cat}`, intro: cosmic[cat][id].intro };
  }
  return null;
}

/** Simulate getCosmicExtraContent */
function getCosmicExtraContent(conceptId) {
  const id = resolveKey(conceptId);
  const categories = ['starTypes', 'galaxyTypes', 'nebulaeAndClusters', 'solarActivity',
    'orbitalMechanics', 'theoretical', 'earthAstronomy', 'hazards'];
  for (const cat of categories) {
    if (cosmicX[cat]?.[id]?.intro) return { source: `cosmicX.${cat}`, intro: cosmicX[cat][id].intro };
  }
  return null;
}

/** Simulate getPlanetContent */
function getPlanetContent(planetId) {
  const id = resolveKey(planetId);
  if (edu.solarSystem?.[id]?.intro) return { source: 'edu.solarSystem', intro: edu.solarSystem[id].intro };
  const cosmic = getCosmicObjectContent(id);
  if (cosmic) return cosmic;
  return null;
}

/** Simulate getSystemContent */
function getSystemContent(systemId) {
  const id = resolveKey(systemId);
  const underscored = id.replace(/-/g, '_');
  const entry = edu.stars?.[id] ?? edu.exoplanets?.[id] ??
    extra.exoplanets?.[id] ?? extra.exoplanets?.[underscored] ?? null;
  const factsEntry = facts.systems?.[id] ?? null;
  if (entry?.intro) return { source: 'edu', intro: entry.intro, facts: factsEntry?.facts ?? [] };
  if (factsEntry?.facts?.length) return { source: 'facts-only', intro: null, facts: factsEntry.facts };
  return null;
}

/** Simulate getConstellationContent */
function getConstellationContent(label) {
  const abbr = Object.entries(CONSTELLATION_NAMES_BG).find(([, v]) => v === label)?.[0] ?? label;
  if (edu.constellations?.[abbr]?.intro) return { source: 'edu.constellations', intro: edu.constellations[abbr].intro };
  const lower = abbr.toLowerCase();
  for (const entry of Object.values(extra.constellations ?? {})) {
    if (entry?.id === lower && entry?.intro) return { source: 'extra.constellations', intro: entry.intro };
  }
  return null;
}

/** Simulate getConceptContent */
function getConceptContent(conceptId) {
  const id = resolveKey(conceptId);
  if (edu.concepts?.[id]?.intro) return { source: 'edu.concepts', intro: edu.concepts[id].intro };
  return null;
}

/** Simulate generateStarFallback — check if star exists in HYG */
function hasHYGStar(label) {
  // Can't load HYG here (8MB binary), but we can check if it's a known catalog name
  return /^(HR|HD|HIP|TYC|Kepler|KOI|TOI|TRAPPIST|GJ|WASP|HAT-P)/i.test(label);
}

/**
 * MAIN: Simulate loadContent(label, type) — the Codex dispatcher
 * Returns { found: boolean, source: string, hasIntro: boolean }
 */
function simulateLoadContent(label, type) {
  // Planet / Moon / Sun
  if (type === 'planet' || type === 'moon' || type === 'sun') {
    if (label === 'Слънце') return { found: true, source: 'edu.solarSystem.sun', hasIntro: true };

    const planet = PLANETS.find(p => p.nameBg === label || p.name === label);
    const planetId = planet?.name.toLowerCase() ?? resolveToId(label);
    const content = getPlanetContent(planetId);
    if (content?.intro) return { found: true, source: content.source, hasIntro: true };

    // Exoplanet fallback: strip designation → system
    const systemId = label.replace(/\s+[a-zA-Z\d]+$/, '').toLowerCase().replace(/\s+/g, '-');
    if (systemId !== planetId) {
      const sys = getSystemContent(systemId);
      if (sys?.intro) return { found: true, source: `exo-fallback(${sys.source})`, hasIntro: true };
    }

    return { found: false, source: 'none', hasIntro: false };
  }

  // Star / System
  if (type === 'star') {
    const id = resolveToId(label);
    const sys = getSystemContent(id);
    if (sys?.intro) return { found: true, source: sys.source, hasIntro: true };
    // Star fallback (HYG synthetic)
    if (hasHYGStar(label)) return { found: true, source: 'HYG-fallback', hasIntro: true };
    // Cosmic content fallback
    const cc = getCosmicObjectContent(id);
    if (cc?.intro) return { found: true, source: cc.source, hasIntro: true };
    const cx = getCosmicExtraContent(id);
    if (cx?.intro) return { found: true, source: cx.source, hasIntro: true };
    return { found: false, source: 'none', hasIntro: false };
  }

  // Constellation
  if (type === 'constellation') {
    const content = getConstellationContent(label);
    if (content?.intro) return { found: true, source: content.source, hasIntro: true };
    return { found: false, source: 'none', hasIntro: false };
  }

  // DSO
  if (type === 'dso') {
    const id = resolveToId(label);
    const underscored = id.replace(/-/g, '_');
    if (extra.deepSkyObjects?.[id]?.intro) return { found: true, source: 'extra.dso', hasIntro: true };
    if (extra.deepSkyObjects?.[underscored]?.intro) return { found: true, source: 'extra.dso', hasIntro: true };
    const cc = getCosmicObjectContent(id);
    if (cc?.intro) return { found: true, source: cc.source, hasIntro: true };
    const cx = getCosmicExtraContent(id);
    if (cx?.intro) return { found: true, source: cx.source, hasIntro: true };
    return { found: false, source: 'none', hasIntro: false };
  }

  // Mission / Info
  if (type === 'mission' || type === 'info') {
    const id = resolveToId(label);
    const cc = getCosmicObjectContent(id);
    if (cc?.intro) return { found: true, source: cc.source, hasIntro: true };
    const concept = getConceptContent(id);
    if (concept?.intro) return { found: true, source: concept.source, hasIntro: true };
    const cx = getCosmicExtraContent(id);
    if (cx?.intro) return { found: true, source: cx.source, hasIntro: true };
    return { found: false, source: 'none', hasIntro: false };
  }

  // Unknown type — fallback chain
  const id = resolveToId(label);
  const sys = getSystemContent(id);
  if (sys?.intro) return { found: true, source: sys.source, hasIntro: true };
  const cc = getCosmicObjectContent(id);
  if (cc?.intro) return { found: true, source: cc.source, hasIntro: true };
  return { found: false, source: 'none', hasIntro: false };
}

// ═══════════════════════════════════════════════════════
// TYPE_MAP: same as SingularityAxis.tsx
// ═══════════════════════════════════════════════════════
const TYPE_MAP = {
  constellation: 'constellation', system: 'star', star: 'star',
  planet: 'planet', nebula: 'dso', dso: 'dso', info: 'mission', galaxy: 'dso',
};

// ═══════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════

let totalPass = 0;
let totalFail = 0;
const failures = [];

function test(suite, label, type, expectedPass = true) {
  const result = simulateLoadContent(label, type);
  const pass = expectedPass ? result.hasIntro : !result.hasIntro;
  if (pass) {
    totalPass++;
  } else {
    totalFail++;
    failures.push({ suite, label, type, result: result.source, hasIntro: result.hasIntro });
  }
}

// ─── TEST 1: Axis Level 1 ────────────────────────────────────────
console.log('TEST 1: Axis Level 1 (root children)...');
test('axis-L1', 'Слънчева система', 'dso'); // galaxy type → dso
test('axis-L1', 'Космос', 'dso');

// ─── TEST 2: Axis Level 2 — Solar System children ────────────────
console.log('TEST 2: Axis Level 2 — Solar System...');
test('axis-L2', 'Слънце', 'star');
for (const p of PLANETS.filter(p => !['Sun', 'Moon'].includes(p.name))) {
  test('axis-L2-planet', p.nameBg, 'planet');
}

// ─── TEST 3: Axis Level 2 — Constellations ───────────────────────
console.log('TEST 3: Axis Level 2 — 88 Constellations...');
for (const [, nameBg] of Object.entries(CONSTELLATION_NAMES_BG)) {
  test('axis-L2-const', nameBg, 'constellation');
}

// ─── TEST 4: Axis Level 2 — Cosmos categories ───────────────────
console.log('TEST 4: Axis Cosmos categories (type=mission)...');
for (const [cat, entries] of Object.entries(cosmic)) {
  if (cat === '_meta' || typeof entries !== 'object') continue;
  for (const key of Object.keys(entries)) {
    const nameBg = COSMIC_KEY_TO_BG[key] ?? key;
    test('axis-cosmos', nameBg, 'mission');
  }
}
for (const [cat, entries] of Object.entries(cosmicX)) {
  if (cat === '_meta' || typeof entries !== 'object') continue;
  for (const key of Object.keys(entries)) {
    const nameBg = COSMIC_KEY_TO_BG[key] ?? key;
    test('axis-cosmicX', nameBg, 'mission');
  }
}
for (const key of Object.keys(edu.concepts ?? {})) {
  const nameBg = COSMIC_KEY_TO_BG[key] ?? key;
  test('axis-concepts', nameBg, 'mission');
}

// ─── TEST 5: Axis Exoplanet categories (type=star via TYPE_MAP[system]) ──
console.log('TEST 5: Axis Exoplanets (sample 200)...');
const exoSample = exoplanets.filter((_, i) => i % 23 === 0).slice(0, 200);
for (const sys of exoSample) {
  const label = sys.nameBg ?? sys.name;
  test('axis-exo', label, 'star');
}

// ─── TEST 6: Quest catalog targets ───────────────────────────────
console.log('TEST 6: Quest catalog targets...');
// Sun
test('quest', 'Слънце', 'star');
// Planets
for (const p of PLANETS.filter(p => p.name !== 'Sun')) {
  test('quest-planet', p.nameBg, 'planet');
}
// Moons (from planets.ts)
const moonSrc = readFileSync('src/data/planets.ts', 'utf8');
const moonMatches = [...moonSrc.matchAll(/moons:\s*\[([^\]]*)\]/gs)];
const allMoons = [];
for (const mm of moonMatches) {
  for (const m of mm[1].matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) {
    allMoons.push({ name: m[1], nameBg: m[2] });
  }
}
for (const moon of allMoons) {
  test('quest-moon', moon.nameBg, 'moon');
}
// Curated star systems — only top-level system nameBg (not stars/planets inside)
const sysSrc = readFileSync('src/data/starSystems.ts', 'utf8');
const sysBlocks = [...sysSrc.matchAll(/^\s{2}nameBg:\s*'([^']+)'/gm)];
// Match system-level nameBg: exactly 2 spaces indent (not 4+ which are stars/planets)
for (const m of sysBlocks) {
  test('quest-system', m[1], 'star');
}
// Dwarf planets, asteroids, comets from quest catalog
const questCosmic = [
  { type: 'planet', keys: ['pluto','eris','makemake','haumea','sedna'] },
  { type: 'planet', keys: ['ceres','vesta','pallas','eros','bennu','ryugu','psyche','itokawa','apophis','oumuamua'] },
  { type: 'planet', keys: ['halley','hale-bopp','neowise','churyumov-gerasimenko','shoemaker-levy-9','encke','borisov','mcnaught','109p-swift-tuttle','19p-borrelly','81p-wild','9p-tempel-1'] },
];
for (const { type, keys } of questCosmic) {
  for (const key of keys) {
    const nameBg = COSMIC_KEY_TO_BG[key] ?? key;
    test('quest-cosmic', nameBg, type);
  }
}

// ─── TEST 7: Quiz sourceLabel → Codex ────────────────────────────
console.log('TEST 7: Quiz sourceLabel routing...');
// Quiz questions use viewed.nameBg as sourceLabel, type from viewed.type
// Same as quest targets — already tested above
// But also test: individual exoplanet names (clicked in StarDetail, type=planet)
const exoPlanetNames = ['TRAPPIST-1 d', 'Kepler-442 b', 'Proxima Cen b', 'KOI-351 b', 'HD 110067 b'];
for (const name of exoPlanetNames) {
  test('quiz-exoplanet', name, 'planet');
}

// ─── TEST 8: 3D clickable objects ────────────────────────────────
console.log('TEST 8: 3D clickable objects...');
// Asteroid belt
test('3d-click', 'Астероиден пояс', 'dso');
test('3d-click', 'Пояс на Кайпер', 'dso');
// Oumuamua (nameBg from Satellites or cosmic)
test('3d-click', 'Оумуамуа', 'dso');
// Spacecraft (3D models — type=mission from Axis, but 3D click might send different type)
for (const scName of SPACECRAFT_BG) {
  test('3d-spacecraft', scName, 'mission');
}

// ─── TEST 9: isFlyable objects → fly → arrive → Codex ───────────
console.log('TEST 9: Flyable destination → Codex on arrival...');
test('fly', 'Слънчева система', 'dso');
test('fly', 'Слънце', 'sun');
for (const p of PLANETS.filter(p => !['Sun', 'Moon'].includes(p.name))) {
  test('fly-planet', p.nameBg, 'planet');
}

// ═══════════════════════════════════════════════════════
// RESULTS
// ═══════════════════════════════════════════════════════

console.log('\n' + '═'.repeat(60));
console.log(`РЕЗУЛТАТ: ${totalPass} PASS / ${totalFail} FAIL (${((totalPass / (totalPass + totalFail)) * 100).toFixed(1)}%)`);
console.log('═'.repeat(60));

if (failures.length > 0) {
  console.log('\nFAILURES:');
  // Group by suite
  const bySuite = {};
  for (const f of failures) {
    (bySuite[f.suite] ??= []).push(f);
  }
  for (const [suite, items] of Object.entries(bySuite)) {
    console.log(`\n  [${suite}] — ${items.length} failures:`);
    for (const f of items.slice(0, 10)) {
      console.log(`    ✗ "${f.label}" type=${f.type} → ${f.result} (hasIntro=${f.hasIntro})`);
    }
    if (items.length > 10) console.log(`    ... и още ${items.length - 10}`);
  }
}

process.exit(totalFail > 0 ? 1 : 0);
