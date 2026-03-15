#!/usr/bin/env node
// Fetches Wikipedia educational content for constellations, deep sky objects,
// and exoplanet systems not already covered in educational-content.json.
//
// Usage: node scripts/fetch-extra-content.mjs
// Output: public/data/educational-extra.json

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = join(__dirname, '..', 'public', 'data', 'educational-extra.json');

const USER_AGENT = 'MilkyWayExplorer/1.0';
const DELAY_MS = 200;
const INTRO_MAX = 3000;
const SECTION_MAX = 2000;

// Section heading patterns to extract (case-insensitive)
const SECTION_PATTERNS = [
  /^mythology/i,
  /^history/i,
  /^discovery/i,
  /^characteristics/i,
  /^physical/i,
  /^properties/i,
  /^observation/i,
  /^features/i,
  /^habitability/i,
  /^notable/i,
  /^culture/i,
];

// Map section heading to a normalized key
function normalizeSectionKey(heading) {
  const lower = heading.toLowerCase().trim();
  if (/mytholog/i.test(lower)) return 'mythology';
  if (/history/i.test(lower)) return 'history';
  if (/discover/i.test(lower)) return 'discovery';
  if (/character/i.test(lower)) return 'characteristics';
  if (/physical/i.test(lower)) return 'characteristics';
  if (/propert/i.test(lower)) return 'characteristics';
  if (/observ/i.test(lower)) return 'observation';
  if (/feature/i.test(lower)) return 'features';
  if (/habitab/i.test(lower)) return 'habitability';
  if (/notable/i.test(lower)) return 'notable';
  if (/cultur/i.test(lower)) return 'culture';
  return lower.replace(/\s+/g, '_');
}

