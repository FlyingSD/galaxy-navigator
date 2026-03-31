#!/usr/bin/env node
/**
 * Generates src/data/dataIndex.ts — the unified canonical data index.
 *
 * Reads all data sources (JSON + TS), builds a single lookup table of
 * every navigable object with: canonical ID, EN name, BG name, type,
 * parent relationship, and which data files contain information about it.
 *
 * Validates the output with Zod schemas. Fails on any validation error.
 *
 * Usage: node scripts/build-data-index.mjs
 * Run:   after changing any data JSON or TS data file
 */

import { readFileSync, writeFileSync } from 'fs';
import { z } from 'zod';

// ─── Helpers ────────────────────────────────────────────────────

function toKebab(s) {
  return s
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9.-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function extractTsMap(content, pattern) {
  const result = {};
  for (const m of content.matchAll(pattern)) {
    result[m[1]] = m[2];
  }
  return result;
}

// ─── Zod Schema ─────────────────────────────────────────────────

const ObjectType = z.enum([
  'star', 'planet', 'moon', 'dwarf-planet', 'system',
  'constellation', 'dso', 'concept',
  'asteroid', 'comet', 'spacecraft', 'region',
  'meteor', 'phenomenon', 'structure', 'dark-universe',
  'star-type', 'galaxy-type', 'nebula-type', 'solar-activity',
  'orbital-mechanics', 'theoretical', 'earth-astronomy', 'hazard',
]);

const DataEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$|^[a-z0-9]$/, 'ID must be kebab-case ASCII'),
  en: z.string().min(1, 'English name required'),
  bg: z.string().min(1, 'Bulgarian name required'),
  type: ObjectType,
  parent: z.string().optional(),
  sources: z.array(z.string()).min(1, 'At least one source required'),
});

// ─── Load all data sources ──────────────────────────────────────

const eduContent = readJson('public/data/educational-content.json');
const eduExtra = readJson('public/data/educational-extra.json');
const systemFacts = readJson('public/data/system-facts.json');
const cosmicObjects = readJson('public/data/cosmic-objects.json');
const cosmicExtras = readJson('public/data/cosmic-extras.json');
const gaiaEnrichment = readJson('public/data/gaia-enrichment.json');
const exoplanetsJson = readJson('public/data/exoplanets.json');

const planetsTs = readFileSync('src/data/planets.ts', 'utf8');
const starSystemsTs = readFileSync('src/data/starSystems.ts', 'utf8');
const cosmicNamesBgTs = readFileSync('src/data/cosmicNamesBg.ts', 'utf8');
const constellationNamesTs = readFileSync('src/data/constellationNames.ts', 'utf8');

// ─── Extract TS data ────────────────────────────────────────────

// cosmicNamesBg: EN key → BG name
const cosmicKeyToBg = {};
for (const m of cosmicNamesBgTs.matchAll(/'([^']+)':\s*'([^']+)'/g)) {
  cosmicKeyToBg[m[1]] = m[2];
}

// planets: PascalCase name → BG name
const planetEntries = [];
for (const m of planetsTs.matchAll(/name:\s*'([^']+)'[\s\S]*?nameBg:\s*'([^']+)'/g)) {
  planetEntries.push({ en: m[1], bg: m[2] });
}

// starSystems: parse each system block individually
// Split by top-level keys: 'alpha-centauri': { ... }, 'sirius': { ... }
const starSystems = [];
const starSystemStars = [];
const starSystemExoplanets = [];

