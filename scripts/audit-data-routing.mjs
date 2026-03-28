#!/usr/bin/env node
/**
 * Audits ALL data routing paths: SpaceTree node → Codex → JSON data.
 * Verifies that every navigable item can resolve to its data source.
 *
 * Usage: node scripts/audit-data-routing.mjs
 * Run after: any change to cosmic JSONs, cosmicNamesBg.ts, or StellarCodex routing.
 */

import { readFileSync } from 'fs';

const co = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const ce = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));
const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/data/educational-extra.json', 'utf8'));

// Load generated BG mapping
const namesFile = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const bgToKey = {};
const keyToBg = {};
for (const m of namesFile.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  keyToBg[m[1]] = m[2];
  bgToKey[m[2]] = m[1];
}

// Load planets data (extract BG names)
const planetsFile = readFileSync('src/data/planets.ts', 'utf8');
const planetNames = {};
for (const m of planetsFile.matchAll(/name:\s*'(\w+)'.*?nameBg:\s*'([^']+)'/gs)) {
  planetNames[m[2]] = m[1].toLowerCase(); // BG → EN
}

// Load star systems
const starFile = readFileSync('src/data/starSystems.ts', 'utf8');
const systemNames = {};
for (const m of starFile.matchAll(/nameBg:\s*'([^']+)'.*?id:\s*'([^']+)'/gs)) {
  systemNames[m[1]] = m[2];
}
// Also reverse
for (const m of starFile.matchAll(/id:\s*'([^']+)'.*?nameBg:\s*'([^']+)'/gs)) {
  systemNames[m[2]] = m[1];
}

// Simulate resolveToId
function resolveToId(label) {
  // Planets
  if (planetNames[label]) return planetNames[label];
  // Cosmic BG mapping
  if (bgToKey[label]) return bgToKey[label];
  // Star systems
  if (systemNames[label]) return systemNames[label];
  // Fallback kebab
  return label.toLowerCase().replace(/\s+/g, '-');
}

// Check if a key exists in ANY data source
function findInData(id) {
  // cosmic-objects (all categories)
  for (const [cat, items] of Object.entries(co)) {
    if (cat === '_meta') continue;
    if (items[id]) return `cosmic-objects.${cat}`;
  }
  // cosmic-extras
  for (const [cat, items] of Object.entries(ce)) {
    if (cat === '_meta') continue;
    if (items[id]) return `cosmic-extras.${cat}`;
  }
  // educational-content
  for (const [cat, items] of Object.entries(edu)) {
    if (cat === '_meta') continue;
    if (items[id]) return `educational.${cat}`;
  }
  // educational-extra
  for (const [cat, items] of Object.entries(extra)) {
    if (cat === '_meta') continue;
    if (items[id]) return `edu-extra.${cat}`;
  }
  return null;
}

// ── AUDIT 1: Cosmic BG→Key roundtrip ──
console.log('═══ AUDIT 1: Cosmic BG→Key roundtrip (206 entries) ═══');
let a1pass = 0, a1fail = 0;
for (const [key, bgName] of Object.entries(keyToBg)) {
  const resolved = resolveToId(bgName);
  if (resolved === key) { a1pass++; }
  else {
    console.log(`  ✗ "${bgName}" → "${resolved}" (expected "${key}")`);
    a1fail++;
  }
}
console.log(`  ${a1pass} pass / ${a1fail} fail\n`);

// ── AUDIT 2: Every cosmic key has data ──
console.log('═══ AUDIT 2: Every cosmic key resolves to data ═══');
let a2pass = 0, a2fail = 0;
for (const key of Object.keys(keyToBg)) {
  const source = findInData(key);
  if (source) { a2pass++; }
  else {
    console.log(`  ✗ "${key}" — NO DATA FOUND in any JSON`);
    a2fail++;
  }
}
console.log(`  ${a2pass} pass / ${a2fail} fail\n`);

// ── AUDIT 3: Planet BG names resolve ──
console.log('═══ AUDIT 3: Planet names resolve ═══');
let a3pass = 0, a3fail = 0;
for (const [bg, en] of Object.entries(planetNames)) {
  const source = findInData(en);
  if (source) { a3pass++; }
  else {
    // Planets use getPlanetContent which checks edu.solarSystem
    if (edu.solarSystem?.[en]) { a3pass++; }
    else {
      console.log(`  ✗ "${bg}" (${en}) — NO DATA`);
      a3fail++;
    }
  }
}
console.log(`  ${a3pass} pass / ${a3fail} fail\n`);

// ── AUDIT 4: SPACECRAFT model keys have cosmic-objects data ──
console.log('═══ AUDIT 4: Spacecraft model keys → cosmic-objects ═══');
const satCode = readFileSync('src/components/Satellites.tsx', 'utf8');
const models = [...satCode.matchAll(/model:\s*'([^']+)'/g)].map(m => m[1].split('/').pop().replace('.glb', ''));
const satNames = [...satCode.matchAll(/nameBg:\s*'([^']+)'/g)].map(m => m[1]);
let a4pass = 0, a4fail = 0;
for (let i = 0; i < models.length; i++) {
  const modelKey = models[i];
  const nameBg = satNames[i];
  const resolved = resolveToId(nameBg);
  const source = findInData(resolved);
  if (source) { a4pass++; }
  else {
    console.log(`  ✗ "${nameBg}" → resolveToId → "${resolved}" — NO DATA (model: ${modelKey})`);
    a4fail++;
  }
}
console.log(`  ${a4pass} pass / ${a4fail} fail\n`);

// ── AUDIT 5: Constellation BG names ──
console.log('═══ AUDIT 5: Constellation names → educational data ═══');
const constFile = readFileSync('src/data/constellationNames.ts', 'utf8');
const constNames = {};
for (const m of constFile.matchAll(/'(\w{2,3})':\s*'([^']+)'/g)) {
  constNames[m[2]] = m[1]; // BG → abbr
}
let a5pass = 0, a5fail = 0;
for (const [bg, abbr] of Object.entries(constNames)) {
  const hasEdu = edu.constellations?.[abbr] || extra.constellations?.[abbr];
  if (hasEdu) { a5pass++; }
  else {
    console.log(`  ✗ "${bg}" (${abbr}) — NO constellation data`);
    a5fail++;
  }
}
console.log(`  ${a5pass} pass / ${a5fail} fail\n`);

// ── Summary ──
const totalPass = a1pass + a2pass + a3pass + a4pass + a5pass;
const totalFail = a1fail + a2fail + a3fail + a4fail + a5fail;
console.log(`═══ TOTAL: ${totalPass} pass / ${totalFail} fail ═══`);
if (totalFail > 0) process.exit(1);
