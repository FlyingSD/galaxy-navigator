#!/usr/bin/env node
// Fetches educational content from Wikipedia (bg + en) for astronomical objects.
// Extracts intro, mythology, discovery, and other sections.
// Also fetches Stellarium sky culture mythology for constellations.
//
// Usage: node scripts/fetch-educational-content.mjs
// Output: public/data/educational-content.json
//
// Sources:
//   - Wikipedia REST API (bg.wikipedia.org, en.wikipedia.org)
//   - Stellarium Sky Cultures (GitHub)

import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const OUTPUT_PATH = 'public/data/educational-content.json';
const DELAY_MS = 200; // polite delay between requests
const USER_AGENT = 'MilkyWayExplorer/1.0 (educational project)';

// ---------------------------------------------------------------------------
// Objects to fetch — mapped to Wikipedia article titles
// ---------------------------------------------------------------------------

/** @type {Record<string, {wiki: string, wikiBg?: string, type: string}>} */
const SOLAR_SYSTEM = {
  sun: { wiki: 'Sun', wikiBg: 'Слънце', type: 'star' },
  mercury: { wiki: 'Mercury_(planet)', wikiBg: 'Меркурий_(планета)', type: 'planet' },
  venus: { wiki: 'Venus', wikiBg: 'Венера_(планета)', type: 'planet' },
  earth: { wiki: 'Earth', wikiBg: 'Земя', type: 'planet' },
  moon: { wiki: 'Moon', wikiBg: 'Луна', type: 'moon' },
  mars: { wiki: 'Mars', wikiBg: 'Марс_(планета)', type: 'planet' },
  jupiter: { wiki: 'Jupiter', wikiBg: 'Юпитер_(планета)', type: 'planet' },
  saturn: { wiki: 'Saturn', wikiBg: 'Сатурн_(планета)', type: 'planet' },
  uranus: { wiki: 'Uranus', wikiBg: 'Уран_(планета)', type: 'planet' },
  neptune: { wiki: 'Neptune', wikiBg: 'Нептун_(планета)', type: 'planet' },
};

/** @type {Record<string, {wiki: string, wikiBg?: string}>} */
const CONSTELLATIONS = {
  Ari: { wiki: 'Aries_(constellation)', wikiBg: 'Овен_(съзвездие)' },
  Tau: { wiki: 'Taurus_(constellation)', wikiBg: 'Телец_(съзвездие)' },
  Gem: { wiki: 'Gemini_(constellation)', wikiBg: 'Близнаци_(съзвездие)' },
  Cnc: { wiki: 'Cancer_(constellation)', wikiBg: 'Рак_(съзвездие)' },
  Leo: { wiki: 'Leo_(constellation)', wikiBg: 'Лъв_(съзвездие)' },
  Vir: { wiki: 'Virgo_(constellation)', wikiBg: 'Дева_(съзвездие)' },
  Lib: { wiki: 'Libra_(constellation)', wikiBg: 'Везни_(съзвездие)' },
  Sco: { wiki: 'Scorpius', wikiBg: 'Скорпион_(съзвездие)' },
  Sgr: { wiki: 'Sagittarius_(constellation)', wikiBg: 'Стрелец_(съзвездие)' },
  Cap: { wiki: 'Capricornus', wikiBg: 'Козирог_(съзвездие)' },
  Aqr: { wiki: 'Aquarius_(constellation)', wikiBg: 'Водолей_(съзвездие)' },
  Psc: { wiki: 'Pisces_(constellation)', wikiBg: 'Риби_(съзвездие)' },
  Ori: { wiki: 'Orion_(constellation)', wikiBg: 'Орион_(съзвездие)' },
  UMa: { wiki: 'Ursa_Major', wikiBg: 'Голяма_мечка_(съзвездие)' },
  UMi: { wiki: 'Ursa_Minor', wikiBg: 'Малка_мечка' },
  Cas: { wiki: 'Cassiopeia_(constellation)', wikiBg: 'Касиопея_(съзвездие)' },
  Cyg: { wiki: 'Cygnus_(constellation)', wikiBg: 'Лебед_(съзвездие)' },
  Aql: { wiki: 'Aquila_(constellation)', wikiBg: 'Орел_(съзвездие)' },
  Lyr: { wiki: 'Lyra', wikiBg: 'Лира_(съзвездие)' },
  And: { wiki: 'Andromeda_(constellation)', wikiBg: 'Андромеда_(съзвездие)' },
  Per: { wiki: 'Perseus_(constellation)', wikiBg: 'Персей_(съзвездие)' },
  Peg: { wiki: 'Pegasus_(constellation)', wikiBg: 'Пегас_(съзвездие)' },
  Dra: { wiki: 'Draco_(constellation)', wikiBg: 'Дракон_(съзвездие)' },
  Her: { wiki: 'Hercules_(constellation)', wikiBg: 'Херкулес_(съзвездие)' },
  CMa: { wiki: 'Canis_Major', wikiBg: 'Голямо_куче' },
  Cru: { wiki: 'Crux', wikiBg: 'Южен_кръст' },
  Cen: { wiki: 'Centaurus', wikiBg: 'Кентавър_(съзвездие)' },
};

