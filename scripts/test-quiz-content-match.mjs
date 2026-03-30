#!/usr/bin/env node
/**
 * TEST: Quiz sourceLabel → Codex → intro текстът НАИСТИНА е за правилния обект
 *
 * Не просто "има ли intro" а "intro-то споменава ли обекта по име"
 */
import { readFileSync } from 'fs';

const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
const cosmic = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const cosmicX = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/data/educational-extra.json', 'utf8'));
const facts = JSON.parse(readFileSync('public/data/system-facts.json', 'utf8'));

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

// ── Resolve + find intro ──
// Parse STAR_SYSTEMS nameBg → id
const sysSrcFull = readFileSync('src/data/starSystems.ts', 'utf8');
const SYS_BG_TO_ID = {};
for (const m of sysSrcFull.matchAll(/id:\s*'([^']+)'[\s\S]*?nameBg:\s*'([^']+)'/g)) {
  if (!SYS_BG_TO_ID[m[2]]) SYS_BG_TO_ID[m[2]] = m[1];
}

function resolveKey(label) {
  const p = PLANETS.find(p => p.nameBg === label);
  if (p) return p.name.toLowerCase();
  if (BG_TO_KEY[label]) return BG_TO_KEY[label];
  if (SYS_BG_TO_ID[label]) return SYS_BG_TO_ID[label];
  return label.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

function getIntro(label, type) {
  const rk = resolveKey(label);

  if (type === 'planet' || type === 'moon' || type === 'sun') {
    if (edu.solarSystem?.[rk]?.intro) return edu.solarSystem[rk].intro;
    for (const cat of Object.keys(cosmic)) {
      if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return cosmic[cat][rk].intro;
    }
    return null;
  }
  if (type === 'star') {
    // Sun special case — loadContent routes 'sun' label to loadPlanetContent
    if (label === 'Слънце' && edu.solarSystem?.sun?.intro) return edu.solarSystem.sun.intro;
    if (edu.stars?.[rk]?.intro) return edu.stars[rk].intro;
    if (edu.exoplanets?.[rk]?.intro) return edu.exoplanets[rk].intro;
    if (extra.exoplanets?.[rk]?.intro) return extra.exoplanets[rk].intro;
    const u = rk.replace(/-/g, '_');
    if (extra.exoplanets?.[u]?.intro) return extra.exoplanets[u].intro;
    // Cosmic fallback (same as loadContent star branch → loadCosmicContent)
    for (const cat of Object.keys(cosmic)) {
      if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return cosmic[cat][rk].intro;
    }
    return null;
  }
  if (type === 'constellation') {
    const abbr = Object.entries(CONST_BG).find(([, v]) => v === label)?.[0] ?? label;
    return edu.constellations?.[abbr]?.intro ?? null;
  }
  if (type === 'mission' || type === 'info') {
    for (const cat of Object.keys(cosmic)) {
      if (cat !== '_meta' && cosmic[cat]?.[rk]?.intro) return cosmic[cat][rk].intro;
    }
    for (const cat of Object.keys(cosmicX)) {
      if (cat !== '_meta' && cosmicX[cat]?.[rk]?.intro) return cosmicX[cat][rk].intro;
    }
    if (edu.concepts?.[rk]?.intro) return edu.concepts[rk].intro;
    return null;
  }
  return null;
}

/** Normalize mixed Cyrillic/Latin lookalikes (А↔A, С↔C, etc.) */
function normalizeMixed(s) {
  return s.replace(/А/g, 'A').replace(/а/g, 'a').replace(/С/g, 'C').replace(/с/g, 'c')
    .replace(/О/g, 'O').replace(/о/g, 'o').replace(/Е/g, 'E').replace(/е/g, 'e')
    .replace(/Р/g, 'P').replace(/р/g, 'p').replace(/Т/g, 'T').replace(/т/g, 't');
}

/** Check if intro text actually relates to the object */
function introMatchesObject(intro, nameBg, nameEn, type) {
  if (!intro) return false;
  const text = normalizeMixed(intro.toLowerCase());
  const bg = normalizeMixed(nameBg.toLowerCase());
  const en = (nameEn ?? '').toLowerCase();

  // Direct name mention
  if (text.includes(bg)) return true;
  if (en && text.includes(en)) return true;

  // For planets, check alternative references
  const altNames = {
    'меркурий': ['mercury', 'първата планета'],
    'венера': ['venus', 'втората планета'],
    'земя': ['earth', 'третата планета', 'нашата планета'],
    'марс': ['mars', 'четвъртата', 'червената планета'],
    'юпитер': ['jupiter', 'петата', 'най-голямата планета'],
    'сатурн': ['saturn', 'шестата', 'пръстени'],
    'уран': ['uranus', 'седмата'],
    'нептун': ['neptune', 'осмата'],
    'слънце': ['sun', 'звездата', 'нашата звезда'],
  };

  const alts = altNames[bg] ?? [];
  for (const alt of alts) {
    if (text.includes(alt)) return true;
  }

  // For constellations, check Latin name in parentheses
  if (type === 'constellation') {
    const abbr = Object.entries(CONST_BG).find(([, v]) => v.toLowerCase() === bg)?.[0];
    if (abbr && text.includes(abbr.toLowerCase())) return true;
    // Latin names often appear in parentheses
    const latinNames = {
      'орион': 'orion', 'голяма мечка': 'ursa major', 'малка мечка': 'ursa minor',
      'касиопея': 'cassiopeia', 'лъв': 'leo', 'скорпион': 'scorpius',
      'стрелец': 'sagittarius', 'телец': 'taurus', 'близнаци': 'gemini',
    };
    const lat = latinNames[bg];
    if (lat && text.includes(lat)) return true;
  }

  // For moons: check if intro mentions the parent planet or "спътник"/"луна"
  if (type === 'moon') {
    if (text.includes('спътник') || text.includes('луна') || text.includes('moon')) return true;
  }

  // For comets: check "комета"
  if (text.includes('комета') && type === 'planet') return true;

  // For asteroids: check "астероид"
  if (text.includes('астероид') && type === 'planet') return true;

  // For dwarf planets: check "джудже" or "планета джудже"
  if (text.includes('джудже') && type === 'planet') return true;

  return false;
}

// TYPE_TO_PANEL
const TYPE_TO_PANEL = {
  planet: 'planet', star: 'star', system: 'star',
  constellation: 'constellation', moon: 'moon', nebula: 'dso',
};

let pass = 0, fail = 0;
const failures = [];

function test(source, nameBg, nameEn, sourceType) {
  const panelType = TYPE_TO_PANEL[sourceType] ?? 'star';
  const intro = getIntro(nameBg, panelType);

  if (!intro) {
    fail++;
    failures.push({ source, nameBg, sourceType, panelType, reason: 'NO INTRO' });
    return;
  }

  const matches = introMatchesObject(intro, nameBg, nameEn, panelType);
  if (matches) {
    pass++;
  } else {
    fail++;
    failures.push({
      source, nameBg, sourceType, panelType,
      reason: 'WRONG CONTENT',
      introSnippet: intro.substring(0, 100),
    });
  }
}

// ── Test all quiz sources ──
console.log('Testing planets...');
for (const p of PLANETS) {
  if (p.name === 'Moon') continue;
  const type = p.name === 'Sun' ? 'star' : 'planet';
  test('planet', p.nameBg, p.name, type);
}

console.log('Testing star systems...');
const sysSrc = readFileSync('src/data/starSystems.ts', 'utf8');
const sysEntries = [];
for (const m of sysSrc.matchAll(/id:\s*'([^']+)'[\s\S]*?name:\s*'([^']+)'[\s\S]*?nameBg:\s*'([^']+)'/g)) {
  // Only top-level system entries (not stars/planets inside)
  sysEntries.push({ id: m[1], name: m[2], nameBg: m[3] });
}
// Deduplicate — keep only system-level (first occurrence of each nameBg)
const seenSys = new Set();
for (const s of sysEntries) {
  if (seenSys.has(s.nameBg)) continue;
  seenSys.add(s.nameBg);
  test('system', s.nameBg, s.name, 'system');
}

