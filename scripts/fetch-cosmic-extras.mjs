#!/usr/bin/env node
// Fetches MORE cosmic phenomena, geological features, star types, theoretical physics.
// Complements cosmic-objects.json with everything else cool in space.
//
// Usage: node scripts/fetch-cosmic-extras.mjs
// Output: public/data/cosmic-extras.json

import { writeFileSync } from 'fs';

const OUTPUT_PATH = 'public/data/cosmic-extras.json';
const DELAY_MS = 200;
const USER_AGENT = 'MilkyWayExplorer/1.0 (educational project)';

const OBJECTS = {
  // === ПЛАНЕТНИ ПРЪСТЕНИ ===
  rings: {
    'saturn-rings': { wiki: 'Rings_of_Saturn', wikiBg: 'Пръстени_на_Сатурн' },
    'jupiter-rings': { wiki: 'Rings_of_Jupiter' },
    'uranus-rings': { wiki: 'Rings_of_Uranus' },
    'neptune-rings': { wiki: 'Rings_of_Neptune' },
  },

  // === ГЕОЛОГИЯ НА ПЛАНЕТИ ===
  geology: {
    'olympus-mons': { wiki: 'Olympus_Mons', wikiBg: 'Олимп_(Марс)' },
    'valles-marineris': { wiki: 'Valles_Marineris' },
    'great-red-spot': { wiki: 'Great_Red_Spot', wikiBg: 'Голямо_червено_петно' },
    'great-dark-spot': { wiki: 'Great_Dark_Spot' },
    'titans-lakes': { wiki: 'Lakes_of_Titan' },
    'europas-ocean': { wiki: 'Europa_(moon)#Subsurface_ocean' },
    'io-volcanism': { wiki: 'Volcanism_on_Io' },
    'mars-water': { wiki: 'Water_on_Mars' },
  },

  // === ВИДОВЕ ЗВЕЗДИ ===
  starTypes: {
    'brown-dwarf': { wiki: 'Brown_dwarf', wikiBg: 'Кафяво_джудже' },
    'wolf-rayet': { wiki: 'Wolf–Rayet_star' },
    'cepheid-variable': { wiki: 'Cepheid_variable' },
    'binary-star': { wiki: 'Binary_star', wikiBg: 'Двойна_звезда' },
    'variable-star': { wiki: 'Variable_star', wikiBg: 'Променлива_звезда' },
    't-tauri': { wiki: 'T_Tauri_star' },
    hypergiant: { wiki: 'Hypergiant', wikiBg: 'Хипергигант' },
    'uy-scuti': { wiki: 'UY_Scuti' },
    'stephenson-2-18': { wiki: 'Stephenson_2-18' },
    'protostar': { wiki: 'Protostar', wikiBg: 'Протозвезда' },
  },

  // === ВИДОВЕ ГАЛАКТИКИ ===
  galaxyTypes: {
    'spiral-galaxy': { wiki: 'Spiral_galaxy', wikiBg: 'Спирална_галактика' },
    'elliptical-galaxy': { wiki: 'Elliptical_galaxy', wikiBg: 'Елиптична_галактика' },
    'irregular-galaxy': { wiki: 'Irregular_galaxy' },
    'dwarf-galaxy': { wiki: 'Dwarf_galaxy' },
    'active-galactic-nucleus': { wiki: 'Active_galactic_nucleus' },
    blazar: { wiki: 'Blazar' },
    'seyfert-galaxy': { wiki: 'Seyfert_galaxy' },
    'starburst-galaxy': { wiki: 'Starburst_galaxy' },
  },

  // === МЪГЛЯВИНИ И КУПОВЕ ===
  nebulaeAndClusters: {
    'emission-nebula': { wiki: 'Emission_nebula' },
    'reflection-nebula': { wiki: 'Reflection_nebula' },
    'dark-nebula': { wiki: 'Dark_nebula' },
    'protoplanetary-disk': { wiki: 'Protoplanetary_disk' },
    'open-cluster': { wiki: 'Open_cluster', wikiBg: 'Разсеян_звезден_куп' },
    'globular-cluster': { wiki: 'Globular_cluster', wikiBg: 'Кълбовиден_звезден_куп' },
    'stellar-nursery': { wiki: 'Star-forming_region' },
    'interstellar-medium': { wiki: 'Interstellar_medium' },
    'cosmic-dust': { wiki: 'Cosmic_dust' },
  },

  // === СЛЪНЧЕВА АКТИВНОСТ ===
  solarActivity: {
    sunspot: { wiki: 'Sunspot', wikiBg: 'Слънчево_петно' },
    'solar-cycle': { wiki: 'Solar_cycle', wikiBg: 'Слънчев_цикъл' },
    'solar-prominence': { wiki: 'Solar_prominence' },
    'coronal-hole': { wiki: 'Coronal_hole' },
    'geomagnetic-storm': { wiki: 'Geomagnetic_storm', wikiBg: 'Геомагнитна_буря' },
    magnetosphere: { wiki: 'Magnetosphere', wikiBg: 'Магнитосфера' },
    'van-allen-belts': { wiki: 'Van_Allen_radiation_belt' },
    'carrington-event': { wiki: 'Carrington_Event' },
  },

  // === ОРБИТАЛНА МЕХАНИКА ===
  orbitalMechanics: {
    'lagrange-points': { wiki: 'Lagrange_point', wikiBg: 'Точки_на_Лагранж' },
    'roche-limit': { wiki: 'Roche_limit' },
    'tidal-locking': { wiki: 'Tidal_locking' },
    'tidal-force': { wiki: 'Tidal_force' },
    precession: { wiki: 'Axial_precession', wikiBg: 'Прецесия' },
    'orbital-resonance': { wiki: 'Orbital_resonance' },
    'hohmann-transfer': { wiki: 'Hohmann_transfer_orbit' },
    'gravity-assist': { wiki: 'Gravity_assist' },
  },

  // === ТЕОРЕТИЧНА ФИЗИКА / ЕКЗОТИКА ===
  theoretical: {
    wormhole: { wiki: 'Wormhole', wikiBg: 'Червейна_дупка' },
    'event-horizon': { wiki: 'Event_horizon' },
    spaghettification: { wiki: 'Spaghettification' },
    'hawking-radiation': { wiki: 'Hawking_radiation' },
    antimatter: { wiki: 'Antimatter', wikiBg: 'Антиматерия' },
    'gravitational-lensing': { wiki: 'Gravitational_lens' },
    'einstein-ring': { wiki: 'Einstein_ring' },
    'time-dilation': { wiki: 'Time_dilation' },
    'rogue-planet': { wiki: 'Rogue_planet' },
    exomoon: { wiki: 'Exomoon' },
  },

  // === ЗЕМНИ АСТРОНОМИЧЕСКИ ЯВЛЕНИЯ ===
  earthAstronomy: {
    'zodiacal-light': { wiki: 'Zodiacal_light' },
    gegenschein: { wiki: 'Gegenschein' },
    'midnight-sun': { wiki: 'Midnight_sun' },
    'solstice': { wiki: 'Solstice', wikiBg: 'Слънцестоене' },
    'equinox': { wiki: 'Equinox', wikiBg: 'Равноденствие' },
    'light-pollution': { wiki: 'Light_pollution' },
    'celestial-sphere': { wiki: 'Celestial_sphere', wikiBg: 'Небесна_сфера' },
    'ecliptic': { wiki: 'Ecliptic', wikiBg: 'Еклиптика' },
  },

  // === КОСМИЧЕСКИ БОКЛУК И ОПАСНОСТИ ===
  hazards: {
    'space-debris': { wiki: 'Space_debris' },
    'kessler-syndrome': { wiki: 'Kessler_syndrome' },
    'near-earth-object': { wiki: 'Near-Earth_object' },
    'potentially-hazardous': { wiki: 'Potentially_hazardous_object' },
    'impact-event': { wiki: 'Impact_event' },
    'chicxulub': { wiki: 'Chicxulub_crater' },
    'tunguska': { wiki: 'Tunguska_event' },
  },
};