/** @type {Record<string, {wiki: string, wikiBg?: string}>} */
const STARS = {
  'alpha-centauri': { wiki: 'Alpha_Centauri', wikiBg: 'Алфа_Центавър' },
  sirius: { wiki: 'Sirius', wikiBg: 'Сириус' },
  canopus: { wiki: 'Canopus', wikiBg: 'Канопус' },
  arcturus: { wiki: 'Arcturus', wikiBg: 'Арктур' },
  vega: { wiki: 'Vega', wikiBg: 'Вега' },
  capella: { wiki: 'Capella', wikiBg: 'Капела_(звезда)' },
  rigel: { wiki: 'Rigel', wikiBg: 'Ригел' },
  procyon: { wiki: 'Procyon', wikiBg: 'Процион' },
  achernar: { wiki: 'Achernar', wikiBg: 'Ахернар' },
  betelgeuse: { wiki: 'Betelgeuse', wikiBg: 'Бетелгейзе' },
  hadar: { wiki: 'Hadar_(star)', wikiBg: 'Хадар' },
  altair: { wiki: 'Altair', wikiBg: 'Алтаир' },
  acrux: { wiki: 'Acrux', wikiBg: 'Акрукс' },
  aldebaran: { wiki: 'Aldebaran', wikiBg: 'Алдебаран' },
  spica: { wiki: 'Spica', wikiBg: 'Спика' },
  antares: { wiki: 'Antares', wikiBg: 'Антарес' },
  pollux: { wiki: 'Pollux_(star)', wikiBg: 'Полукс_(звезда)' },
  fomalhaut: { wiki: 'Fomalhaut', wikiBg: 'Фомалхаут' },
  mimosa: { wiki: 'Beta_Crucis', wikiBg: 'Мимоза_(звезда)' },
  deneb: { wiki: 'Deneb', wikiBg: 'Денеб' },
  regulus: { wiki: 'Regulus', wikiBg: 'Регул' },
};

/** @type {Record<string, {wiki: string}>} */
const EXOPLANET_SYSTEMS = {
  'kepler-90': { wiki: 'Kepler-90' },
  'trappist-1': { wiki: 'TRAPPIST-1' },
  'hd-110067': { wiki: 'HD_110067' },
  'hd-10180': { wiki: 'HD_10180' },
  'hd-34445': { wiki: 'HD_34445' },
  'hd-191939': { wiki: 'HD_191939' },
  'toi-178': { wiki: 'TOI-178' },
  'toi-1136': { wiki: 'TOI-1136' },
  'hip-41378': { wiki: 'HIP_41378' },
  'k2-138': { wiki: 'K2-138' },
  'kepler-20': { wiki: 'Kepler-20' },
  'kepler-80': { wiki: 'Kepler-80' },
  'kepler-11': { wiki: 'Kepler-11' },
  'l-98-59': { wiki: 'L_98-59' },
  '55-cnc': { wiki: '55_Cancri' },
  'kepler-444': { wiki: 'Kepler-444' },
  'kepler-62': { wiki: 'Kepler-62' },
  'kepler-296': { wiki: 'Kepler-296' },
  'kepler-16': { wiki: 'Kepler-16' },
  'kepler-32': { wiki: 'Kepler-32' },
  'kepler-102': { wiki: 'Kepler-102' },
  // Notable individual exoplanets
  '55-cnc-e': { wiki: '55_Cancri_e' },
  'hd-189733-b': { wiki: 'HD_189733_b' },
  'kepler-442b': { wiki: 'Kepler-442b' },
  'psr-b1257-12': { wiki: 'PSR_B1257+12' },
  'toi-700': { wiki: 'TOI-700' },
  'proxima-centauri-b': { wiki: 'Proxima_Centauri_b' },
  'gj-1214-b': { wiki: 'GJ_1214_b' },
  'wasp-12b': { wiki: 'WASP-12b' },
  'hr-8799': { wiki: 'HR_8799' },
  'beta-pictoris': { wiki: 'Beta_Pictoris' },
  'tau-ceti': { wiki: 'Tau_Ceti' },
  'gliese-667-c': { wiki: 'Gliese_667' },
  'lhs-1140': { wiki: 'LHS_1140' },
};