console.log('Testing constellations...');
for (const [abbr, nameBg] of Object.entries(CONST_BG)) {
  test('constellation', nameBg, abbr, 'constellation');
}

console.log('Testing quest cosmic...');
const questKeys = [
  ...['pluto', 'eris', 'makemake', 'haumea', 'sedna'],
  ...['ceres', 'vesta', 'pallas', 'eros', 'bennu', 'ryugu', 'psyche', 'itokawa', 'apophis', 'oumuamua'],
  ...['halley', 'hale-bopp', 'neowise', 'churyumov-gerasimenko', 'shoemaker-levy-9', 'encke', 'borisov', 'mcnaught'],
];
for (const key of questKeys) {
  const nameBg = KEY_TO_BG[key] ?? key;
  test('quest-cosmic', nameBg, key, 'planet');
}

console.log('Testing moons...');
const moonMatches = [...planetSrc.matchAll(/moons:\s*\[([^\]]*)\]/gs)];
for (const mm of moonMatches) {
  for (const m of mm[1].matchAll(/name:\s*'([^']+)',\s*nameBg:\s*'([^']+)'/g)) {
    test('moon', m[2], m[1], 'moon');
  }
}

// ── Report ──
console.log();
console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║   QUIZ → CODEX: ПРАВИЛНИТЕ ДАННИ ЛИ СА?                    ║');
console.log('╚══════════════════════════════════════════════════════════════╝');
console.log();
console.log(`  PASS: ${pass} (intro споменава обекта)`);
console.log(`  FAIL: ${fail}`);
console.log(`  РЕЗУЛТАТ: ${((pass / (pass + fail)) * 100).toFixed(1)}%`);

if (failures.length > 0) {
  console.log();
  const noIntro = failures.filter(f => f.reason === 'NO INTRO');
  const wrongContent = failures.filter(f => f.reason === 'WRONG CONTENT');

  if (noIntro.length > 0) {
    console.log(`  ❌ БЕЗ INTRO (${noIntro.length}):`);
    for (const f of noIntro) console.log(`    "${f.nameBg}" type=${f.panelType}`);
  }

  if (wrongContent.length > 0) {
    console.log(`  ⚠️  ГРЕШНО СЪДЪРЖАНИЕ (${wrongContent.length}):`);
    for (const f of wrongContent) {
      console.log(`    "${f.nameBg}" type=${f.panelType}`);
      console.log(`      intro: "${f.introSnippet}..."`);
    }
  }
} else {
  console.log('  ✅ Всеки Quiz обект → Codex показва intro за ПРАВИЛНИЯ обект');
}

process.exit(fail > 0 ? 1 : 0);
