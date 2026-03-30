#!/usr/bin/env node
/**
 * FULL AUDIT: Axis (all 3 levels) → Codex content → Fly/Teleport availability
 *
 * For every node in the Axis tree, checks:
 * 1. Does clicking it open Codex with real content (intro)?
 * 2. Are ПОЛЕТ/ТЕЛЕПОРТ buttons correctly shown/hidden?
 * 3. Any node with fly buttons but no data? (worst case — user flies to nothing)
 */
import { readFileSync } from 'fs';

const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/data/educational-extra.json', 'utf8'));
const cosmic = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const cosmicX = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));
const facts = JSON.parse(readFileSync('public/data/system-facts.json', 'utf8'));
const exoplanets = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8'));

// ── Parse TS source for mappings ──
const nmSrc = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const KEY_TO_BG = {}, BG_TO_KEY = {};
const bl = nmSrc.match(/export const COSMIC_KEY_TO_BG[^{]*\{([^}]+)\}/s);
if (bl) for (const m of bl[1].matchAll(/['"]([^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g)) { KEY_TO_BG[m[1]] = m[2]; BG_TO_KEY[m[2]] = m[1]; }

const constSrc = readFileSync('src/data/constellationNames.ts', 'utf8');
const CONST_BG = {};
for (const m of constSrc.matchAll(/['"]([A-Za-z]{2,4})['"]\s*:\s*['"]([^'"]+)['"]/g)) if (/[А-Яа-я]/.test(m[2])) CONST_BG[m[1]] = m[2].trim();

const planetSrc = readFileSync('src/data/planets.ts', 'utf8');
const PLANETS = [];
for (const m of planetSrc.matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) PLANETS.push({ name: m[1], nameBg: m[2] });
const PLANET_BG = new Set(PLANETS.map(p => p.nameBg));

const satSrc = readFileSync('src/components/Satellites.tsx', 'utf8');
const SC_BG = new Set();
for (const m of satSrc.matchAll(/nameBg:\s*['"]([^'"]+)['"]/g)) SC_BG.add(m[1]);

const brightSrc = readFileSync('src/data/brightStars.ts', 'utf8');
const BRIGHT_BG = new Set();
for (const m of brightSrc.matchAll(/(\d+)\s*:\s*['"]([^'"]+)['"]/g)) BRIGHT_BG.add(m[2]);

const sysSrc = readFileSync('src/data/starSystems.ts', 'utf8');
const SYS_BG = new Set();
for (const m of sysSrc.matchAll(/^\s{2}nameBg:\s*'([^']+)'/gm)) SYS_BG.add(m[1]);

const exoNames = new Set(exoplanets.map(s => s.name));

// ── Runtime simulation ──
function resolveId(label) {
  const p = PLANETS.find(p => p.nameBg === label);
  if (p) return p.name.toLowerCase();
  if (BG_TO_KEY[label]) return BG_TO_KEY[label];
  return label.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

function resolveKey(id) {
  if (/^[a-z0-9\-_]+$/i.test(id)) return id;
  return BG_TO_KEY[id] ?? id.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

function hasContent(label, type) {
  const id = resolveId(label);
  const rk = resolveKey(id);

  if (type === 'planet' || type === 'moon' || type === 'sun') {
    if (label === 'Слънце') return true;
    if (edu.solarSystem?.[rk]?.intro) return true;
    for (const cat of Object.keys(cosmic)) { if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return true; }
    // Exoplanet fallback
    const sysId = label.replace(/\s+[a-zA-Z\d]+$/, '').toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
    if (sysId !== rk && edu.exoplanets?.[sysId]?.intro) return true;
    return false;
  }
  if (type === 'star') {
    if (edu.stars?.[rk]?.intro || edu.exoplanets?.[rk]?.intro) return true;
    if (extra.exoplanets?.[rk]?.intro || extra.exoplanets?.[rk.replace(/-/g, '_')]?.intro) return true;
    if (facts.systems?.[rk]?.facts?.length) return true;
    for (const cat of Object.keys(cosmic)) { if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return true; }
    for (const cat of Object.keys(cosmicX)) { if (cat !== '_meta' && cosmicX[cat]?.[rk]?.intro) return true; }
    return false;
  }
  if (type === 'constellation') {
    const abbr = Object.entries(CONST_BG).find(([, v]) => v === label)?.[0] ?? label;
    return !!(edu.constellations?.[abbr]?.intro);
  }
  if (type === 'mission' || type === 'info') {
    for (const cat of Object.keys(cosmic)) { if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return true; }
    for (const cat of Object.keys(cosmicX)) { if (cat !== '_meta' && cosmicX[cat]?.[rk]?.intro) return true; }
    if (edu.concepts?.[rk]?.intro) return true;
    return false;
  }
  if (type === 'dso') {
    if (extra.deepSkyObjects?.[rk]?.intro || extra.deepSkyObjects?.[rk.replace(/-/g, '_')]?.intro) return true;
    for (const cat of Object.keys(cosmic)) { if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return true; }
    for (const cat of Object.keys(cosmicX)) { if (cat !== '_meta' && cosmicX[cat]?.[rk]?.intro) return true; }
    return false;
  }
  return false;
}

function isFlyable(label, type) {
  if (type === 'sun' || label === 'Слънце' || label === 'Слънчева система') return true;
  if (type === 'planet' && PLANET_BG.has(label)) return true;
  if (type === 'star') {
    if (BRIGHT_BG.has(label) || SYS_BG.has(label) || exoNames.has(label)) return true;
    return false;
  }
  if (type === 'constellation') return Object.values(CONST_BG).includes(label);
  if (type === 'mission' && SC_BG.has(label)) return true;
  return false;
}

const TYPE_MAP = { constellation: 'constellation', system: 'star', star: 'star', planet: 'planet', nebula: 'dso', dso: 'dso', info: 'mission', galaxy: 'dso' };
const CONTAINERS = new Set(['Космос', 'ЗВЕЗДНО НЕБЕ', 'Екзопланети', 'Слънчева система']);

// ── Build all nodes ──
const nodes = [];

// L1
nodes.push({ L: 1, nameBg: 'Слънчева система', type: TYPE_MAP.system, container: true });
nodes.push({ L: 1, nameBg: 'ЗВЕЗДНО НЕБЕ', type: 'constellation', container: true });
nodes.push({ L: 1, nameBg: 'Космос', type: TYPE_MAP.galaxy, container: true });
nodes.push({ L: 1, nameBg: 'Екзопланети', type: TYPE_MAP.galaxy, container: true });

// L2: Solar System children
nodes.push({ L: 2, nameBg: 'Слънце', type: 'star' });
for (const p of PLANETS) {
  if (p.name === 'Sun' || p.name === 'Moon') continue;
  nodes.push({ L: 2, nameBg: p.nameBg, type: 'planet' });
}

// L2: 88 constellations
for (const nameBg of Object.values(CONST_BG)) {
  nodes.push({ L: 2, nameBg, type: 'constellation' });
}

// L2: Exoplanet categories (containers)
for (const c of ['Светове като Земята', 'Нашите съседи', 'Гигантски светове', 'Семейства', 'Рекордьори', 'Екстремни температури']) {
  nodes.push({ L: 2, nameBg: c, type: 'mission', container: true });
}

// L3: cosmic-objects items
for (const [cat, entries] of Object.entries(cosmic)) {
  if (cat === '_meta' || typeof entries !== 'object') continue;
  for (const key of Object.keys(entries)) {
    nodes.push({ L: 3, nameBg: KEY_TO_BG[key] ?? key, type: 'mission', key });
  }
}

// L3: cosmic-extras items
for (const [cat, entries] of Object.entries(cosmicX)) {
  if (cat === '_meta' || typeof entries !== 'object') continue;
  for (const key of Object.keys(entries)) {
    nodes.push({ L: 3, nameBg: KEY_TO_BG[key] ?? key, type: 'mission', key });
  }
}

// L3: concepts
for (const key of Object.keys(edu.concepts ?? {})) {
  nodes.push({ L: 3, nameBg: KEY_TO_BG[key] ?? key, type: 'mission', key });
}

// L3: Exoplanet systems (sample 200)
for (let i = 0; i < exoplanets.length; i += 23) {
  const sys = exoplanets[i];
  nodes.push({ L: 3, nameBg: sys.nameBg ?? sys.name, type: 'star', key: sys.id });
}

// ── Test ──
let pass = 0, fail = 0;
const problems = [];

for (const n of nodes) {
  if (n.container) { pass++; continue; }

  const codex = hasContent(n.nameBg, n.type);
  const fly = isFlyable(n.nameBg, n.type);

  if (codex) {
    pass++;
  } else {
    fail++;
    problems.push({ ...n, fly, status: fly ? 'FLY-NO-DATA' : 'NOTHING' });
  }
}

// ── Report ──
console.log('╔══════════════════════════════════════════════════════════╗');
console.log('║   AXIS → CODEX → ПОЛЕТ/ТЕЛЕПОРТ — ПЪЛЕН ОДИТ          ║');
console.log('╚══════════════════════════════════════════════════════════╝');
console.log();

for (const lvl of [1, 2, 3]) {
  const ln = nodes.filter(n => n.L === lvl);
  const lp = ln.filter(n => n.container || hasContent(n.nameBg, n.type)).length;
  console.log(`  Level ${lvl}: ${lp}/${ln.length} (${((lp / ln.length) * 100).toFixed(1)}%)`);
}

const total = pass + fail;
const pct = ((pass / total) * 100).toFixed(1);
console.log();
console.log(`  ОБЩО: ${pass} PASS / ${fail} FAIL (${pct}%)`);
console.log(`  Тестирани: ${total} nodes`);

// Flyability breakdown
const flyWithData = nodes.filter(n => !n.container && hasContent(n.nameBg, n.type) && isFlyable(n.nameBg, n.type)).length;
const codexOnly = nodes.filter(n => !n.container && hasContent(n.nameBg, n.type) && !isFlyable(n.nameBg, n.type)).length;
const flyNoData = problems.filter(p => p.status === 'FLY-NO-DATA').length;
const nothing = problems.filter(p => p.status === 'NOTHING').length;

console.log();
console.log('  ✅ ПОЛЕТ + КОДЕКС:', flyWithData);
console.log('  📖 САМО КОДЕКС (бутони скрити):', codexOnly);
console.log('  ⚠️  ПОЛЕТ БЕЗ ДАННИ:', flyNoData);
console.log('  ❌ НИЩО:', nothing);

if (flyNoData > 0) {
  console.log();
  console.log('  ⚠️  КРИТИЧНО — потребител лети, но Codex е празен:');
  problems.filter(p => p.status === 'FLY-NO-DATA').forEach(p =>
    console.log(`    L${p.L} "${p.nameBg}" type=${p.type}`)
  );
}

if (nothing > 0) {
  console.log();
  console.log('  ❌ Без данни (не може да лети, Codex празен):');
  problems.filter(p => p.status === 'NOTHING').slice(0, 15).forEach(p =>
    console.log(`    L${p.L} "${p.nameBg}" type=${p.type}`)
  );
  if (nothing > 15) console.log(`    ... и още ${nothing - 15}`);
}

process.exit(fail > 0 ? 1 : 0);