/** @type {Record<string, {wiki: string, wikiBg?: string}>} */
const CONCEPTS = {
  'habitable-zone': { wiki: 'Circumstellar_habitable_zone', wikiBg: 'Обитаема_зона' },
  'transit-method': { wiki: 'Transit_photometry' },
  'spectral-classification': { wiki: 'Stellar_classification' },
  'keplers-laws': { wiki: "Kepler's_laws_of_planetary_motion", wikiBg: 'Закони_на_Кеплер' },
  'hertzsprung-russell': { wiki: 'Hertzsprung–Russell_diagram' },
  'main-sequence': { wiki: 'Main_sequence', wikiBg: 'Главна_последователност' },
  'red-giant': { wiki: 'Red_giant', wikiBg: 'Червен_гигант' },
  'white-dwarf': { wiki: 'White_dwarf', wikiBg: 'Бяло_джудже' },
  'neutron-star': { wiki: 'Neutron_star', wikiBg: 'Неутронна_звезда' },
  supernova: { wiki: 'Supernova', wikiBg: 'Свръхнова' },
  'black-hole': { wiki: 'Black_hole', wikiBg: 'Черна_дупка' },
  exoplanet: { wiki: 'Exoplanet', wikiBg: 'Екзопланета' },
  'radial-velocity': { wiki: 'Doppler_spectroscopy' },
  parallax: { wiki: 'Stellar_parallax', wikiBg: 'Паралакс' },
};

// ---------------------------------------------------------------------------
// Section keywords for extraction
// ---------------------------------------------------------------------------

// Sections we want to extract from Wikipedia articles (case-insensitive match)
const SECTION_PATTERNS = {
  mythology: [
    'mythology', 'myth', 'history and mythology', 'cultural',
    'in culture', 'cultural significance', 'legend', 'lore',
    'naming', 'name and etymology', 'etymology',
    'в митологията', 'митология', 'име', 'етимология',
    // Bulgarian Wikipedia specific patterns
    'древните цивилизации', 'в киното и фантастиката', 'в културата',
    'в литературата', 'в изкуството', 'символика',
  ],
  discovery: [
    'discovery', 'observation', 'observations', 'detection',
    'history of observation', 'human observation', 'exploration',
    'откритие', 'наблюдение', 'история',
    // Bulgarian Wikipedia specific patterns
    'изследване', 'мисии', 'предишни мисии', 'сегашни мисии',
    'бъдещи мисии', 'програма', 'сближаване',
  ],
  characteristics: [
    'characteristics', 'physical characteristics', 'properties',
    'stellar properties', 'planetary system', 'system', 'planets',
    'orbit', 'orbital', 'atmosphere', 'composition',
    'характеристики', 'физически характеристики', 'свойства',
    // Bulgarian Wikipedia specific patterns
    'атмосфера', 'състав', 'орбита', 'въртене', 'магнитосфера',
    'вътрешна структура', 'общ преглед', 'пръстени',
    'състав и разположение',
  ],
  observation: [
    'visibility', 'naked eye', 'observing', 'finding',
    'location', 'how to find', 'stargazing',
    'наблюдение', 'видимост',
    // Bulgarian Wikipedia specific patterns
    'ярки звезди', 'двойни звезди',
  ],
  features: [
    'features', 'notable features', 'notable stars', 'bright stars',
    'deep-sky objects', 'deep sky objects', 'nebulae',
    'geography', 'geology', 'surface', 'hydrology',
    // Bulgarian Wikipedia specific patterns
    'геология', 'топография', 'канали', 'спътници',
    'галактики', 'метеорни потоци', 'купове', 'мъглявини',
    'вода', 'живот',
  ],
  habitability: [
    'habitability', 'habitable', 'potential habitability',
    'life', 'biosignatures', 'astrobiology',
    // Bulgarian Wikipedia specific patterns
    'живот на', 'обитаемост',
  ],
};

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