// Match each system block: 'id': { ... } or id: { ... } (both quoted and unquoted keys)
// Strategy: find each system id, then parse stars/planets within that block
const systemIdMatches = [...starSystemsTs.matchAll(/(?:'([a-z][\w-]*)'|([a-z][\w]*))\s*:\s*\{[\s\S]*?id:\s*'([^']+)'[\s\S]*?name:\s*'([^']+)'[\s\S]*?nameBg:\s*'([^']+)'/g)];
for (const m of systemIdMatches) {
  // m[1] = quoted key, m[2] = unquoted key, m[3] = id, m[4] = name, m[5] = nameBg
  starSystems.push({ id: m[3], en: m[4], bg: m[5] });
}

// For stars and planets, find ALL name+nameBg pairs and determine context
// Parse all individual object blocks with name+nameBg
const allNamePairs = [...starSystemsTs.matchAll(/\{\s*\n\s*name:\s*'([^']+)',\s*\n\s*nameBg:\s*'([^']+)'/g)];

// Determine if each is a star or exoplanet by checking what array it's in
// Strategy: find position of each "stars: [" and "planets: [" and match by position
const starsArrayStarts = [...starSystemsTs.matchAll(/stars:\s*\[/g)].map(m => m.index);
const planetsArrayStarts = [...starSystemsTs.matchAll(/planets:\s*\[/g)].map(m => m.index);
const systemStarts = [...starSystemsTs.matchAll(/(?:'([a-z][\w-]*)'|([a-z][\w]*))\s*:\s*\{/g)].map(m => ({ id: m[1] || m[2], index: m.index }));

function findCurrentSystem(pos) {
  let current = null;
  for (const s of systemStarts) {
    if (s.index <= pos) current = s.id;
    else break;
  }
  return current;
}

function isInStarsArray(pos) {
  // Find the nearest stars: [ before this position
  for (let i = starsArrayStarts.length - 1; i >= 0; i--) {
    if (starsArrayStarts[i] < pos) {
      // Check if there's a planets: [ between stars start and this pos
      const planetsAfterStars = planetsArrayStarts.find(p => p > starsArrayStarts[i] && p < pos);
      return !planetsAfterStars;
    }
  }
  return false;
}

for (const m of allNamePairs) {
  const pos = m.index;
  const systemId = findCurrentSystem(pos);
  const en = m[1];
  const bg = m[2];

  // Skip system-level entries (already captured above)
  if (starSystems.some(s => s.en === en)) continue;

  if (isInStarsArray(pos)) {
    starSystemStars.push({ systemId, en, bg });
  } else {
    starSystemExoplanets.push({ systemId, en, bg });
  }
}

// constellations: IAU abbr → BG name
const constellationEntries = [];
for (const m of constellationNamesTs.matchAll(/(\w{2,3}):\s*'([^']+)'/g)) {
  constellationEntries.push({ abbr: m[1], bg: m[2] });
}

// ─── Build the index ────────────────────────────────────────────

/** @type {Map<string, {id:string, en:string, bg:string, type:string, parent?:string, sources:string[]}>} */
const index = new Map();

function addEntry(id, en, bg, type, source, parent) {
  if (index.has(id)) {
    const existing = index.get(id);
    if (!existing.sources.includes(source)) {
      existing.sources.push(source);
    }
    // Fill in BG name if we have a better one
    if (bg && bg !== en && (existing.bg === existing.en || !existing.bg)) {
      existing.bg = bg;
    }
    return;
  }
  index.set(id, { id, en, bg: bg || en, type, sources: [source], ...(parent ? { parent } : {}) });
}

// ── Solar system objects from planets.ts ──

const SUN_ID = 'sun';
const PLANET_PARENTS = {
  Moon: 'earth', Phobos: 'mars', Deimos: 'mars',
  Io: 'jupiter', Europa: 'jupiter', Ganymede: 'jupiter', Callisto: 'jupiter',
  Mimas: 'saturn', Enceladus: 'saturn', Tethys: 'saturn', Dione: 'saturn',
  Rhea: 'saturn', Titan: 'saturn', Iapetus: 'saturn',
  Miranda: 'uranus', Ariel: 'uranus', Umbriel: 'uranus', Titania: 'uranus', Oberon: 'uranus',
  Triton: 'neptune', Charon: 'pluto',
};

const DWARF_PLANETS = new Set(['Ceres', 'Pluto', 'Eris', 'Haumea', 'Makemake']);
const STAR_NAMES = new Set(['Sun']);
const MOON_NAMES = new Set(Object.keys(PLANET_PARENTS));

for (const { en, bg } of planetEntries) {
  const id = toKebab(en);
  let type = 'planet';
  let parent;

  if (STAR_NAMES.has(en)) {
    type = 'star';
  } else if (MOON_NAMES.has(en)) {
    type = 'moon';
    parent = PLANET_PARENTS[en];
  } else if (DWARF_PLANETS.has(en)) {
    type = 'dwarf-planet';
  }

  addEntry(id, en, bg, type, 'planets.ts', parent);
}

// ── Curated star systems from starSystems.ts ──

for (const sys of starSystems) {
  addEntry(sys.id, sys.en, sys.bg, 'system', 'starSystems.ts');
}

for (const star of starSystemStars) {
  const id = toKebab(star.en);
  addEntry(id, star.en, star.bg, 'star', 'starSystems.ts', star.systemId);
}

for (const exo of starSystemExoplanets) {
  const id = toKebab(exo.en);
  addEntry(id, exo.en, exo.bg, 'planet', 'starSystems.ts', exo.systemId);
}

// ── Constellations ──

for (const { abbr, bg } of constellationEntries) {
  // Constellation ID = lowercase abbreviation
  addEntry(abbr.toLowerCase(), abbr, bg, 'constellation', 'constellationNames.ts');
}

// ── Cosmic objects (with BG names from cosmicNamesBg.ts) ──

const COSMIC_TYPE_MAP = {
  asteroids: 'asteroid', comets: 'comet', beltsAndRegions: 'region',
  meteors: 'meteor', darkUniverse: 'dark-universe', phenomena: 'phenomenon',
  structures: 'structure', spacecraft: 'spacecraft', dwarfPlanets: 'dwarf-planet',
  deepSky: 'dso', moons: 'moon',
};

for (const [cat, records] of Object.entries(cosmicObjects)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  const type = COSMIC_TYPE_MAP[cat] || 'concept';
  for (const [key, entry] of Object.entries(records)) {
    const bg = cosmicKeyToBg[key] || entry.id || key;
    addEntry(key, entry.id || key, bg, type, 'cosmic-objects.json');
  }
}

// ── Cosmic extras ──

const COSMIC_EXTRA_TYPE_MAP = {
  starTypes: 'star-type', galaxyTypes: 'galaxy-type',
  nebulaeAndClusters: 'nebula-type', solarActivity: 'solar-activity',
  orbitalMechanics: 'orbital-mechanics', theoretical: 'theoretical',
  earthAstronomy: 'earth-astronomy', hazards: 'hazard',
};

for (const [cat, records] of Object.entries(cosmicExtras)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  const type = COSMIC_EXTRA_TYPE_MAP[cat] || 'concept';
  for (const [key, entry] of Object.entries(records)) {
    const bg = cosmicKeyToBg[key] || entry.id || key;
    addEntry(key, entry.id || key, bg, type, 'cosmic-extras.json');
  }
}

// ── Educational content (adds sources to existing entries) ──

for (const [cat, records] of Object.entries(eduContent)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  for (const key of Object.keys(records)) {
    if (index.has(key)) {
      const entry = index.get(key);
      if (!entry.sources.includes('educational-content.json')) {
        entry.sources.push('educational-content.json');
      }
    } else if (index.has(key.toLowerCase())) {
      const entry = index.get(key.toLowerCase());
      if (!entry.sources.includes('educational-content.json')) {
        entry.sources.push('educational-content.json');
      }
    }
    // Don't create entries for edu-only keys without BG names
  }
}

for (const [cat, records] of Object.entries(eduExtra)) {
  if (cat === '_meta' || typeof records !== 'object' || Array.isArray(records)) continue;
  for (const key of Object.keys(records)) {
    if (index.has(key)) {
      const entry = index.get(key);
      if (!entry.sources.includes('educational-extra.json')) {
        entry.sources.push('educational-extra.json');
      }
    }
  }
}

// ── Named stars from starnames.json (602 with proper names) ──
// These are clickable in the galaxy view and can open Codex

const starnamesJson = readJson('public/data/starnames.json');
for (const [hip, star] of Object.entries(starnamesJson)) {
  if (!star.name || star.name.trim() === '') continue;
  const name = star.name.trim();
  const id = toKebab(name);
  if (!id || index.has(id)) continue; // curated systems already have priority
  addEntry(id, name, name, 'star', 'starnames.json');
}

// ── Exoplanet systems from exoplanets.json (4560 systems) ──
// Catalog names are the same in EN and BG (e.g., "KOI-351" = "KOI-351")

// Known duplicates: NASA system ID → curated system ID
const EXOPLANET_TO_CURATED = {
  'proxima-cen': 'alpha-centauri',
};
const aliasMapManual = new Map();

for (const sys of exoplanetsJson) {
  const id = sys.id;
  if (!id) continue;

  // Redirect known duplicates to curated system
  const canonicalId = EXOPLANET_TO_CURATED[id] || id;

  // Only add if not already present (curated systems take priority)
  if (!index.has(canonicalId)) {
    addEntry(canonicalId, sys.name || id, sys.name || id, 'system', 'exoplanets.json');
  } else {
    const existing = index.get(canonicalId);
    if (!existing.sources.includes('exoplanets.json')) {
      existing.sources.push('exoplanets.json');
    }
  }

  // If this was a redirect, also register the original ID as alias
  if (canonicalId !== id) {
    aliasMapManual.set(id, canonicalId);
  }

  // Add individual exoplanets from the system
  if (sys.planets && Array.isArray(sys.planets)) {
    for (const planet of sys.planets) {
      if (!planet.name) continue;
      const planetId = toKebab(planet.name);
      if (!index.has(planetId)) {
        addEntry(planetId, planet.name, planet.name, 'planet', 'exoplanets.json', canonicalId);
      }
    }
  }
}

// ── system-facts.json (adds source, creates entry if missing) ──

if (systemFacts.systems) {
  for (const key of Object.keys(systemFacts.systems)) {
    const resolved = EXOPLANET_TO_CURATED[key] || key;
    if (resolved !== key) aliasMapManual.set(key, resolved);
    if (index.has(resolved)) {
      const entry = index.get(resolved);
      if (!entry.sources.includes('system-facts.json')) {
        entry.sources.push('system-facts.json');
      }
    } else {
      addEntry(resolved, key, key, 'system', 'system-facts.json');
    }
  }
}

// ── gaia-enrichment.json (adds source, creates entry if missing) ──

if (gaiaEnrichment.systems) {
  for (const key of Object.keys(gaiaEnrichment.systems)) {
    const resolved = EXOPLANET_TO_CURATED[key] || key;
    if (resolved !== key) aliasMapManual.set(key, resolved);
    if (index.has(resolved)) {
      const entry = index.get(resolved);
      if (!entry.sources.includes('gaia-enrichment.json')) {
        entry.sources.push('gaia-enrichment.json');
      }
    } else {
      addEntry(resolved, key, key, 'system', 'gaia-enrichment.json');
    }
  }
}

// ── Concepts from educational-content.json ──

if (eduContent.concepts) {
  for (const [key, entry] of Object.entries(eduContent.concepts)) {
    if (!index.has(key)) {
      const bg = cosmicKeyToBg[key] || entry.id || key;
      addEntry(key, entry.id || key, bg, 'concept', 'educational-content.json');
    }
  }
}

// ─── Moon parent fixup ──────────────────────────────────────────
// Moons in cosmic-objects.json might not have parents set

const COSMIC_MOON_PARENTS = {
  io: 'jupiter', europa: 'jupiter', ganymede: 'jupiter', callisto: 'jupiter',
  titan: 'saturn', enceladus: 'saturn', mimas: 'saturn', tethys: 'saturn',
  dione: 'saturn', rhea: 'saturn', iapetus: 'saturn', hyperion: 'saturn',
  phoebe: 'saturn', janus: 'saturn', epimetheus: 'saturn', pan: 'saturn',
  miranda: 'uranus', ariel: 'uranus', umbriel: 'uranus', titania: 'uranus', oberon: 'uranus',
  triton: 'neptune', proteus: 'neptune', nereid: 'neptune',
  charon: 'pluto', nix: 'pluto', hydra: 'pluto',
  phobos: 'mars', deimos: 'mars',
};

for (const [moonId, parentId] of Object.entries(COSMIC_MOON_PARENTS)) {
  if (index.has(moonId) && !index.get(moonId).parent) {
    index.get(moonId).parent = parentId;
  }
}

// ─── Build alias map (alternate name → canonical ID) ────────────
// Only human-readable aliases: planet-name prefixes that differ from system name

const aliasMap = new Map(); // kebab alias → canonical ID

for (const sys of exoplanetsJson) {
  if (!sys.planets) continue;
  for (const p of sys.planets) {
    const parts = p.name.match(/^(.+?)\s+([a-z]|[A-Z])$/i);
    if (!parts) continue;
    const prefix = parts[1];
    if (prefix.toLowerCase() !== sys.name.toLowerCase()) {
      const aliasId = toKebab(prefix);
      if (aliasId && aliasId !== sys.id && !index.has(aliasId)) {
        aliasMap.set(aliasId, sys.id);
      }
    }
  }
}

// Also add starSystems.ts star names as aliases to their system
for (const star of starSystemStars) {
  const aliasId = toKebab(star.en);
  if (aliasId && !index.has(aliasId)) {
    // Don't overwrite existing entries, just add as alias
  }
  // Also add the star name itself as alias to its system
  aliasMap.set(aliasId, star.systemId);
}

// Merge manual aliases
for (const [k, v] of aliasMapManual) {
  aliasMap.set(k, v);
}

console.log(`Built ${aliasMap.size} system aliases.`);

// ─── Validate with Zod ─────────────────────────────────────────

console.log(`\nValidating ${index.size} entries with Zod...\n`);

let errors = 0;
let warnings = 0;

for (const [id, entry] of index) {
  const result = DataEntrySchema.safeParse(entry);
  if (!result.success) {
    console.error(`  ✗ ${id}: ${result.error.issues.map(i => i.message).join(', ')}`);
    errors++;
  }

  // Cross-validate parent references
  if (entry.parent && !index.has(entry.parent)) {
    console.warn(`  ⚠ ${id}: parent "${entry.parent}" not found in index`);
    warnings++;
  }
}

// Check for duplicate BG names (would break reverse lookup)
const bgNameMap = new Map();
for (const [id, entry] of index) {
  if (bgNameMap.has(entry.bg)) {
    const otherId = bgNameMap.get(entry.bg);
    // Only warn if they're different types (same name, different thing)
    if (index.get(otherId).type !== entry.type) {
      console.warn(`  ⚠ Duplicate BG name "${entry.bg}": ${otherId} (${index.get(otherId).type}) vs ${id} (${entry.type})`);
      warnings++;
    }
  } else {
    bgNameMap.set(entry.bg, id);
  }
}

console.log(`\n  Entries: ${index.size}`);
console.log(`  Errors: ${errors}`);
console.log(`  Warnings: ${warnings}`);

if (errors > 0) {
  console.error('\n✗ Validation FAILED. Fix errors above before proceeding.');
  process.exit(1);
}

// ─── Generate TypeScript output ─────────────────────────────────

// Build sorted entries
const sorted = [...index.entries()].sort(([a], [b]) => a.localeCompare(b));

// Build type union from actual types used
const usedTypes = [...new Set(sorted.map(([, e]) => e.type))].sort();

let output = `// AUTO-GENERATED by scripts/build-data-index.mjs — do not edit manually.
// Run: node scripts/build-data-index.mjs

export type ObjectType =
  | ${usedTypes.map(t => `'${t}'`).join('\n  | ')};

export interface DataEntry {
  readonly id: string;
  readonly en: string;
  readonly bg: string;
  readonly type: ObjectType;
  readonly parent?: string;
  readonly sources: readonly string[];
}

/**
 * Canonical data index — every navigable object with BG name.
 * ${index.size} entries from ${new Set(sorted.flatMap(([, e]) => e.sources)).size} data sources.
 */
export const DATA_INDEX: Record<string, DataEntry> = {\n`;

for (const [id, entry] of sorted) {
  const parent = entry.parent ? `, parent: '${entry.parent}'` : '';
  const sources = entry.sources.map(s => `'${s}'`).join(', ');
  output += `  '${id}': { id: '${id}', en: '${entry.en.replace(/'/g, "\\'")}', bg: '${entry.bg.replace(/'/g, "\\'")}', type: '${entry.type}'${parent}, sources: [${sources}] },\n`;
}

output += `};\n\n`;

// Reverse lookup: BG name → canonical ID (skip duplicates — first match wins)
output += `/** Reverse lookup: Bulgarian name → canonical ID */\nexport const BG_TO_ID: Record<string, string> = {\n`;
const bgSeen = new Set();
for (const [id, entry] of sorted) {
  if (entry.bg !== entry.en && !bgSeen.has(entry.bg)) {
    output += `  '${entry.bg.replace(/'/g, "\\'")}': '${id}',\n`;
    bgSeen.add(entry.bg);
  }
}
output += `};\n\n`;

// Alias map: alternate name → canonical system ID
output += `/** System aliases: alternate name → canonical ID (e.g., Kepler-90 → koi-351) */\nexport const ALIASES: Record<string, string> = {\n`;
const sortedAliases = [...aliasMap.entries()].sort(([a], [b]) => a.localeCompare(b));
for (const [alias, canonicalId] of sortedAliases) {
  output += `  '${alias}': '${canonicalId}',\n`;
}
output += `};\n\n`;

// Lookup function
output += `/** Resolve any input (EN name, BG name, or ID) to canonical ID */
export function resolveId(input: string): string | null {
  // 1. Direct ID match
  if (DATA_INDEX[input]) return input;

  // 2. Kebab-case match (spaces → dashes, +/- preserved as -, lowercase)
  const kebab = input.toLowerCase().replace(/[+]/g, '-').replace(/[\\s_]+/g, '-').replace(/[^a-z0-9\\u0400-\\u04ff.-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (DATA_INDEX[kebab]) return kebab;

  // 3. BG name match
  if (BG_TO_ID[input]) return BG_TO_ID[input];

  // 4. Catalog number patterns: "HR 1234" → "hr-1234", "HD 56789" → "hd-56789"
  const catalogMatch = input.match(/^(HR|HD|GJ|HIP|TOI|KOI|TIC|K2|HAT-P|WASP|Kepler|TRAPPIST|L|LHS|Ross|Wolf|Lalande|Barnard)(?:[\\s-]+)(\\d+.*)$/i);
  if (catalogMatch) {
    const prefix = catalogMatch[1].toLowerCase();
    const num = catalogMatch[2].toLowerCase().replace(/\\s+/g, '-');
    const catalogId = prefix + '-' + num;
    if (DATA_INDEX[catalogId]) return catalogId;
  }

  // 5. Alias match (e.g., Kepler-90 → koi-351)
  if (ALIASES[kebab]) return ALIASES[kebab];

  // 6. EN name match (scan for exact en field match)
  for (const [id, entry] of Object.entries(DATA_INDEX)) {
    if (entry.en === input || entry.en.toLowerCase() === input.toLowerCase()) return id;
  }

  // 7. Partial match — strip known suffixes/prefixes for alias resolution
  //    e.g., "Proxima Centauri b" → try removing middle words → "proxima-b"
  const words = input.split(/\\s+/);
  if (words.length >= 3) {
    // Try first + last word (e.g., "Proxima Centauri b" → "proxima-b")
    const shortId = (words[0] + '-' + words[words.length - 1]).toLowerCase();
    if (DATA_INDEX[shortId]) return shortId;
  }

  return null;
}

/** Get entry by any identifier */
export function getEntry(input: string): DataEntry | null {
  const id = resolveId(input);
  return id ? DATA_INDEX[id] : null;
}

/** Get all children of a parent */
export function getChildren(parentId: string): DataEntry[] {
  return Object.values(DATA_INDEX).filter(e => e.parent === parentId);
}

/** Get all entries of a specific type */
export function getByType(type: ObjectType): DataEntry[] {
  return Object.values(DATA_INDEX).filter(e => e.type === type);
}
`;

writeFileSync('src/data/dataIndex.ts', output, 'utf8');

console.log(`\n✓ Generated src/data/dataIndex.ts (${index.size} entries)`);

// ─── Stats ──────────────────────────────────────────────────────

const typeCounts = {};
for (const [, entry] of index) {
  typeCounts[entry.type] = (typeCounts[entry.type] || 0) + 1;
}

console.log('\nBy type:');
for (const [type, count] of Object.entries(typeCounts).sort(([, a], [, b]) => b - a)) {
  console.log(`  ${type}: ${count}`);
}

const sourceCounts = {};
for (const [, entry] of index) {
  for (const src of entry.sources) {
    sourceCounts[src] = (sourceCounts[src] || 0) + 1;
  }
}

console.log('\nBy source:');
for (const [src, count] of Object.entries(sourceCounts).sort(([, a], [, b]) => b - a)) {
  console.log(`  ${src}: ${count}`);
}
