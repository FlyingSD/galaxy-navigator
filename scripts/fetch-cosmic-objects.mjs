#!/usr/bin/env node
// Fetches educational content for cosmic objects beyond stars/planets.
// Asteroids, comets, meteor showers, dark matter, cosmic phenomena, space structures.
//
// Usage: node scripts/fetch-cosmic-objects.mjs
// Output: public/data/cosmic-objects.json

import { writeFileSync } from 'fs';

const OUTPUT_PATH = 'public/data/cosmic-objects.json';
const DELAY_MS = 200;
const USER_AGENT = 'MilkyWayExplorer/1.0 (educational project)';

// ---------------------------------------------------------------------------
// Objects to fetch
// ---------------------------------------------------------------------------

const OBJECTS = {
  // === АСТЕРОИДИ ===
  asteroids: {
    ceres: { wiki: 'Ceres_(dwarf_planet)', wikiBg: 'Церес_(джудже_планета)' },
    vesta: { wiki: 'Vesta_(asteroid)', wikiBg: 'Веста_(астероид)' },
    pallas: { wiki: '2_Pallas', wikiBg: 'Палада_(астероид)' },
    eros: { wiki: '433_Eros' },
    bennu: { wiki: '101955_Bennu' },
    ryugu: { wiki: '162173_Ryugu' },
    psyche: { wiki: '16_Psyche' },
    itokawa: { wiki: '25143_Itokawa' },
    apophis: { wiki: '99942_Apophis' },
    oumuamua: { wiki: '%CA%BBOumuamua' },
  },

  // === КОМЕТИ ===
  comets: {
    halley: { wiki: "Halley's_Comet", wikiBg: 'Халеева_комета' },
    'hale-bopp': { wiki: 'Comet_Hale–Bopp' },
    neowise: { wiki: 'C/2020_F3_(NEOWISE)' },
    'churyumov-gerasimenko': { wiki: '67P/Churyumov–Gerasimenko' },
    'shoemaker-levy-9': { wiki: 'Comet_Shoemaker–Levy_9' },
    encke: { wiki: "Comet_Encke" },
    'borisov': { wiki: '2I/Borisov' },
    'mcnaught': { wiki: 'C/2006_P1_(McNaught)' },
  },

  // === ПОЯСИ И РЕГИОНИ ===
  beltsAndRegions: {
    'asteroid-belt': { wiki: 'Asteroid_belt', wikiBg: 'Астероиден_пояс' },
    'kuiper-belt': { wiki: 'Kuiper_belt', wikiBg: 'Пояс_на_Кайпер' },
    'oort-cloud': { wiki: 'Oort_cloud', wikiBg: 'Облак_на_Оорт' },
    'scattered-disc': { wiki: 'Scattered_disc' },
    'heliosphere': { wiki: 'Heliosphere', wikiBg: 'Хелиосфера' },
    'heliopause': { wiki: 'Heliopause' },
  },

  // === МЕТЕОРИ И ПОТОЦИ ===
  meteors: {
    'meteor-shower': { wiki: 'Meteor_shower', wikiBg: 'Метеорен_поток' },
    perseids: { wiki: 'Perseids', wikiBg: 'Персеиди' },
    leonids: { wiki: 'Leonids', wikiBg: 'Леониди' },
    geminids: { wiki: 'Geminids' },
    'eta-aquariids': { wiki: 'Eta_Aquariids' },
    orionids: { wiki: 'Orionids' },
    meteorite: { wiki: 'Meteorite', wikiBg: 'Метеорит' },
    bolide: { wiki: 'Bolide' },
    'chelyabinsk-meteor': { wiki: 'Chelyabinsk_meteor' },
  },

  // === ТЪМНА МАТЕРИЯ И ЕНЕРГИЯ ===
  darkUniverse: {
    'dark-matter': { wiki: 'Dark_matter', wikiBg: 'Тъмна_материя' },
    'dark-energy': { wiki: 'Dark_energy', wikiBg: 'Тъмна_енергия' },
    'cosmic-microwave-background': { wiki: 'Cosmic_microwave_background' },
    'big-bang': { wiki: 'Big_Bang', wikiBg: 'Голям_взрив' },
    'cosmic-inflation': { wiki: 'Inflation_(cosmology)' },
  },

  // === КОСМИЧЕСКИ ЯВЛЕНИЯ ===
  phenomena: {
    'solar-wind': { wiki: 'Solar_wind', wikiBg: 'Слънчев_вятър' },
    aurora: { wiki: 'Aurora', wikiBg: 'Полярно_сияние' },
    'solar-flare': { wiki: 'Solar_flare', wikiBg: 'Слънчево_изригване' },
    'coronal-mass-ejection': { wiki: 'Coronal_mass_ejection' },
    'cosmic-ray': { wiki: 'Cosmic_ray', wikiBg: 'Космически_лъчи' },
    'gamma-ray-burst': { wiki: 'Gamma-ray_burst' },
    'gravitational-wave': { wiki: 'Gravitational_wave', wikiBg: 'Гравитационна_вълна' },
    magnetar: { wiki: 'Magnetar', wikiBg: 'Магнетар' },
    pulsar: { wiki: 'Pulsar', wikiBg: 'Пулсар' },
    quasar: { wiki: 'Quasar', wikiBg: 'Квазар' },
    'solar-eclipse': { wiki: 'Solar_eclipse', wikiBg: 'Слънчево_затъмнение' },
    'lunar-eclipse': { wiki: 'Lunar_eclipse', wikiBg: 'Лунно_затъмнение' },
    'planetary-nebula': { wiki: 'Planetary_nebula', wikiBg: 'Планетарна_мъглявина' },
    'supernova-remnant': { wiki: 'Supernova_remnant' },
  },

  // === КОСМИЧЕСКИ СТРУКТУРИ ===
  structures: {
    'local-group': { wiki: 'Local_Group', wikiBg: 'Местна_група' },
    'virgo-supercluster': { wiki: 'Virgo_Supercluster' },
    laniakea: { wiki: 'Laniakea_Supercluster' },
    'great-attractor': { wiki: 'Great_Attractor' },
    'cosmic-web': { wiki: 'Observable_universe#Large-scale_structure' },
    'bootes-void': { wiki: 'Boötes_void' },
    'galaxy-filament': { wiki: 'Galaxy_filament' },
  },

  // === КОСМИЧЕСКИ АПАРАТИ ===
  spacecraft: {
    'voyager-1': { wiki: 'Voyager_1', wikiBg: 'Вояджър_1' },
    'voyager-2': { wiki: 'Voyager_2', wikiBg: 'Вояджър_2' },
    'james-webb': { wiki: 'James_Webb_Space_Telescope' },
    hubble: { wiki: 'Hubble_Space_Telescope', wikiBg: 'Хъбъл_(телескоп)' },
    iss: { wiki: 'International_Space_Station', wikiBg: 'Международна_космическа_станция' },
    'parker-solar-probe': { wiki: 'Parker_Solar_Probe' },
    'new-horizons': { wiki: 'New_Horizons' },
    cassini: { wiki: 'Cassini–Huygens' },
    juno: { wiki: 'Juno_(spacecraft)' },
    curiosity: { wiki: 'Curiosity_(rover)' },
    perseverance: { wiki: 'Perseverance_(rover)' },
    'gaia-spacecraft': { wiki: 'Gaia_(spacecraft)' },
    kepler: { wiki: 'Kepler_space_telescope' },
    // Added — spacecraft with 3D models but missing data
    mir: { wiki: 'Mir', wikiBg: 'Мир_(орбитална_станция)' },
    skylab: { wiki: 'Skylab', wikiBg: 'Скайлаб' },
    'space-shuttle': { wiki: 'Space_Shuttle' },
    gemini: { wiki: 'Project_Gemini' },
    'freedom-7': { wiki: 'Mercury-Redstone_3' },
    'friendship-7': { wiki: 'Mercury-Atlas_6' },
    'saturn-v': { wiki: 'Saturn_V' },
    'apollo-lunar-module': { wiki: 'Apollo_Lunar_Module' },
    wind: { wiki: 'Wind_(spacecraft)' },
    ingenuity: { wiki: 'Ingenuity_(helicopter)' },
    opportunity: { wiki: 'Opportunity_(rover)' },
    'apollo-soyuz': { wiki: 'Apollo–Soyuz' },
    'deep-impact': { wiki: 'Deep_Impact_(spacecraft)' },
    rosetta: { wiki: 'Rosetta_(spacecraft)' },
    'deep-space-1': { wiki: 'Deep_Space_1' },
  },

  // === ДЖУДЖЕШКИ ПЛАНЕТИ ===
  dwarfPlanets: {
    pluto: { wiki: 'Pluto', wikiBg: 'Плутон_(джудже_планета)' },
    eris: { wiki: 'Eris_(dwarf_planet)' },
    makemake: { wiki: 'Makemake' },
    haumea: { wiki: 'Haumea' },
    sedna: { wiki: '90377_Sedna' },
  },

  // === ИЗВЕСТНИ СПЪТНИЦИ ===
  moons: {
    io: { wiki: 'Io_(moon)', wikiBg: 'Йо_(спътник)' },
    europa: { wiki: 'Europa_(moon)', wikiBg: 'Европа_(спътник)' },
    ganymede: { wiki: 'Ganymede_(moon)', wikiBg: 'Ганимед_(спътник)' },
    titan: { wiki: 'Titan_(moon)', wikiBg: 'Титан_(спътник)' },
    enceladus: { wiki: 'Enceladus', wikiBg: 'Енцелад' },
    triton: { wiki: 'Triton_(moon)', wikiBg: 'Тритон_(спътник)' },
    charon: { wiki: 'Charon_(moon)' },
    phobos: { wiki: 'Phobos_(moon)', wikiBg: 'Фобос_(спътник)' },
    deimos: { wiki: 'Deimos_(moon)', wikiBg: 'Деймос_(спътник)' },
  },
};