/** Small delay to be polite */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch a Wikipedia article's full text (plain text, all sections).
 * @param {string} title - Wikipedia article title
 * @param {string} lang - 'en' or 'bg'
 * @returns {Promise<{extract: string, description: string, thumbnail: string|null} | null>}
 */
async function fetchWikiArticle(title, lang = 'en') {
  const baseUrl = `https://${lang}.wikipedia.org`;

  // First get the summary for description + thumbnail + resolved title
  const summaryUrl = `${baseUrl}/api/rest_v1/page/summary/${encodeURIComponent(title)}`;

  try {
    const summaryRes = await fetch(summaryUrl, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!summaryRes.ok) return null;
    const summary = await summaryRes.json();

    // Check if it's a real article (not disambiguation or redirect to list)
    if (summary.type !== 'standard') return null;
    if (summary.title === 'List of multiplanetary systems') return null;

    // Use the resolved title (handles redirects: 'Марс_(планета)' → 'Марс')
    const resolvedTitle = summary.title;

    await sleep(DELAY_MS);

    // Now get the full article text using resolved title
    const extractUrl =
      `${baseUrl}/w/api.php?action=query&format=json` +
      `&titles=${encodeURIComponent(resolvedTitle)}` +
      `&prop=extracts&explaintext=true`;

    const extractRes = await fetch(extractUrl, {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!extractRes.ok) return null;
    const extractData = await extractRes.json();

    const pages = extractData.query.pages;
    const pageId = Object.keys(pages)[0];
    if (pageId === '-1') return null;

    const extract = pages[pageId].extract || '';

    // If extract is empty (TextExtracts not available on this wiki), skip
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

/**
 * Parse a Wikipedia article text into sections.
 * @param {string} text - Full article plain text from Wikipedia
 * @returns {Record<string, string>} - Section title → content
 */
function parseSections(text) {
  // Split on "== Section ==" headers (level 2 and 3)
  const parts = text.split(/\n{2,}(?===+ )/);
  /** @type {Record<string, string>} */
  const sections = {};

  for (const part of parts) {
    // Extract section title from "== Title ==" or "=== Title ==="
    const headerMatch = part.match(/^=+\s*(.+?)\s*=+/);
    if (headerMatch) {
      const title = headerMatch[1].toLowerCase();
      const content = part.replace(/^=+\s*.+?\s*=+\n*/, '').trim();
      if (content.length > 50) {
        sections[title] = content;
      }
    } else if (!sections['_intro']) {
      // First section without header is the intro
      sections['_intro'] = part.trim();
    }
  }

  return sections;
}

/**
 * Extract relevant sections from parsed Wikipedia article.
 * @param {Record<string, string>} sections - Parsed sections
 * @returns {Record<string, string>} - Categorized content
 */
function extractRelevantContent(sections) {
  /** @type {Record<string, string>} */
  const result = {};

  // Always include intro
  if (sections['_intro']) {
    result.intro = sections['_intro'];
  }

  // Match sections to our categories
  for (const [category, patterns] of Object.entries(SECTION_PATTERNS)) {
    for (const [sectionTitle, content] of Object.entries(sections)) {
      if (sectionTitle === '_intro') continue;

      const titleLower = sectionTitle.toLowerCase();
      const matched = patterns.some(
        (p) => titleLower.includes(p) || p.includes(titleLower),
      );

      if (matched) {
        // If we already have content for this category, append
        if (result[category]) {
          result[category] += '\n\n' + content;
        } else {
          result[category] = content;
        }
      }
    }
  }

  return result;
}

/**
 * Truncate text to max length, preserving sentence boundaries.
 * @param {string} text
 * @param {number} maxChars
 * @returns {string}
 */
function truncate(text, maxChars = 2000) {
  if (text.length <= maxChars) return text;
  const cut = text.substring(0, maxChars);
  const lastSentence = cut.lastIndexOf('. ');
  return lastSentence > maxChars * 0.5 ? cut.substring(0, lastSentence + 1) : cut + '…';
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

/**
 * Fetch and process one object.
 * @param {string} id
 * @param {{wiki: string, wikiBg?: string, type?: string}} config
 * @returns {Promise<object | null>}
 */
async function processObject(id, config) {
  // Try Bulgarian Wikipedia first
  let data = null;
  let lang = 'bg';

  if (config.wikiBg) {
    data = await fetchWikiArticle(config.wikiBg, 'bg');
    if (data) {
      console.log(`  ✓ ${id} (bg: ${config.wikiBg})`);
    }
    await sleep(DELAY_MS);
  }

  // Fallback to English
  if (!data) {
    lang = 'en';
    data = await fetchWikiArticle(config.wiki, 'en');
    if (data) {
      console.log(`  ✓ ${id} (en: ${config.wiki})`);
    } else {
      console.log(`  ✗ ${id} — not found on Wikipedia`);
      return null;
    }
  }

  await sleep(DELAY_MS);

  // Parse and extract sections
  const sections = parseSections(data.extract);
  const content = extractRelevantContent(sections);

  // Truncate sections to keep file size reasonable
  const maxIntro = 3000;
  const maxSection = 2000;

  /** @type {Record<string, string>} */
  const truncated = {};
  for (const [key, value] of Object.entries(content)) {
    truncated[key] = truncate(value, key === 'intro' ? maxIntro : maxSection);
  }

  return {
    id,
    lang,
    description: data.description,
    thumbnail: data.thumbnail,
    ...truncated,
  };
}

async function main() {
  console.log('=== Educational Content Fetcher ===\n');

  const result = {
    _meta: {
      generatedAt: new Date().toISOString(),
      sources: ['Wikipedia (bg)', 'Wikipedia (en)'],
      totalObjects: 0,
    },
    solarSystem: {},
    constellations: {},
    stars: {},
    exoplanets: {},
    concepts: {},
  };

  // --- Solar System ---
  console.log('\n📍 Solar System planets + Sun + Moon:');
  for (const [id, config] of Object.entries(SOLAR_SYSTEM)) {
    const data = await processObject(id, config);
    if (data) result.solarSystem[id] = data;
  }

  // --- Constellations ---
  console.log('\n⭐ Constellations:');
  for (const [id, config] of Object.entries(CONSTELLATIONS)) {
    const data = await processObject(id, config);
    if (data) result.constellations[id] = data;
  }

  // --- Stars ---
  console.log('\n🌟 Notable stars:');
  for (const [id, config] of Object.entries(STARS)) {
    const data = await processObject(id, config);
    if (data) result.stars[id] = data;
  }

  // --- Exoplanet Systems ---
  console.log('\n🪐 Exoplanet systems:');
  for (const [id, config] of Object.entries(EXOPLANET_SYSTEMS)) {
    const data = await processObject(id, config);
    if (data) result.exoplanets[id] = data;
  }

  // --- Concepts ---
  console.log('\n📚 Astronomical concepts:');
  for (const [id, config] of Object.entries(CONCEPTS)) {
    const data = await processObject(id, config);
    if (data) result.concepts[id] = data;
  }

  // Count totals
  result._meta.totalObjects =
    Object.keys(result.solarSystem).length +
    Object.keys(result.constellations).length +
    Object.keys(result.stars).length +
    Object.keys(result.exoplanets).length +
    Object.keys(result.concepts).length;

  // Write output
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2));

  const sizeKB = Math.round(Buffer.byteLength(JSON.stringify(result)) / 1024);

  console.log('\n=== Done ===');
  console.log(`Total objects: ${result._meta.totalObjects}`);
  console.log(`  Solar System: ${Object.keys(result.solarSystem).length}`);
  console.log(`  Constellations: ${Object.keys(result.constellations).length}`);
  console.log(`  Stars: ${Object.keys(result.stars).length}`);
  console.log(`  Exoplanets: ${Object.keys(result.exoplanets).length}`);
  console.log(`  Concepts: ${Object.keys(result.concepts).length}`);
  console.log(`Output: ${OUTPUT_PATH} (${sizeKB} KB)`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
