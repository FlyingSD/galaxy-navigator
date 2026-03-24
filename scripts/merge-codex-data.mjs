/**
 * merge-codex-data.mjs
 * Merges codex-data sources into production JSON files.
 * Idempotent — safe to run multiple times.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import {
  CONSTELLATION_SLUG_TO_IAU,
  SPACECRAFT_ALIASES,
  COMET_ALIASES,
  BOILERPLATE_PATTERNS,
  DISCOVERY_KEYWORDS,
  MYTHOLOGY_KEYWORDS,
  OBSERVATION_KEYWORDS,
} from './codex-mappings.mjs';

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PUBLIC_DATA = join(ROOT, 'public', 'data');
const CODEX_DATA = join(ROOT, 'docs', 'codex-data');

const PATHS = {
  // Production outputs
  educationalContent: join(PUBLIC_DATA, 'educational-content.json'),
  educationalExtra:   join(PUBLIC_DATA, 'educational-extra.json'),
  cosmicObjects:      join(PUBLIC_DATA, 'cosmic-objects.json'),
  systemFacts:        join(PUBLIC_DATA, 'system-facts.json'),
  // Codex inputs
  noirlab:     join(CODEX_DATA, 'noirlab-constellations.json'),
  oec:         join(CODEX_DATA, 'oec-descriptions.json'),
  hubble:      join(CODEX_DATA, 'hubble-messier.json'),
  nasaMoons:   join(CODEX_DATA, 'nasa-moons.json'),
  nasaComets:  join(CODEX_DATA, 'nasa-comets.json'),
  nasaCraft:   join(CODEX_DATA, 'nasa-spacecraft.json'),
  iauEtym:     join(CODEX_DATA, 'iau-star-etymology.json'),
  habitable:   join(CODEX_DATA, 'habitable-exoplanets.json'),
};

// ---------------------------------------------------------------------------
// Stats tracking
// ---------------------------------------------------------------------------
const stats = {
  constellations: { added: 0, enriched: 0, fieldsFilled: 0 },
  exoplanets:     { added: 0, enriched: 0, fieldsFilled: 0 },
  messier:        { added: 0, enriched: 0, fieldsFilled: 0 },
  spacecraft:     { added: 0, enriched: 0, fieldsFilled: 0 },
  moons:          { added: 0, enriched: 0, fieldsFilled: 0 },
  comets:         { added: 0, enriched: 0, fieldsFilled: 0 },
  stars:          { added: 0, enriched: 0, fieldsFilled: 0 },
  habitable:      { added: 0, enriched: 0, fieldsFilled: 0 },
};

const qualityWarnings = [];

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function readJson(filePath) {
  if (!existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, 'utf-8'));
}

function writeJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

/** Strip boilerplate noise from scraped text. */
function stripBoilerplate(text) {
  if (!text) return '';
  let out = text;
  for (const pat of BOILERPLATE_PATTERNS) {
    out = out.replace(pat, '');
  }
  // Remove credit / NASA image lines
  out = out.replace(/^NASA,\s*ESA,.*$/gm, '');
  // Remove "this star chart…" sentences
  out = out.replace(/^This star chart for .+?time\.\s*$/gim, '');
  // Trim repeated blank lines
  out = out.replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

/**
 * Count characters that are plain ASCII/Latin letters to assess
 * whether BG text actually contains Cyrillic content.
 * Returns ratio of Latin alpha characters to total alpha characters.
 */
function latinRatio(text) {
  if (!text) return 0;
  const alpha = text.match(/[a-zA-Z\u0400-\u04FF]/g) || [];
  if (alpha.length === 0) return 0;
  const latin = alpha.filter(c => /[a-zA-Z]/.test(c));
  return latin.length / alpha.length;
}

/**
 * Classify a paragraph into a field name using keyword matching.
 * Returns one of: 'discovery' | 'mythology' | 'observation' | 'characteristics'
 */
function classifyParagraph(para) {
  const lower = para.toLowerCase();
  const check = (kws) => kws.some(k => lower.includes(k.toLowerCase()));
  if (check(DISCOVERY_KEYWORDS))    return 'discovery';
  if (check(MYTHOLOGY_KEYWORDS))    return 'mythology';
  if (check(OBSERVATION_KEYWORDS))  return 'observation';
  return 'characteristics';
}

/**
 * Split a multi-paragraph content_bg blob into EducationalEntry fields.
 * Rules:
 *  - First 1-2 paragraphs → intro
 *  - Remaining → classified by keyword into discovery/mythology/observation/characteristics
 * Returns partial EducationalEntry (only the content fields).
 */
function splitContentIntoFields(contentBg, useAsIntroDirectly = false) {
  const cleaned = stripBoilerplate(contentBg || '');
  if (!cleaned) return {};

  if (useAsIntroDirectly) {
    return { intro: cleaned };
  }

  const paragraphs = cleaned.split(/\n\n+/).map(p => p.trim()).filter(Boolean);
  if (paragraphs.length === 0) return {};

  const fields = {};
  const introParagraphs = paragraphs.slice(0, Math.min(2, paragraphs.length));
  fields.intro = introParagraphs.join('\n\n');

  const rest = paragraphs.slice(introParagraphs.length);
  const buckets = { discovery: [], mythology: [], observation: [], characteristics: [] };

  for (const para of rest) {
    const bucket = classifyParagraph(para);
    buckets[bucket].push(para);
  }

  for (const [key, parts] of Object.entries(buckets)) {
    if (parts.length > 0) {
      fields[key] = parts.join('\n\n');
    }
  }

  return fields;
}

/**
 * Merge codex-derived fields into an existing EducationalEntry.
 * NEVER overwrites a non-empty BG field.
 * Returns number of new fields filled.
 */
function mergeFields(target, incoming, category) {
  const FILLABLE = ['intro', 'mythology', 'discovery', 'characteristics', 'observation', 'features', 'habitability'];
  let filled = 0;
  for (const field of FILLABLE) {
    if (incoming[field] && (!target[field] || target[field].trim() === '')) {
      target[field] = incoming[field];
      filled++;
    }
  }
  if (filled > 0) {
    stats[category].fieldsFilled += filled;
  }
  return filled;
}

/**
 * Create a fresh EducationalEntry skeleton from codex data.
 */
function makeEntry(id, descriptionBg, contentFields, thumbnailUrl = null) {
  const entry = {
    id,
    lang: 'bg',
    description: descriptionBg || '',
    ...(thumbnailUrl ? { thumbnail: thumbnailUrl } : {}),
    ...contentFields,
  };
  return entry;
}

// ---------------------------------------------------------------------------
// Load all data
// ---------------------------------------------------------------------------
console.log('Loading production files...');
const eduContent  = readJson(PATHS.educationalContent);
const cosmicObjs  = readJson(PATHS.cosmicObjects);
const sysFacts    = readJson(PATHS.systemFacts);
let eduExtra      = readJson(PATHS.educationalExtra);

if (!eduContent) { console.error('ERROR: educational-content.json not found'); process.exit(1); }
if (!cosmicObjs) { console.error('ERROR: cosmic-objects.json not found');      process.exit(1); }
if (!sysFacts)   { console.error('ERROR: system-facts.json not found');        process.exit(1); }

// Bootstrap educational-extra.json if it does not exist
if (!eduExtra) {
  console.log('educational-extra.json not found — creating new file.');
  eduExtra = {
    _meta: {
      generatedAt: new Date().toISOString(),
      sources: ['NASA Hubble Messier Catalog'],
      totalObjects: 0,
    },
    messier: {},
  };
}

console.log('Loading codex-data files...');
const noirlab  = readJson(PATHS.noirlab);
const oec      = readJson(PATHS.oec);
const hubble   = readJson(PATHS.hubble);
const nasaMoons = readJson(PATHS.nasaMoons);
const nasaComets = readJson(PATHS.nasaComets);
const nasaCraft = readJson(PATHS.nasaCraft);
const iauEtym  = readJson(PATHS.iauEtym);
const habitable = readJson(PATHS.habitable);

// Ensure production categories exist
if (!eduContent.constellations) eduContent.constellations = {};
if (!eduContent.exoplanets)     eduContent.exoplanets = {};
if (!cosmicObjs.spacecraft)     cosmicObjs.spacecraft = {};
if (!cosmicObjs.moons)          cosmicObjs.moons = {};
if (!cosmicObjs.comets)         cosmicObjs.comets = {};
if (!sysFacts.systems)          sysFacts.systems = {};
if (!sysFacts.starEtymologies)  sysFacts.starEtymologies = {};
if (!eduExtra.messier)          eduExtra.messier = {};

// ---------------------------------------------------------------------------
// 1. NOIRLab constellations → educational-content.json constellations
// ---------------------------------------------------------------------------
console.log('\nProcessing constellations (NOIRLab)...');
if (noirlab && noirlab.constellations) {
  for (const [slug, codexEntry] of Object.entries(noirlab.constellations)) {
    const iau = CONSTELLATION_SLUG_TO_IAU[slug];
    if (!iau) {
      // Use slug directly as fallback ID
    }
    const prodId = iau ? iau : slug;

    const bgText = codexEntry.content_bg || codexEntry.description_bg || '';
    if (!bgText) continue;

    const ratio = latinRatio(bgText);
    if (ratio > 0.30) {
      qualityWarnings.push(`constellation/${prodId}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    const fields = splitContentIntoFields(bgText);

    if (!eduContent.constellations[prodId]) {
      // New entry
      const entry = makeEntry(prodId, codexEntry.description_bg || codexEntry.title || prodId, fields);
      eduContent.constellations[prodId] = entry;
      stats.constellations.added++;
    } else {
      // Enrich existing
      const existing = eduContent.constellations[prodId];
      const filled = mergeFields(existing, fields, 'constellations');
      if (filled > 0) stats.constellations.enriched++;
    }
  }
}

// ---------------------------------------------------------------------------
// 2. OEC exoplanets → educational-content.json exoplanets
// ---------------------------------------------------------------------------
console.log('Processing exoplanets (OEC)...');
if (oec && oec.systems) {
  for (const [oecKey, codexEntry] of Object.entries(oec.systems)) {
    const bgText = codexEntry.description_bg || '';
    if (!bgText) continue;

    const ratio = latinRatio(bgText);
    if (ratio > 0.30) {
      qualityWarnings.push(`exoplanet/${oecKey}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    // OEC descriptions are short (1-2 sentences) → use directly as intro
    const fields = splitContentIntoFields(bgText, true);

    if (!eduContent.exoplanets[oecKey]) {
      const entry = makeEntry(oecKey, bgText, fields);
      eduContent.exoplanets[oecKey] = entry;
      stats.exoplanets.added++;
    } else {
      const filled = mergeFields(eduContent.exoplanets[oecKey], fields, 'exoplanets');
      if (filled > 0) stats.exoplanets.enriched++;
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Hubble Messier → educational-extra.json messier
// ---------------------------------------------------------------------------
console.log('Processing Messier DSOs (NASA Hubble)...');
if (hubble && hubble.objects) {
  for (const [messierNum, codexEntry] of Object.entries(hubble.objects)) {
    const bgText = codexEntry.content_bg || '';
    const cleanedBg = stripBoilerplate(bgText);
    if (!cleanedBg) continue;

    // Detect page-not-found entries
    if (codexEntry.title && codexEntry.title.includes('Page not found')) continue;
    if (!codexEntry.description_bg || codexEntry.description_bg.trim() === '') continue;

    const ratio = latinRatio(cleanedBg);
    if (ratio > 0.30) {
      qualityWarnings.push(`messier/${messierNum}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    const fields = splitContentIntoFields(cleanedBg);

    if (!eduExtra.messier[messierNum]) {
      const entry = makeEntry(messierNum, codexEntry.description_bg, fields);
      eduExtra.messier[messierNum] = entry;
      stats.messier.added++;
    } else {
      const filled = mergeFields(eduExtra.messier[messierNum], fields, 'messier');
      if (filled > 0) stats.messier.enriched++;
    }
  }
  // Update meta
  eduExtra._meta.totalObjects = Object.keys(eduExtra.messier).length;
  eduExtra._meta.generatedAt  = new Date().toISOString();
}

// ---------------------------------------------------------------------------
// 4. NASA spacecraft → cosmic-objects.json spacecraft
// ---------------------------------------------------------------------------
console.log('Processing spacecraft (NASA)...');
if (nasaCraft && nasaCraft.spacecraft) {
  for (const [codexKey, codexEntry] of Object.entries(nasaCraft.spacecraft)) {
    const bgText = codexEntry.content_bg || '';
    const cleanedBg = stripBoilerplate(bgText);
    if (!cleanedBg) continue;
    if (codexEntry.title && codexEntry.title.includes('Page not found')) continue;

    // Map codex key → production key
    const prodKey = SPACECRAFT_ALIASES[codexKey] || codexKey;

    const ratio = latinRatio(cleanedBg);
    if (ratio > 0.30) {
      qualityWarnings.push(`spacecraft/${prodKey}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    const fields = splitContentIntoFields(cleanedBg);

    if (!cosmicObjs.spacecraft[prodKey]) {
      const entry = makeEntry(prodKey, codexEntry.description_bg || '', fields);
      cosmicObjs.spacecraft[prodKey] = entry;
      stats.spacecraft.added++;
    } else {
      const existing = cosmicObjs.spacecraft[prodKey];
      const filled = mergeFields(existing, fields, 'spacecraft');
      if (filled > 0) stats.spacecraft.enriched++;
    }
  }
}

// ---------------------------------------------------------------------------
// 5. NASA moons → cosmic-objects.json moons
// ---------------------------------------------------------------------------
console.log('Processing moons (NASA)...');
if (nasaMoons && nasaMoons.moons) {
  for (const [moonKey, codexEntry] of Object.entries(nasaMoons.moons)) {
    const bgText = codexEntry.content_bg || '';
    const cleanedBg = stripBoilerplate(bgText);
    if (!cleanedBg) continue;

    const ratio = latinRatio(cleanedBg);
    if (ratio > 0.30) {
      qualityWarnings.push(`moon/${moonKey}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    const fields = splitContentIntoFields(cleanedBg);

    if (!cosmicObjs.moons[moonKey]) {
      const entry = makeEntry(moonKey, codexEntry.description_bg || '', fields);
      if (codexEntry.parent) entry.parent = codexEntry.parent;
      cosmicObjs.moons[moonKey] = entry;
      stats.moons.added++;
    } else {
      const filled = mergeFields(cosmicObjs.moons[moonKey], fields, 'moons');
      if (filled > 0) stats.moons.enriched++;
    }
  }
}

// ---------------------------------------------------------------------------
// 6. NASA comets → cosmic-objects.json comets
// ---------------------------------------------------------------------------
console.log('Processing comets (NASA)...');
if (nasaComets && nasaComets.comets) {
  for (const [codexKey, codexEntry] of Object.entries(nasaComets.comets)) {
    const bgText = codexEntry.content_bg || '';
    const cleanedBg = stripBoilerplate(bgText);
    if (!cleanedBg) continue;
    if (codexEntry.title && codexEntry.title.includes('Page not found')) continue;
    // Skip entries that are entirely boilerplate
    if (codexEntry.description === '') continue;

    // Map codex key → production key
    const prodKey = COMET_ALIASES[codexKey] || codexKey;

    const ratio = latinRatio(cleanedBg);
    if (ratio > 0.30) {
      qualityWarnings.push(`comet/${prodKey}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    const fields = splitContentIntoFields(cleanedBg);

    if (!cosmicObjs.comets[prodKey]) {
      const entry = makeEntry(prodKey, codexEntry.description_bg || '', fields);
      cosmicObjs.comets[prodKey] = entry;
      stats.comets.added++;
    } else {
      const filled = mergeFields(cosmicObjs.comets[prodKey], fields, 'comets');
      if (filled > 0) stats.comets.enriched++;
    }
  }
}

// ---------------------------------------------------------------------------
// 7. IAU star etymologies → system-facts.json starEtymologies
// ---------------------------------------------------------------------------
console.log('Processing star etymologies (IAU)...');
if (iauEtym && iauEtym.stars) {
  for (const [starKey, starEntry] of Object.entries(iauEtym.stars)) {
    const bgOrigin = starEntry.origin_bg || '';
    if (!bgOrigin.trim()) continue;

    const ratio = latinRatio(bgOrigin);
    if (ratio > 0.30) {
      qualityWarnings.push(`star-etymology/${starKey}: ${Math.round(ratio * 100)}% Latin chars`);
    }

    if (!sysFacts.starEtymologies[starKey]) {
      sysFacts.starEtymologies[starKey] = {
        name:          starEntry.name,
        hip:           starEntry.hip || null,
        constellation: starEntry.constellation || null,
        culture:       starEntry.culture || null,
        bayer:         starEntry.bayer || null,
        origin:        starEntry.origin || '',
        origin_bg:     bgOrigin,
      };
      stats.stars.added++;
    } else {
      const existing = sysFacts.starEtymologies[starKey];
      let filled = 0;
      if (!existing.origin_bg && bgOrigin) {
        existing.origin_bg = bgOrigin;
        filled++;
      }
      if (!existing.origin && starEntry.origin) {
        existing.origin = starEntry.origin;
        filled++;
      }
      if (filled > 0) {
        stats.stars.fieldsFilled += filled;
        stats.stars.enriched++;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 8. Habitable exoplanets ESI → system-facts.json systems
// ---------------------------------------------------------------------------
console.log('Processing habitable exoplanets ESI (Stellarium)...');
if (habitable && habitable.planets) {
  // Deduplicate: prefer canonical name (without spaces/variants)
  const seen = new Set();

  for (const planet of habitable.planets) {
    const systemName = (planet['system name'] || '').trim();
    const planetName = (planet['planet name'] || '').trim();
    const esi        = parseInt(planet['Earth Similarity Index'] || '0', 10);
    const flux       = parseInt(planet['flux'] || '0', 10);
    const temp       = parseInt(planet['equilibrium temperature'] || '0', 10);
    const isConservative = planet['conservative sample flag'] === '1';
    const planetType = planet['planet type'] || '';

    if (!systemName || !planetName) continue;

    // Normalise system key (lowercase, spaces → hyphens)
    const systemKey = systemName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const planetKey = `${systemKey}-${planetName.toLowerCase()}`;

    if (seen.has(planetKey)) continue;
    seen.add(planetKey);

    // Ensure system exists
    if (!sysFacts.systems[systemKey]) {
      sysFacts.systems[systemKey] = { facts: [], tags: [] };
      stats.habitable.added++;
    }

    const systemEntry = sysFacts.systems[systemKey];

    // Add habitable tag if not already present
    if (!systemEntry.tags.includes('habitable')) {
      systemEntry.tags.push('habitable');
    }
    if (isConservative && !systemEntry.tags.includes('conservative-hz')) {
      systemEntry.tags.push('conservative-hz');
    }

    // Store ESI data as structured object under habitability key
    if (!systemEntry.habitability) {
      systemEntry.habitability = [];
    }

    // Avoid duplicate planet entries (idempotency)
    const alreadyHas = systemEntry.habitability.some(
      h => h.planet === planetName && h.system === systemName
    );
    if (!alreadyHas) {
      systemEntry.habitability.push({
        planet:       planetName,
        system:       systemName,
        type:         planetType,
        esi,
        flux,
        eqTemp:       temp,
        conservative: isConservative,
      });
      stats.habitable.fieldsFilled++;
    }
  }
}

// ---------------------------------------------------------------------------
// Update _meta blocks
// ---------------------------------------------------------------------------
eduContent._meta = {
  ...eduContent._meta,
  mergedAt: new Date().toISOString(),
  sources: [...new Set([...(eduContent._meta?.sources || []), 'NOIRLab', 'Open Exoplanet Catalogue'])],
};

cosmicObjs._meta = {
  ...cosmicObjs._meta,
  mergedAt:     new Date().toISOString(),
  totalObjects: Object.values(cosmicObjs)
    .filter(v => typeof v === 'object' && !v.generatedAt && !v.mergedAt)
    .reduce((acc, cat) => acc + Object.keys(cat).length, 0),
  sources: [...new Set([...(cosmicObjs._meta?.sources || []), 'NASA science.nasa.gov'])],
};

sysFacts._meta = {
  ...sysFacts._meta,
  mergedAt: new Date().toISOString(),
  sources: [...new Set([...(sysFacts._meta?.sources || []), 'IAU WGSN', 'Stellarium HEC'])],
};

// ---------------------------------------------------------------------------
// Write output files
// ---------------------------------------------------------------------------
console.log('\nWriting output files...');
writeJson(PATHS.educationalContent, eduContent);
console.log(`  Written: educational-content.json`);

writeJson(PATHS.educationalExtra, eduExtra);
console.log(`  Written: educational-extra.json`);

writeJson(PATHS.cosmicObjects, cosmicObjs);
console.log(`  Written: cosmic-objects.json`);

writeJson(PATHS.systemFacts, sysFacts);
console.log(`  Written: system-facts.json`);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
console.log('\n=== Merge Report ===');
const categories = [
  ['Constellations',           'constellations'],
  ['Exoplanets (OEC)',         'exoplanets'],
  ['Messier DSOs',             'messier'],
  ['Spacecraft',               'spacecraft'],
  ['Moons',                    'moons'],
  ['Comets',                   'comets'],
  ['Star etymologies',         'stars'],
  ['Habitable system entries', 'habitable'],
];

for (const [label, key] of categories) {
  const s = stats[key];
  console.log(
    `  ${label.padEnd(26)}: added=${String(s.added).padStart(4)}` +
    `  enriched=${String(s.enriched).padStart(4)}` +
    `  fields=${String(s.fieldsFilled).padStart(5)}`
  );
}

if (qualityWarnings.length > 0) {
  console.log(`\n=== Quality Warnings (>30% Latin chars in BG text) ===`);
  for (const w of qualityWarnings.slice(0, 40)) {
    console.log(`  WARN  ${w}`);
  }
  if (qualityWarnings.length > 40) {
    console.log(`  ... and ${qualityWarnings.length - 40} more warnings`);
  }
} else {
  console.log('\nNo quality warnings.');
}

console.log('\nDone.');