// ---------------------------------------------------------------------------
// Fetch helpers (identical to cosmic-objects)
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWikiArticle(title, lang = 'en') {
  const baseUrl = `https://${lang}.wikipedia.org`;
  try {
    const summaryRes = await fetch(
      `${baseUrl}/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      { headers: { 'User-Agent': USER_AGENT } },
    );
    if (!summaryRes.ok) return null;
    const summary = await summaryRes.json();
    if (summary.type !== 'standard') return null;
    const resolvedTitle = summary.title;
    await sleep(DELAY_MS);
    const extractRes = await fetch(
      `${baseUrl}/w/api.php?action=query&format=json&titles=${encodeURIComponent(resolvedTitle)}&prop=extracts&explaintext=true`,
      { headers: { 'User-Agent': USER_AGENT } },
    );
    if (!extractRes.ok) return null;
    const extractData = await extractRes.json();
    const pages = extractData.query.pages;
    const pageId = Object.keys(pages)[0];
    if (pageId === '-1') return null;
    const extract = pages[pageId].extract || '';
    if (extract.length < 100) return null;
    return { extract, description: summary.description || '', thumbnail: summary.thumbnail?.source || null };
  } catch { return null; }
}

function parseSections(text) {
  const parts = text.split(/\n{2,}(?===+ )/);
  const sections = {};
  for (const part of parts) {
    const m = part.match(/^=+\s*(.+?)\s*=+/);
    if (m) { const c = part.replace(/^=+\s*.+?\s*=+\n*/, '').trim(); if (c.length > 50) sections[m[1].toLowerCase()] = c; }
    else if (!sections['_intro']) sections['_intro'] = part.trim();
  }
  return sections;
}

const SECTION_PATTERNS = {
  mythology: ['mythology','myth','cultural','in culture','naming','etymology','в митологията','митология','в културата','древните цивилизации'],
  discovery: ['discovery','observation','history','exploration','mission','откритие','наблюдение','история','изследване','мисии'],
  characteristics: ['characteristics','physical','properties','composition','structure','orbit','atmosphere','surface','formation','origin','характеристики','състав','атмосфера','орбита','структура'],
  science: ['physics','mechanism','cause','theory','evidence','detection','measurement','types','classification','effects','физика','механизъм','теория','видове'],
  observation: ['visibility','naked eye','observing','наблюдение','видимост'],
};

function extractContent(sections) {
  const result = {};
  if (sections['_intro']) result.intro = sections['_intro'];
  for (const [cat, patterns] of Object.entries(SECTION_PATTERNS)) {
    for (const [title, content] of Object.entries(sections)) {
      if (title === '_intro') continue;
      if (patterns.some(p => title.includes(p) || p.includes(title))) {
        result[cat] = result[cat] ? result[cat] + '\n\n' + content : content;
      }
    }
  }
  return result;
}

function truncate(text, max = 2000) {
  if (text.length <= max) return text;
  const cut = text.substring(0, max);
  const ls = cut.lastIndexOf('. ');
  return ls > max * 0.5 ? cut.substring(0, ls + 1) : cut + '…';
}

async function processObject(id, config) {
  let data = null, lang = 'bg';
  if (config.wikiBg) { data = await fetchWikiArticle(config.wikiBg, 'bg'); if (data) console.log(`  ✓ ${id} (bg)`); await sleep(DELAY_MS); }
  if (!data) { lang = 'en'; data = await fetchWikiArticle(config.wiki, 'en'); if (data) console.log(`  ✓ ${id} (en)`); else { console.log(`  ✗ ${id}`); return null; } }
  await sleep(DELAY_MS);
  const content = extractContent(parseSections(data.extract));
  const truncated = {};
  for (const [k, v] of Object.entries(content)) truncated[k] = truncate(v, k === 'intro' ? 3000 : 2000);
  return { id, lang, description: data.description, thumbnail: data.thumbnail, ...truncated };
}

async function main() {
  console.log('=== Cosmic Extras Fetcher ===\n');
  const result = { _meta: { generatedAt: new Date().toISOString(), sources: ['Wikipedia (bg)', 'Wikipedia (en)'], totalObjects: 0 } };

  for (const [category, objects] of Object.entries(OBJECTS)) {
    console.log(`\n🚀 ${category}:`);
    result[category] = {};
    for (const [id, config] of Object.entries(objects)) {
      const data = await processObject(id, config);
      if (data) result[category][id] = data;
    }
  }

  result._meta.totalObjects = Object.values(result)
    .filter(v => typeof v === 'object' && v !== null && !('generatedAt' in v))
    .reduce((sum, cat) => sum + Object.keys(cat).length, 0);

  writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2));
  const sizeKB = Math.round(Buffer.byteLength(JSON.stringify(result)) / 1024);

  console.log('\n=== Done ===');
  console.log(`Total objects: ${result._meta.totalObjects}`);
  for (const [cat, objects] of Object.entries(result)) {
    if (cat === '_meta') continue;
    const count = Object.keys(objects).length;
    if (count > 0) {
      const bgCount = Object.values(objects).filter(o => o.lang === 'bg').length;
      console.log(`  ${cat}: ${count} (${bgCount} bg, ${count - bgCount} en)`);
    }
  }
  console.log(`Output: ${OUTPUT_PATH} (${sizeKB} KB)`);
}

main().catch(err => { console.error('Fatal error:', err); process.exit(1); });