// ---------------------------------------------------------------------------
// Section patterns (same as educational-content)
// ---------------------------------------------------------------------------

const SECTION_PATTERNS = {
  mythology: [
    'mythology', 'myth', 'history and mythology', 'cultural',
    'in culture', 'cultural significance', 'naming', 'etymology',
    'в митологията', 'митология', 'име', 'етимология',
    'древните цивилизации', 'в киното и фантастиката', 'в културата',
  ],
  discovery: [
    'discovery', 'observation', 'observations', 'detection', 'history',
    'exploration', 'mission', 'missions',
    'откритие', 'наблюдение', 'история', 'изследване', 'мисии',
  ],
  characteristics: [
    'characteristics', 'physical characteristics', 'properties',
    'composition', 'structure', 'orbit', 'atmosphere', 'surface',
    'formation', 'origin',
    'характеристики', 'физически характеристики', 'състав',
    'атмосфера', 'орбита', 'повърхност', 'структура',
  ],
  science: [
    'physics', 'mechanism', 'cause', 'theory', 'evidence',
    'detection', 'measurement', 'classification', 'types',
    'физика', 'механизъм', 'теория', 'видове',
  ],
  observation: [
    'visibility', 'naked eye', 'observing', 'how to',
    'наблюдение', 'видимост',
  ],
};