function truncate(text, max) {
  if (!text || text.length <= max) return text;
  // Cut at last sentence boundary before max
  const cut = text.slice(0, max);
  const lastDot = cut.lastIndexOf('.');
  if (lastDot > max * 0.5) return cut.slice(0, lastDot + 1);
  return cut + '…';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJSON(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Parse full article extract into sections.
 * Wikipedia plaintext extracts use "== Heading ==" / "=== Sub ===" patterns.
 */
function parseSections(extract) {
  if (!extract) return {};
  const lines = extract.split('\n');
  const sections = {};
  let currentHeading = null;
  let currentText = [];

  for (const line of lines) {
    const headingMatch = line.match(/^==+\s*(.+?)\s*==+$/);
    if (headingMatch) {
      // Save previous section
      if (currentHeading) {
        const key = normalizeSectionKey(currentHeading);
        const text = currentText.join('\n').trim();
        if (text && SECTION_PATTERNS.some((p) => p.test(currentHeading))) {
          sections[key] = truncate(text, SECTION_MAX);
        }
      }
      currentHeading = headingMatch[1];
      currentText = [];
    } else {
      currentText.push(line);
    }
  }
  // Save last section
  if (currentHeading) {
    const key = normalizeSectionKey(currentHeading);
    const text = currentText.join('\n').trim();
    if (text && SECTION_PATTERNS.some((p) => p.test(currentHeading))) {
      sections[key] = truncate(text, SECTION_MAX);
    }
  }

  return sections;
}

/**
 * Extract intro (text before first == heading ==)
 */
function extractIntro(extract) {
  if (!extract) return '';
  const firstHeading = extract.indexOf('\n==');
  const intro = firstHeading > 0 ? extract.slice(0, firstHeading) : extract;
  return truncate(intro.trim(), INTRO_MAX);
}

/**
 * Fetch a Wikipedia article: summary + full extract
 */
async function fetchArticle(title) {
  // Step 1: summary API for description, thumbnail, resolved title
  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const summary = await fetchJSON(summaryUrl);
  if (!summary || summary.type === 'not_found' || summary.type === 'disambiguation') {
    return null;
  }

  // Skip generic list/disambiguation pages
  if (summary.description && /list of|index of|disambiguation/i.test(summary.description)) {
    return null;
  }

  const resolvedTitle = summary.titles?.canonical || title;

  await sleep(DELAY_MS);

  // Step 2: full article extract
  const extractUrl =
    `https://en.wikipedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(resolvedTitle)}` +
    `&prop=extracts&explaintext=true&origin=*`;
  const extractData = await fetchJSON(extractUrl);

  let fullExtract = '';
  if (extractData?.query?.pages) {
    const pages = Object.values(extractData.query.pages);
    if (pages[0] && pages[0].extract) {
      fullExtract = pages[0].extract;
    }
  }

  const intro = extractIntro(fullExtract);
  const sections = parseSections(fullExtract);

  const result = {
    id: title.replace(/_/g, ' ').replace(/\s*\(.*?\)\s*/g, '').trim(),
    lang: 'en',
    description: summary.description || '',
    thumbnail: summary.thumbnail?.source || null,
    intro,
    ...sections,
  };

  return result;
}

// ─── DATA LISTS ─────────────────────────────────────────────────────────────

const REMAINING_CONSTELLATIONS = [
  'Antlia',
  'Apus',
  'Ara_(constellation)',
  'Caelum',
  'Camelopardalis',
  'Canis_Minor',
  'Carina_(constellation)',
  'Cepheus_(constellation)',
  'Cetus',
  'Chamaeleon',
  'Circinus_(constellation)',
  'Columba_(constellation)',
  'Coma_Berenices',
  'Corona_Australis',
  'Corona_Borealis',
  'Corvus_(constellation)',
  'Crater_(constellation)',
  'Delphinus',
  'Dorado',
  'Equuleus',
  'Eridanus_(constellation)',
  'Fornax',
  'Grus_(constellation)',
  'Horologium_(constellation)',
  'Hydra_(constellation)',
  'Hydrus',
  'Indus_(constellation)',
  'Lacerta',
  'Leo_Minor',
  'Lepus_(constellation)',
  'Lupus_(constellation)',
  'Lynx_(constellation)',
  'Mensa_(constellation)',
  'Microscopium',
  'Monoceros',
  'Musca',
  'Norma_(constellation)',
  'Octans',
  'Ophiuchus',
  'Pavo_(constellation)',
  'Phoenix_(constellation)',
  'Pictor',
  'Piscis_Austrinus',
  'Puppis',
  'Pyxis',
  'Reticulum',
  'Sagitta',
  'Sculptor_(constellation)',
  'Scutum_(constellation)',
  'Serpens',
  'Sextans_(constellation)',
  'Telescopium',
  'Triangulum',
  'Triangulum_Australe',
  'Tucana',
  'Vela_(constellation)',
  'Volans',
  'Vulpecula',
];

const DEEP_SKY_OBJECTS = [
  'Andromeda_Galaxy',
  'Orion_Nebula',
  'Pleiades',
  'Crab_Nebula',
  'Eagle_Nebula',
  'Ring_Nebula',
  'Whirlpool_Galaxy',
  'Triangulum_Galaxy',
  'Omega_Centauri',
  '47_Tucanae',
  'Messier_13',
  'Lagoon_Nebula',
  'Horsehead_Nebula',
  'Carina_Nebula',
  'Pillars_of_Creation',
  'Sombrero_Galaxy',
  'NGC_253',
  'Large_Magellanic_Cloud',
  'Small_Magellanic_Cloud',
  'Sagittarius_A*',
];

const EXOPLANET_SYSTEMS = [
  'Kepler-186f',
  'Kepler-22b',
  'Kepler-452b',
  'Kepler-69c',
  'HAT-P-7b',
  'WASP-17b',
  'WASP-39b',
  'WASP-76b',
  'Gliese_436_b',
  'GJ_357_b',
  'GJ_3470_b',
  'HD_209458_b',
  'CoRoT-7b',
  'TrES-2b',
  'K2-18b',
  'TOI-1431b',
  'TOI-849b',
];

// ─── MAIN ───────────────────────────────────────────────────────────────────

async function main() {
  console.log('Fetching extra educational content from Wikipedia...\n');

  const result = {
    _meta: {
      generatedAt: new Date().toISOString(),
      totalObjects: 0,
    },
    constellations: {},
    deepSkyObjects: {},
    exoplanets: {},
  };

  let totalFetched = 0;
  let totalSkipped = 0;

  // --- Constellations ---
  console.log(`\n=== CONSTELLATIONS (${REMAINING_CONSTELLATIONS.length} remaining) ===\n`);
  for (const title of REMAINING_CONSTELLATIONS) {
    const displayName = title.replace(/_/g, ' ').replace(/\s*\(.*?\)\s*/g, '').trim();
    process.stdout.write(`  ${displayName}... `);
    try {
      const article = await fetchArticle(title);
      if (article && article.intro) {
        const key = displayName.toLowerCase().replace(/\s+/g, '_');
        result.constellations[key] = article;
        totalFetched++;
        console.log(`OK (${article.intro.length} chars intro, ${Object.keys(article).filter((k) => !['id', 'lang', 'description', 'thumbnail', 'intro'].includes(k)).length} sections)`);
      } else {
        totalSkipped++;
        console.log('SKIPPED (no article)');
      }
    } catch (err) {
      totalSkipped++;
      console.log(`ERROR: ${err.message}`);
    }
    await sleep(DELAY_MS);
  }

  // --- Deep Sky Objects ---
  console.log(`\n=== DEEP SKY OBJECTS (${DEEP_SKY_OBJECTS.length}) ===\n`);
  for (const title of DEEP_SKY_OBJECTS) {
    const displayName = title.replace(/_/g, ' ');
    process.stdout.write(`  ${displayName}... `);
    try {
      const article = await fetchArticle(title);
      if (article && article.intro) {
        const key = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        result.deepSkyObjects[key] = article;
        totalFetched++;
        console.log(`OK (${article.intro.length} chars intro, ${Object.keys(article).filter((k) => !['id', 'lang', 'description', 'thumbnail', 'intro'].includes(k)).length} sections)`);
      } else {
        totalSkipped++;
        console.log('SKIPPED (no article)');
      }
    } catch (err) {
      totalSkipped++;
      console.log(`ERROR: ${err.message}`);
    }
    await sleep(DELAY_MS);
  }

  // --- Exoplanets ---
  console.log(`\n=== EXOPLANET SYSTEMS (${EXOPLANET_SYSTEMS.length}) ===\n`);
  for (const title of EXOPLANET_SYSTEMS) {
    const displayName = title.replace(/_/g, ' ');
    process.stdout.write(`  ${displayName}... `);
    try {
      const article = await fetchArticle(title);
      if (article && article.intro) {
        const key = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        result.exoplanets[key] = article;
        totalFetched++;
        console.log(`OK (${article.intro.length} chars intro, ${Object.keys(article).filter((k) => !['id', 'lang', 'description', 'thumbnail', 'intro'].includes(k)).length} sections)`);
      } else {
        totalSkipped++;
        console.log('SKIPPED (no article)');
      }
    } catch (err) {
      totalSkipped++;
      console.log(`ERROR: ${err.message}`);
    }
    await sleep(DELAY_MS);
  }

  result._meta.totalObjects = totalFetched;

  // Write output
  writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2), 'utf-8');

  console.log(`\n${'='.repeat(50)}`);
  console.log(`Done! Fetched: ${totalFetched}, Skipped: ${totalSkipped}`);
  console.log(`Output: ${OUTPUT_PATH}`);
  console.log(`Constellations: ${Object.keys(result.constellations).length}`);
  console.log(`Deep Sky Objects: ${Object.keys(result.deepSkyObjects).length}`);
  console.log(`Exoplanets: ${Object.keys(result.exoplanets).length}`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
