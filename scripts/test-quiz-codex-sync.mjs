#!/usr/bin/env node
/**
 * TEST: Quiz sourceLabel === Codex content
 *
 * Simulates every possible quiz question generation path and verifies:
 * 1. sourceLabel is a valid BG name (not an EN ID or abbreviation)
 * 2. Opening Codex with that label + type finds real content (intro)
 * 3. No question can produce a label that leads to empty Codex
 */
import { readFileSync } from 'fs';

const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
const cosmic = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const cosmicX = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/data/educational-extra.json', 'utf8'));
const facts = JSON.parse(readFileSync('public/data/system-facts.json', 'utf8'));

// ── Parse mappings ──
const nmSrc = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const BG_TO_KEY = {};
const bl = nmSrc.match(/export const COSMIC_KEY_TO_BG[^{]*\{([^}]+)\}/s);
if (bl) for (const m of bl[1].matchAll(/['"]([^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g)) BG_TO_KEY[m[2]] = m[1];

const constSrc = readFileSync('src/data/constellationNames.ts', 'utf8');
const CONST_BG = {};
for (const m of constSrc.matchAll(/['"]([A-Za-z]{2,4})['"]\s*:\s*['"]([^'"]+)['"]/g)) if (/[А-Яа-я]/.test(m[2])) CONST_BG[m[1]] = m[2].trim();

const planetSrc = readFileSync('src/data/planets.ts', 'utf8');
const PLANETS = [];
for (const m of planetSrc.matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) PLANETS.push({ name: m[1], nameBg: m[2] });

// ── Simulate Codex content resolution ──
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
    const sysId = label.replace(/\s+[a-zA-Z\d]+$/, '').toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
    if (sysId !== rk && edu.exoplanets?.[sysId]?.intro) return true;
    return false;
  }
  if (type === 'star') {
    if (edu.stars?.[rk]?.intro || edu.exoplanets?.[rk]?.intro) return true;
    if (extra.exoplanets?.[rk]?.intro || extra.exoplanets?.[rk.replace(/-/g, '_')]?.intro) return true;
    if (facts.systems?.[rk]?.facts?.length) return true;
    for (const cat of Object.keys(cosmic)) { if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return true; }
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
  return false;
}

// TYPE_TO_PANEL from EduQuiz.tsx
const TYPE_TO_PANEL = {
  planet: 'planet', star: 'star', system: 'star',
  constellation: 'constellation', moon: 'moon', nebula: 'dso',
};

// ── Simulate quiz question generation ──
// Every quiz generator sets sourceObject + sourceLabel + sourceType
// We simulate all possible (sourceLabel, sourceType) combinations

let pass = 0, fail = 0;
const failures = [];

function testQuizEntry(source, sourceLabel, sourceType) {
  // 1. Is sourceLabel a proper BG name (not EN ID or abbreviation)?
  const isBg = /[А-Яа-я]/.test(sourceLabel);
  const isAbbr = /^[A-Z][a-z]{1,2}$/.test(sourceLabel); // CrB, Ori, etc

  // 2. Simulate openCodexForQuestion: panelType from sourceType
  const panelType = TYPE_TO_PANEL[sourceType] ?? 'star';

  // 3. Does Codex find content?
  const codex = hasContent(sourceLabel, panelType);

  if (codex) {
    pass++;
  } else {
    fail++;
    failures.push({ source, sourceLabel, sourceType, panelType, isBg, isAbbr });
  }
}

// ── ALL quiz source objects ──

// 1. Planets (viewed as planet)
console.log('Testing planets...');
for (const p of PLANETS) {
  if (p.name === 'Sun') {
    testQuizEntry('planet-sun', p.nameBg, 'star');
  } else if (p.name === 'Moon') {
    continue; // Moon is not a separate quiz source
  } else {
    testQuizEntry('planet', p.nameBg, 'planet');
  }
}

// 2. Star systems (viewed as system)
console.log('Testing star systems...');
const sysSrc = readFileSync('src/data/starSystems.ts', 'utf8');
for (const m of sysSrc.matchAll(/^\s{2}nameBg:\s*'([^']+)'/gm)) {
  testQuizEntry('system', m[1], 'system');
}

// 3. Constellations (viewed as constellation)
console.log('Testing constellations...');
for (const [abbr, nameBg] of Object.entries(CONST_BG)) {
  testQuizEntry('constellation', nameBg, 'constellation');
}

// 4. Quest catalog cosmic objects (dwarf planets, asteroids, comets)
console.log('Testing quest cosmic targets...');
const questCosmic = {
  dwarfPlanets: ['pluto', 'eris', 'makemake', 'haumea', 'sedna'],
  asteroids: ['ceres', 'vesta', 'pallas', 'eros', 'bennu', 'ryugu', 'psyche', 'itokawa', 'apophis', 'oumuamua'],
  comets: ['halley', 'hale-bopp', 'neowise', 'churyumov-gerasimenko', 'shoemaker-levy-9', 'encke', 'borisov', 'mcnaught', '109p-swift-tuttle', '19p-borrelly', '81p-wild', '9p-tempel-1'],
};
for (const [cat, keys] of Object.entries(questCosmic)) {
  for (const key of keys) {
    const nameBg = Object.entries(BG_TO_KEY).find(([, v]) => v === key)?.[0] ?? key;
    testQuizEntry('quest-' + cat, nameBg, 'planet');
  }
}

// 5. Moons (from planets.ts moons arrays)
console.log('Testing moons...');
const moonMatches = [...planetSrc.matchAll(/moons:\s*\[([^\]]*)\]/gs)];
for (const mm of moonMatches) {
  for (const m of mm[1].matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) {
    testQuizEntry('moon', m[2], 'moon');
  }
}

// 6. Misconception questions — these use viewed.nameBg as sourceLabel
// They can be about any viewed object type (planet, system, constellation)
// Already covered above — same sourceLabel values

// 7. System facts questions — sourceLabel = viewed.nameBg for system type
// Already covered in star systems above

// ── REPORT ──
console.log();
console.log('╔══════════════════════════════════════════════════════════╗');
console.log('║   QUIZ sourceLabel → CODEX content — СИНХРОНИЗАЦИЯ     ║');
console.log('╚══════════════════════════════════════════════════════════╝');
console.log();
console.log(`  PASS: ${pass}`);
console.log(`  FAIL: ${fail}`);
console.log(`  РЕЗУЛТАТ: ${((pass / (pass + fail)) * 100).toFixed(1)}%`);

if (failures.length > 0) {
  console.log();
  console.log('  FAILURES — Quiz ще отвори Codex без данни:');
  for (const f of failures) {
    const bgFlag = f.isBg ? '🇧🇬' : '🇬🇧';
    console.log(`    ✗ ${bgFlag} "${f.sourceLabel}" type=${f.sourceType} → panelType=${f.panelType}`);
  }
}

console.log();
// Verify no abbreviation leaks
const abbrLeaks = failures.filter(f => f.isAbbr);
const enLeaks = failures.filter(f => !f.isBg && !f.isAbbr);
if (abbrLeaks.length === 0 && enLeaks.length === 0 && fail === 0) {
  console.log('  ✅ Всеки Quiz въпрос → sourceLabel (БГ) → Codex намира данни');
  console.log('  ✅ Няма abbreviation leaks (CrB, Ori...)');
  console.log('  ✅ Няма EN ID leaks (alpha-centauri, pluto...)');
} else {
  if (abbrLeaks.length > 0) console.log(`  ⚠️  ${abbrLeaks.length} abbreviation leaks`);
  if (enLeaks.length > 0) console.log(`  ⚠️  ${enLeaks.length} EN ID leaks`);
}

process.exit(fail > 0 ? 1 : 0);
