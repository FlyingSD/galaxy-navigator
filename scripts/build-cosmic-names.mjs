#!/usr/bin/env node
/**
 * Extracts Bulgarian names from cosmic-objects.json and cosmic-extras.json.
 * Generates src/data/cosmicNamesBg.ts — single source of truth for BG names.
 *
 * Usage: node scripts/build-cosmic-names.mjs
 *
 * Name extraction strategy:
 * 1. Take text before first " е ", " са ", " — " or " (" in intro
 * 2. Clean up trailing articles, punctuation
 * 3. Flag entries that need manual review (too long, English, etc.)
 */

import { readFileSync, writeFileSync } from 'fs';

const co = JSON.parse(readFileSync('public/data/cosmic-objects.json', 'utf8'));
const ce = JSON.parse(readFileSync('public/data/cosmic-extras.json', 'utf8'));

// Manual overrides for entries where auto-extraction fails
const MANUAL_NAMES = {
  // Spacecraft with sentence-style intros
  'soho': 'SOHO',
  'dawn': 'Доун',
  'clementine': 'Клементина',
  'explorer-jupiter-c': 'Експлорър 1',
  'galileo': 'Галилео',
  'insight': 'ИнСайт',
  'ladee': 'ЛАДИЙ',
  'mars-global-surveyor': 'Марс Глоубъл Сървейър',
  'mars-odyssey': 'Марс Одисей',
  'maven': 'МЕЙВЪН',
  'messenger': 'МЕСИНДЖЪР',
  'mro': 'MRO',
  'near-shoemaker': 'НИЪР Шумейкър',
  'osiris-rex': 'ОСИРИС-Рекс',
  'pioneer-10': 'Пионер 10',
  'roman': 'Нанси Грейс Роман',
  'sdo': 'SDO',
  'spitzer': 'Спицър',
  'stardust': 'Стардъст',
  'stereo': 'СТЕРЕО',
  'swift': 'Суифт',
  'ulysses': 'Юлисис',
  'van-allen-probes': 'Ван Алън',
  'viking-lander': 'Викинг 1',
  'wmap': 'WMAP',
  'dscovr': 'ДСКОВР',
  'gamma-ray-observatory': 'ГРО Комптън',
  'ibex': 'ИБЕКС',
  'lro': 'LRO',
  'ace': 'ACE',
  // Comets with image descriptions or long names
  '109p-swift-tuttle': 'Комета Суифт-Тътъл',
  '19p-borrelly': 'Комета Борели',
  '81p-wild': 'Комета Уайлд 2',
  '9p-tempel-1': 'Комета Темпел 1',
  'shoemaker-levy-9': 'Комета Шумейкър-Леви 9',
  'mcnaught': 'Комета Макнот',
  'oort-cloud': 'Облак на Оорт',
  'solar-eclipse': 'Слънчево затъмнение',
  // English-only entries needing BG names
  'eros': '433 Ерос',
  'borisov': '2I/Борисов',
  'geminids': 'Джеминиди',
  'eta-aquariids': 'Ета Акваридите',
  'orionids': 'Ориониди',
  'bolide': 'Болид',
  'cosmic-inflation': 'Космическа инфлация',
  'laniakea': 'Ланиакея',
  'great-attractor': 'Великият атрактор',
  'galaxy-filament': 'Галактическа нишка',
  'enceladus': 'Енцелад',
  // New spacecraft (added to fetch-cosmic-objects.mjs)
  'mir': 'Мир',
  'skylab': 'Скайлаб',
  'space-shuttle': 'Спейс Шатъл',
  'gemini': 'Джемини',
  'freedom-7': 'Фрийдъм 7',
  'friendship-7': 'Френдшип 7',
  'saturn-v': 'Сатурн V',
  'apollo-lunar-module': 'Аполо ЛМ',
  'wind': 'Уинд',
  'ingenuity': 'Инджинюити',
  'opportunity': 'Опортюнити',
  'apollo-soyuz': 'Аполо-Союз',
  'deep-impact': 'Дийп Импакт',
  'rosetta': 'Розета',
  'deep-space-1': 'Дийп Спейс 1',
  // Educational concepts
  'habitable-zone': 'Обитаема зона',
  'transit-method': 'Метод на транзита',
  'spectral-classification': 'Спектрална класификация',
  'keplers-laws': 'Закони на Кеплер',
  'hertzsprung-russell': 'Диаграма Херцшпрунг-Ръсел',
  'main-sequence': 'Главна последователност',
  'red-giant': 'Червен гигант',
  'white-dwarf': 'Бяло джудже',
  'neutron-star': 'Неутронна звезда',
  'supernova': 'Свръхнова',
  'black-hole': 'Черна дупка',
  'exoplanet': 'Екзопланета',
  'radial-velocity': 'Радиална скорост',
  'parallax': 'Паралакс',
  // Deep sky objects
  'andromeda-galaxy': 'Галактика Андромеда',
  'orion-nebula': 'Мъглявината Орион',
  'crab-nebula': 'Мъглявината Рак',
  'eagle-nebula': 'Мъглявината Орел',
  'ring-nebula': 'Пръстеновидна мъглявина',
  'whirlpool-galaxy': 'Галактика Водовъртеж',
  'triangulum-galaxy': 'Галактика Триъгълник',
  'omega-centauri': 'Омега Центавър',
  '47-tucanae': '47 Тукан',
  'lagoon-nebula': 'Мъглявината Лагуна',
  'horsehead-nebula': 'Мъглявината Конска глава',
  'carina-nebula': 'Мъглявината Карина',
  'pillars-of-creation': 'Стълбовете на Сътворението',
  'sombrero-galaxy': 'Галактика Сомбреро',
  'ngc-253': 'Галактика Скулптор',
  'large-magellanic-cloud': 'Голям Магеланов облак',
  'small-magellanic-cloud': 'Малък Магеланов облак',
  'sagittarius-a': 'Sagittarius A*',
  'm63': 'M63 Слънчогледова галактика',
  'messier-13': 'Купът на Херкулес',
  'pleiades': 'Плеяди',
  // Belt aliases (AsteroidBelt.tsx uses different forms)
  'asteroid-belt': 'Астероиден пояс',
  'kuiper-belt': 'Пояс на Кайпер',
  // Category overview pages
  'solar-system-overview': 'Слънчева система',
  'milky-way': 'Млечен път',
  'constellations-overview': 'ЗВЕЗДНО НЕБЕ',
  // Other problematic extractions
  'wormhole': 'Червейна дупка',
  'hyperion': 'Хиперион',
  'iapetus': 'Япет',
  'nix': 'Никс',
  'miranda': 'Миранда',
  'globular-cluster': 'Кълбовиден звезден куп',
  'soho': 'СОХО',
  'cosmic-web': 'Космическа мрежа',
  'carrington-event': 'Събитието Карингтън',
  'geomagnetic-storm': 'Геомагнитна буря',
  'chelyabinsk-meteor': 'Челябинският метеор',
  'solstice': 'Слънцестоене',
  'io': 'Йо',
  'sunspot': 'Слънчево петно',
  'cassini': 'Касини',
  'curiosity': 'Кюриосити',
  'gaia-spacecraft': 'Гая',
  'tess': 'ТЕСС',
  'fermi': 'Ферми',
  'hubble': 'Хъбъл',
  'iss': 'МКС',
  'james-webb': 'Джеймс Уеб',
  'parker-solar-probe': 'Паркър',
  'new-horizons': 'Ню Хорайзънс',
  'juno': 'Джуно',
  'perseverance': 'Пърсивиърънс',
  'kepler': 'Кеплер',
  'chandra': 'Чандра',
  'magellan': 'Магелан',
  'voyager-1': 'Вояджър 1',
  'voyager-2': 'Вояджър 2',
  'orbital-resonance': 'Орбитален резонанс',
  'lagrange-points': 'Точки на Лагранж',
};