// ---------------------------------------------------------------------------
// Fetch helpers (same as educational-content)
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

    return {
      extract,
      description: summary.description || '',
      thumbnail: summary.thumbnail?.source || null,
    };
  } catch {
    return null;
  }
}

function parseSections(text) {
  const parts = text.split(/\n{2,}(?===+ )/);
  const sections = {};
  for (const part of parts) {
    const headerMatch = part.match(/^=+\s*(.+?)\s*=+/);
    if (headerMatch) {
      const title = headerMatch[1].toLowerCase();
      const content = part.replace(/^=+\s*.+?\s*=+\n*/, '').trim();
      if (content.length > 50) sections[title] = content;
    } else if (!sections['_intro']) {
      sections['_intro'] = part.trim();
    }
  }
  return sections;
}

function extractRelevantContent(sections) {
  const result = {};
  if (sections['_intro']) result.intro = sections['_intro'];

  for (const [category, patterns] of Object.entries(SECTION_PATTERNS)) {
    for (const [sectionTitle, content] of Object.entries(sections)) {
      if (sectionTitle === '_intro') continue;
      const titleLower = sectionTitle.toLowerCase();
      const matched = patterns.some(
        (p) => titleLower.includes(p) || p.includes(titleLower),
      );
      if (matched) {
        result[category] = result[category]
          ? result[category] + '\n\n' + content
          : content;
      }
    }
  }
  return result;
}

function truncate(text, maxChars = 2000) {
  if (text.length <= maxChars) return text;
  const cut = text.substring(0, maxChars);
  const lastSentence = cut.lastIndexOf('. ');
  return lastSentence > maxChars * 0.5 ? cut.substring(0, lastSentence + 1) : cut + '…';
}

async function processObject(id, config) {
  let data = null;
  let lang = 'bg';

  if (config.wikiBg) {
    data = await fetchWikiArticle(config.wikiBg, 'bg');
    if (data) console.log(`  ✓ ${id} (bg)`);
    await sleep(DELAY_MS);
  }

  if (!data) {
    lang = 'en';
    data = await fetchWikiArticle(config.wiki, 'en');
    if (data) console.log(`  ✓ ${id} (en)`);
    else {
      console.log(`  ✗ ${id}`);
      return null;
    }
  }

  await sleep(DELAY_MS);

  const sections = parseSections(data.extract);
  const content = extractRelevantContent(sections);

  const truncated = {};
  for (const [key, value] of Object.entries(content)) {
    truncated[key] = truncate(value, key === 'intro' ? 3000 : 2000);
  }

  return { id, lang, description: data.description, thumbnail: data.thumbnail, ...truncated };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('=== Cosmic Objects Fetcher ===\n');

  const result = {
    _meta: {
      generatedAt: new Date().toISOString(),
      sources: ['Wikipedia (bg)', 'Wikipedia (en)'],
      totalObjects: 0,
    },
  };

  for (const [category, objects] of Object.entries(OBJECTS)) {
    console.log(`\n🌌 ${category}:`);
    result[category] = {};
    for (const [id, config] of Object.entries(objects)) {
      const data = await processObject(id, config);
      if (data) result[category][id] = data;
    }
  }

  result._meta.totalObjects = Object.values(result)
    .filter((v) => typeof v === 'object' && v !== null && !('generatedAt' in v))
    .reduce((sum, cat) => sum + Object.keys(cat).length, 0);

  writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2));
  const sizeKB = Math.round(Buffer.byteLength(JSON.stringify(result)) / 1024);

  console.log('\n=== Done ===');
  console.log(`Total objects: ${result._meta.totalObjects}`);
  for (const [cat, objects] of Object.entries(result)) {
    if (cat === '_meta') continue;
    const count = Object.keys(objects).length;
    if (count > 0) {
      const bgCount = Object.values(objects).filter((o) => o.lang === 'bg').length;
      console.log(`  ${cat}: ${count} (${bgCount} bg, ${count - bgCount} en)`);
    }
  }
  console.log(`Output: ${OUTPUT_PATH} (${sizeKB} KB)`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