/**
 * Extract BG name from entry intro text.
 * Takes text before first copula (" е ", " са ") or parenthesis.
 */
function extractBgName(entry, key) {
  if (MANUAL_NAMES[key]) return MANUAL_NAMES[key];

  const text = entry.intro || entry.description || '';
  if (!text) return key;

  // Find natural break points
  const breaks = [
    { pattern: / е /, offset: 0 },
    { pattern: / са /, offset: 0 },
    { pattern: / — /, offset: 0 },
    { pattern: / – /, offset: 0 },
    { pattern: / \(/, offset: 0 },
    { pattern: / представлява/, offset: 0 },
    { pattern: / възниква/, offset: 0 },
    { pattern: / включва/, offset: 0 },
    { pattern: / описва/, offset: 0 },
  ];

  let cutoff = Math.min(text.length, 50);
  for (const { pattern } of breaks) {
    const m = text.search(pattern);
    if (m > 2 && m < cutoff) cutoff = m;
  }

  let name = text.substring(0, cutoff).trim();
  // Clean trailing punctuation and articles
  name = name.replace(/[,.:;]$/, '').trim();
  // Remove leading quotes
  name = name.replace(/^[„"«»"]/g, '').replace(/[""»]$/g, '').trim();

  // If result is too long, it's probably a sentence — flag for review
  if (name.length > 40) {
    console.warn(`  ⚠ LONG NAME [${key}]: "${name}" — needs manual override`);
    // Fallback: try first comma-separated part
    const comma = name.indexOf(',');
    if (comma > 3 && comma < 35) {
      name = name.substring(0, comma).trim();
    }
  }

  return name || key;
}

// Process all entries + track categories
const mapping = {};
const categories = {}; // category → [key1, key2, ...]
let total = 0;
let manualCount = 0;
let autoCount = 0;

const sources = [
  ['cosmic-objects', co],
  ['cosmic-extras', ce],
];

for (const [, data] of sources) {
  for (const [cat, items] of Object.entries(data)) {
    if (cat === '_meta' || typeof items !== 'object') continue;
    categories[cat] = [];
    for (const [key, entry] of Object.entries(items)) {
      const bgName = extractBgName(entry, key);
      mapping[key] = bgName;
      categories[cat].push(key);
      total++;
      if (MANUAL_NAMES[key]) manualCount++;
      else autoCount++;
    }
  }
}

// Add deepSky entries from cosmic-objects.json (merged DSO+Messier)
if (co.deepSky) {
  categories.deepSky = [];
  for (const [key, entry] of Object.entries(co.deepSky)) {
    const bgName = extractBgName(entry, key);
    mapping[key] = bgName;
    categories.deepSky.push(key);
    total++;
    if (MANUAL_NAMES[key]) manualCount++;
    else autoCount++;
  }
}

// Add educational concepts
const edu = JSON.parse(readFileSync('public/data/educational-content.json', 'utf8'));
if (edu.concepts) {
  categories.concepts = [];
  for (const [key, entry] of Object.entries(edu.concepts)) {
    const bgName = extractBgName(entry, key);
    mapping[key] = bgName;
    categories.concepts.push(key);
    total++;
    if (MANUAL_NAMES[key]) manualCount++;
    else autoCount++;
  }
}

// Generate TypeScript file
const lines = [
  '/**',
  ' * Auto-generated by scripts/build-cosmic-names.mjs',
  ' * Maps cosmic-objects/cosmic-extras JSON keys to Bulgarian display names.',
  ' * Re-run: node scripts/build-cosmic-names.mjs',
  ' */',
  '',
  '/** cosmic key → Bulgarian display name */',
  'export const COSMIC_KEY_TO_BG: Record<string, string> = {',
];

const sorted = Object.entries(mapping).sort((a, b) => a[0].localeCompare(b[0]));
for (const [key, name] of sorted) {
  lines.push(`  '${key}': '${name.replace(/'/g, "\\'")}',`);
}

lines.push('};');
lines.push('');
lines.push('/** Reverse lookup: Bulgarian name → cosmic key */');
lines.push('export const BG_TO_COSMIC_KEY: Record<string, string> = {};');
lines.push('for (const [key, bg] of Object.entries(COSMIC_KEY_TO_BG)) {');
lines.push('  BG_TO_COSMIC_KEY[bg] = key;');
lines.push('}');
lines.push('');

// Category BG labels for SpaceTree grouping
const CAT_LABELS = {
  asteroids: 'Астероиди',
  comets: 'Комети',
  beltsAndRegions: 'Пояси и региони',
  meteors: 'Метеори',
  darkUniverse: 'Тъмна Вселена',
  phenomena: 'Феномени',
  structures: 'Космически структури',
  spacecraft: 'Летателни апарати',
  dwarfPlanets: 'Джуджести планети',
  moons: 'Луни',
  starTypes: 'Типове звезди',
  galaxyTypes: 'Типове галактики',
  nebulaeAndClusters: 'Мъглявини и купове',
  solarActivity: 'Слънчева активност',
  orbitalMechanics: 'Орбитална механика',
  theoretical: 'Теоретична физика',
  earthAstronomy: 'Наблюдателна астрономия',
  hazards: 'Космически опасности',
  deepSky: 'Дълбок космос',
  concepts: 'Концепции',
};

lines.push('/** Category structure: category id → list of cosmic keys */');
lines.push('export const COSMIC_CATEGORIES: { id: string; labelBg: string; keys: string[] }[] = [');
for (const [cat, keys] of Object.entries(categories)) {
  if (cat === 'spacecraft' || cat === 'moons' || cat === 'deepSky') continue; // handled separately
  const label = CAT_LABELS[cat] ?? cat;
  lines.push(`  { id: '${cat}', labelBg: '${label}', keys: ${JSON.stringify(keys)} },`);
}
lines.push('];');
lines.push('');

writeFileSync('src/data/cosmicNamesBg.ts', lines.join('\n'));

console.log(`\nGenerated src/data/cosmicNamesBg.ts`);
console.log(`  Total: ${total} entries`);
console.log(`  Manual overrides: ${manualCount}`);
console.log(`  Auto-extracted: ${autoCount}`);
