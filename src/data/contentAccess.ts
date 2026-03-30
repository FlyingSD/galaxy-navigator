// Unified data access layer for all educational content.
// Lazy-loads JSON files on first access, caches in memory.
// Components use hooks (useSystemData, etc.) — they don't know about JSON files.
//
// NOT connected to any UI yet — just the data plumbing.

import { BG_TO_COSMIC_KEY } from './cosmicNamesBg';
import { STAR_SYSTEMS } from './starSystems';
import { PLANETS as PLANET_DATA } from './planets';

/** Resolve an ID that might be Bulgarian to an English key */
function resolveKey(id: string): string {
  // Already English (ASCII) — pass through
  if (/^[a-z0-9\-_]+$/i.test(id)) return id;
  // Planets: БГ → EN name
  const planet = PLANET_DATA.find(p => p.nameBg === id);
  if (planet) return planet.name.toLowerCase();
  // Cosmic objects: БГ → EN key
  if (BG_TO_COSMIC_KEY[id]) return BG_TO_COSMIC_KEY[id];
  // Star systems: БГ → system id
  for (const sys of Object.values(STAR_SYSTEMS)) {
    if (sys.nameBg === id) return sys.id;
  }
  // Default kebab-case
  return id.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Wikipedia-sourced educational content */
export interface EducationalEntry {
  id: string;
  lang: 'bg' | 'en';
  description: string;
  thumbnail: string | null;
  intro?: string;
  mythology?: string;
  discovery?: string;
  characteristics?: string;
  observation?: string;
  features?: string;
  habitability?: string;
}

/** Generated fact + tags from NASA numeric data */
export interface SystemFacts {
  facts: string[];
  tags: string[];
}

/** Gaia DR3 enrichment data */
export interface GaiaData {
  gaiaSourceId: number;
  teff: number | null;
  logg: number | null;
  metallicity: number | null;
  radius: number | null;
  age: number | null;
  ageLower: number | null;
  ageUpper: number | null;
  mass: number | null;
  evolStage: number | null;
  activity: number | null;
  alphaFe: number | null;
  siFe: number | null;
  mgFe: number | null;
  caFe: number | null;
  feFe: number | null;
  facts: string[];
}

/** Stellarium sky culture data */
export interface SkyCulture {
  name: string;
  nameBg?: string;
  description: string;
  descriptionBg?: string;
  constellationNames?: Record<string, string>;
}

/** Unified system data — everything about a star system in one place */
export interface SystemContent {
  id: string;
  name: string;
  // NASA core data (from exoplanets.json / starSystems.ts)
  distance: number | null;
  distanceLy: number | null;
  starCount: number | null;
  planetCount: number;
  hasHabitable: boolean;
  // Educational text (Wikipedia)
  intro: string | null;
  mythology: string | null;
  discovery: string | null;
  characteristics: string | null;
  description: string | null;
  thumbnail: string | null;
  lang: 'bg' | 'en' | null;
  // Generated facts (from numeric data)
  facts: string[];
  tags: string[];
  // Gaia enrichment
  gaia: GaiaData | null;
}

/** Unified constellation data */
export interface ConstellationContent {
  abbr: string;
  nameBg: string;
  nameEn: string;
  // Educational text
  intro: string | null;
  mythology: string | null;
  discovery: string | null;
  observation: string | null;
  features: string | null;
  description: string | null;
  thumbnail: string | null;
  lang: 'bg' | 'en' | null;
  // Cross-cultural mythology from Stellarium
  culturalMythology: Record<string, { name: string; nameBg?: string; descriptionBg?: string; constellationName?: string }>;
}

/** Unified solar system planet data */
export interface PlanetContent {
  id: string;
  nameBg: string;
  nameEn: string;
  // Educational text
  intro: string | null;
  mythology: string | null;
  discovery: string | null;
  characteristics: string | null;
  observation: string | null;
  features: string | null;
  description: string | null;
  thumbnail: string | null;
  lang: 'bg' | 'en' | null;
}

/** Deep sky object data */
export interface DSOContent {
  id: string;
  name: string;
  intro: string | null;
  discovery: string | null;
  characteristics: string | null;
  features: string | null;
  description: string | null;
  thumbnail: string | null;
}

/** Astronomical concept data */
export interface ConceptContent {
  id: string;
  intro: string | null;
  characteristics: string | null;
  discovery: string | null;
  description: string | null;
  thumbnail: string | null;
  lang: 'bg' | 'en' | null;
}

// ---------------------------------------------------------------------------
// JSON file structure types (raw data from files)
// ---------------------------------------------------------------------------

interface RawEducationalContent {
  _meta: { totalObjects: number };
  solarSystem: Record<string, EducationalEntry>;
  constellations: Record<string, EducationalEntry>;
  stars: Record<string, EducationalEntry>;
  exoplanets: Record<string, EducationalEntry>;
  concepts: Record<string, EducationalEntry>;
}

interface RawExtraContent {
  _meta: { totalObjects: number };
  constellations: Record<string, EducationalEntry>;
  deepSkyObjects: Record<string, EducationalEntry>;
  exoplanets: Record<string, EducationalEntry>;
}

interface RawSystemFacts {
  _meta: { totalSystems: number; totalFacts: number };
  systems: Record<string, SystemFacts>;
}

interface RawGaiaEnrichment {
  _meta: { totalEnriched: number; totalFacts: number };
  systems: Record<string, GaiaData>;
}

interface RawStellariumMythology {
  _meta: { cultures: string[] };
  cultures: Record<string, SkyCulture>;
}

interface RawCosmicObjects {
  _meta: { generatedAt: string; sources: string[]; totalObjects: number };
  asteroids: Record<string, EducationalEntry>;
  comets: Record<string, EducationalEntry>;
  beltsAndRegions: Record<string, EducationalEntry>;
  meteors: Record<string, EducationalEntry>;
  darkUniverse: Record<string, EducationalEntry>;
  phenomena: Record<string, EducationalEntry>;
  structures: Record<string, EducationalEntry>;
  spacecraft: Record<string, EducationalEntry>;
  dwarfPlanets: Record<string, EducationalEntry>;
  deepSky: Record<string, EducationalEntry>;
  moons: Record<string, EducationalEntry>;
}

interface RawCosmicExtras {
  _meta: { generatedAt: string; sources: string[]; totalObjects: number };
  starTypes: Record<string, EducationalEntry>;
  galaxyTypes: Record<string, EducationalEntry>;
  nebulaeAndClusters: Record<string, EducationalEntry>;
  solarActivity: Record<string, EducationalEntry>;
  orbitalMechanics: Record<string, EducationalEntry>;
  theoretical: Record<string, EducationalEntry>;
  earthAstronomy: Record<string, EducationalEntry>;
  hazards: Record<string, EducationalEntry>;
}

// ---------------------------------------------------------------------------
// Lazy-loading cache
// ---------------------------------------------------------------------------

let _educationalContent: RawEducationalContent | null = null;
let _extraContent: RawExtraContent | null = null;
let _systemFacts: RawSystemFacts | null = null;
let _gaiaEnrichment: RawGaiaEnrichment | null = null;
let _stellariumMythology: RawStellariumMythology | null = null;
let _cosmicObjects: RawCosmicObjects | null = null;
let _cosmicExtras: RawCosmicExtras | null = null;

// Loading promises (prevent duplicate fetches)
let _loadingEducational: Promise<RawEducationalContent> | null = null;
let _loadingExtra: Promise<RawExtraContent> | null = null;
let _loadingFacts: Promise<RawSystemFacts> | null = null;
let _loadingGaia: Promise<RawGaiaEnrichment> | null = null;
let _loadingStellarium: Promise<RawStellariumMythology> | null = null;
let _loadingCosmicObjects: Promise<RawCosmicObjects> | null = null;
let _loadingCosmicExtras: Promise<RawCosmicExtras> | null = null;

async function loadJSON<T>(path: string): Promise<T> {
  const res = await fetch(path);
  return res.json() as Promise<T>;
}

async function getEducationalContent(): Promise<RawEducationalContent> {
  if (_educationalContent) return _educationalContent;
  _loadingEducational ??= loadJSON<RawEducationalContent>('/data/educational-content.json');
  _educationalContent = await _loadingEducational;
  _loadingEducational = null;
  return _educationalContent;
}

async function getExtraContent(): Promise<RawExtraContent> {
  if (_extraContent) return _extraContent;
  _loadingExtra ??= loadJSON<RawExtraContent>('/data/educational-extra.json');
  _extraContent = await _loadingExtra;
  _loadingExtra = null;
  return _extraContent;
}

async function getSystemFacts(): Promise<RawSystemFacts> {
  if (_systemFacts) return _systemFacts;
  _loadingFacts ??= loadJSON<RawSystemFacts>('/data/system-facts.json');
  _systemFacts = await _loadingFacts;
  _loadingFacts = null;
  return _systemFacts;
}

async function getGaiaEnrichment(): Promise<RawGaiaEnrichment> {
  if (_gaiaEnrichment) return _gaiaEnrichment;
  _loadingGaia ??= loadJSON<RawGaiaEnrichment>('/data/gaia-enrichment.json');
  _gaiaEnrichment = await _loadingGaia;
  _loadingGaia = null;
  return _gaiaEnrichment;
}

async function getStellariumMythology(): Promise<RawStellariumMythology> {
  if (_stellariumMythology) return _stellariumMythology;
  _loadingStellarium ??= loadJSON<RawStellariumMythology>('/data/stellarium-mythology.json');
  _stellariumMythology = await _loadingStellarium;
  _loadingStellarium = null;
  return _stellariumMythology;
}

async function getCosmicObjectsData(): Promise<RawCosmicObjects> {
  if (_cosmicObjects) return _cosmicObjects;
  _loadingCosmicObjects ??= loadJSON<RawCosmicObjects>('/data/cosmic-objects.json');
  _cosmicObjects = await _loadingCosmicObjects;
  _loadingCosmicObjects = null;
  return _cosmicObjects;
}

async function getCosmicExtrasData(): Promise<RawCosmicExtras> {
  if (_cosmicExtras) return _cosmicExtras;
  _loadingCosmicExtras ??= loadJSON<RawCosmicExtras>('/data/cosmic-extras.json');
  _cosmicExtras = await _loadingCosmicExtras;
  _loadingCosmicExtras = null;
  return _cosmicExtras;
}

// ---------------------------------------------------------------------------
// Public API — unified data access
// ---------------------------------------------------------------------------

/**
 * Get unified content for a star system (exoplanet host or curated star).
 * Merges data from: educational-content, system-facts, gaia-enrichment.
 */
export async function getSystemContent(systemId: string): Promise<SystemContent | null> {
  const [edu, extra, facts, gaia] = await Promise.all([
    getEducationalContent(),
    getExtraContent(),
    getSystemFacts(),
    getGaiaEnrichment(),
  ]);

  // Find educational content (check stars, exoplanets in both files)
  // Try both dash and underscore formats (extra.exoplanets uses underscores)
  const underscored = systemId.replace(/-/g, '_');
  const eduEntry =
    edu.stars[systemId] ?? edu.exoplanets[systemId] ??
    extra.exoplanets[systemId] ?? extra.exoplanets[underscored] ?? null;

  const factsEntry = facts.systems[systemId] ?? null;
  const gaiaEntry = gaia.systems[systemId] ?? null;

  // Combine all facts
  const allFacts = [...(factsEntry?.facts ?? []), ...(gaiaEntry?.facts ?? [])];

  return {
    id: systemId,
    name: eduEntry?.id ?? systemId,
    distance: null, // filled by caller from UnifiedSystem
    distanceLy: null,
    starCount: null,
    planetCount: 0,
    hasHabitable: false,
    intro: eduEntry?.intro ?? null,
    mythology: eduEntry?.mythology ?? null,
    discovery: eduEntry?.discovery ?? null,
    characteristics: eduEntry?.characteristics ?? null,
    description: eduEntry?.description ?? null,
    thumbnail: eduEntry?.thumbnail ?? null,
    lang: eduEntry?.lang ?? null,
    facts: allFacts,
    tags: factsEntry?.tags ?? [],
    gaia: gaiaEntry,
  };
}

/**
 * Get unified content for a constellation.
 * Merges data from: educational-content, educational-extra, stellarium-mythology.
 */
export async function getConstellationContent(abbr: string): Promise<ConstellationContent | null> {
  const [edu, extra, stellarium] = await Promise.all([
    getEducationalContent(),
    getExtraContent(),
    getStellariumMythology(),
  ]);

  // Try edu (IAU abbr keys), then extra (lowercase full name keys with underscores)
  let eduEntry = edu.constellations[abbr] ?? null;
  if (!eduEntry) {
    // extra uses lowercase full names: "ophiuchus", "canis_minor", etc.
    // Try direct, then scan by id field which has capitalized English name
    const abbrLower = abbr.toLowerCase();
    eduEntry = extra.constellations[abbrLower] ?? null;
    if (!eduEntry) {
      for (const [key, entry] of Object.entries(extra.constellations)) {
        if (entry.id?.toLowerCase() === abbrLower || key === abbrLower) {
          eduEntry = entry;
          break;
        }
      }
    }
  }

  // Collect cross-cultural mythology from Stellarium
  const culturalMythology: Record<string, { name: string; nameBg?: string; descriptionBg?: string; constellationName?: string }> = {};
  for (const [cultureId, culture] of Object.entries(stellarium.cultures)) {
    if (!culture.descriptionBg && !culture.description) continue;
    // Find what this culture calls this constellation
    const conKey = Object.keys(culture.constellationNames ?? {}).find((k) => k.endsWith(` ${abbr}`));
    const conName = conKey ? (culture.constellationNames as Record<string, string>)[conKey] : undefined;
    culturalMythology[cultureId] = {
      name: culture.name,
      nameBg: culture.nameBg,
      descriptionBg: culture.descriptionBg ?? undefined,
      constellationName: conName,
    };
  }

  return {
    abbr,
    nameBg: '',
    nameEn: '',
    intro: eduEntry?.intro ?? null,
    mythology: eduEntry?.mythology ?? null,
    discovery: eduEntry?.discovery ?? null,
    observation: eduEntry?.observation ?? null,
    features: eduEntry?.features ?? null,
    description: eduEntry?.description ?? null,
    thumbnail: eduEntry?.thumbnail ?? null,
    lang: eduEntry?.lang ?? null,
    culturalMythology,
  };
}

/**
 * Get unified content for a solar system planet.
 * Falls back to cosmic-objects for dwarf planets / moons not in edu.solarSystem.
 */
export async function getPlanetContent(planetId: string): Promise<PlanetContent | null> {
  const id = resolveKey(planetId);
  const edu = await getEducationalContent();
  const entry = edu.solarSystem[id] ?? null;
  if (entry) {
    return {
      id: planetId, nameBg: '', nameEn: '',
      intro: entry.intro ?? null, mythology: entry.mythology ?? null,
      discovery: entry.discovery ?? null, characteristics: entry.characteristics ?? null,
      observation: entry.observation ?? null, features: entry.features ?? null,
      description: entry.description ?? null, thumbnail: entry.thumbnail ?? null,
      lang: entry.lang ?? null,
    };
  }

  // Fallback: dwarf planets and moons live in cosmic-objects.json
  const cosmic = await getCosmicObjectContent(planetId);
  if (cosmic) {
    return {
      id: planetId, nameBg: '', nameEn: '',
      intro: cosmic.intro, mythology: null, discovery: cosmic.discovery,
      characteristics: cosmic.characteristics, observation: null,
      features: null, description: cosmic.description,
      thumbnail: cosmic.thumbnail, lang: cosmic.lang,
    };
  }
  return null;
}

/**
 * Get content for a deep sky object (nebula, galaxy, cluster).
 */
export async function getDSOContent(dsoId: string): Promise<DSOContent | null> {
  const extra = await getExtraContent();
  // Try both dash and underscore formats (UI sends dashes, JSON uses underscores)
  const dashed = dsoId.replace(/_/g, '-');
  const underscored = dsoId.replace(/-/g, '_');
  const entry = extra.deepSkyObjects[dsoId] ?? extra.deepSkyObjects[underscored] ?? extra.deepSkyObjects[dashed] ?? null;
  if (!entry) return null;

  return {
    id: dsoId,
    name: entry.id,
    intro: entry.intro ?? null,
    discovery: entry.discovery ?? null,
    characteristics: entry.characteristics ?? null,
    features: entry.features ?? null,
    description: entry.description ?? null,
    thumbnail: entry.thumbnail ?? null,
  };
}

/**
 * Get content for an astronomical concept.
 */
export async function getConceptContent(conceptId: string): Promise<ConceptContent | null> {
  const id = resolveKey(conceptId);
  const edu = await getEducationalContent();
  const entry = edu.concepts[id] ?? null;
  if (!entry) return null;

  return {
    id: conceptId,
    intro: entry.intro ?? null,
    characteristics: entry.characteristics ?? null,
    discovery: entry.discovery ?? null,
    description: entry.description ?? null,
    thumbnail: entry.thumbnail ?? null,
    lang: entry.lang ?? null,
  };
}

/**
 * Get all Stellarium sky cultures.
 */
export async function getSkyCultures(): Promise<Record<string, SkyCulture>> {
  const data = await getStellariumMythology();
  return data.cultures;
}

/**
 * Get facts + tags for a specific system (lightweight, no Wikipedia text).
 * Useful for quiz generator and quick tooltips.
 */
export async function getQuickFacts(
  systemId: string,
): Promise<{ facts: string[]; tags: string[] } | null> {
  const [facts, gaia] = await Promise.all([getSystemFacts(), getGaiaEnrichment()]);

  const factsEntry = facts.systems[systemId];
  const gaiaEntry = gaia.systems[systemId];

  if (!factsEntry && !gaiaEntry) return null;

  return {
    facts: [...(factsEntry?.facts ?? []), ...(gaiaEntry?.facts ?? [])],
    tags: factsEntry?.tags ?? [],
  };
}

/**
 * Search across all content by keyword (case-insensitive).
 * Returns matching IDs grouped by type.
 */
export async function searchContent(query: string): Promise<{
  systems: string[];
  constellations: string[];
  planets: string[];
  dsos: string[];
  concepts: string[];
  cosmicObjects: string[];
}> {
  const [edu, extra, cosmicObj, cosmicExt] = await Promise.all([
    getEducationalContent(),
    getExtraContent(),
    getCosmicObjectsData(),
    getCosmicExtrasData(),
  ]);

  const q = query.toLowerCase();
  const match = (entry: EducationalEntry | undefined) =>
    entry != null &&
    (entry.intro?.toLowerCase().includes(q) ||
      entry.description?.toLowerCase().includes(q) ||
      entry.id?.toLowerCase().includes(q));

  const matchRecord = (rec: Record<string, EducationalEntry>) =>
    Object.keys(rec).filter((id) => match(rec[id]));

  // All cosmic-objects categories merged into one flat list
  const cosmicObjectIds = [
    ...matchRecord(cosmicObj.asteroids),
    ...matchRecord(cosmicObj.comets),
    ...matchRecord(cosmicObj.beltsAndRegions),
    ...matchRecord(cosmicObj.meteors),
    ...matchRecord(cosmicObj.darkUniverse),
    ...matchRecord(cosmicObj.phenomena),
    ...matchRecord(cosmicObj.structures),
    ...matchRecord(cosmicObj.spacecraft),
    ...matchRecord(cosmicObj.dwarfPlanets),
    ...matchRecord(cosmicObj.moons),
    ...matchRecord(cosmicExt.starTypes),
    ...matchRecord(cosmicExt.galaxyTypes),
    ...matchRecord(cosmicExt.nebulaeAndClusters),
    ...matchRecord(cosmicExt.solarActivity),
    ...matchRecord(cosmicExt.orbitalMechanics),
    ...matchRecord(cosmicExt.theoretical),
    ...matchRecord(cosmicExt.earthAstronomy),
    ...matchRecord(cosmicExt.hazards),
  ];

  return {
    systems: [
      ...Object.keys(edu.stars).filter((id) => match(edu.stars[id])),
      ...Object.keys(edu.exoplanets).filter((id) => match(edu.exoplanets[id])),
      ...Object.keys(extra.exoplanets).filter((id) => match(extra.exoplanets[id])),
    ],
    constellations: [
      ...Object.keys(edu.constellations).filter((id) => match(edu.constellations[id])),
      ...Object.keys(extra.constellations).filter((id) => match(extra.constellations[id])),
    ],
    planets: Object.keys(edu.solarSystem).filter((id) => match(edu.solarSystem[id])),
    dsos: Object.keys(extra.deepSkyObjects).filter((id) => match(extra.deepSkyObjects[id])),
    concepts: Object.keys(edu.concepts).filter((id) => match(edu.concepts[id])),
    cosmicObjects: cosmicObjectIds,
  };
}

/**
 * Get content for a cosmic object (asteroid, comet, spacecraft, moon, dwarf planet,
 * meteor shower, belt/region, phenomenon, dark universe concept, or structure).
 * Searches all categories of cosmic-objects.json.
 */
export async function getCosmicObjectContent(objectId: string): Promise<ConceptContent | null> {
  const id = resolveKey(objectId);
  const data = await getCosmicObjectsData();
  const entry =
    data.asteroids[id] ??
    data.comets[id] ??
    data.beltsAndRegions[id] ??
    data.meteors[id] ??
    data.darkUniverse[id] ??
    data.phenomena[id] ??
    data.structures[id] ??
    data.spacecraft[id] ??
    data.dwarfPlanets[id] ??
    data.moons[id] ??
    data.deepSky?.[id] ??
    null;
  if (!entry) return null;

  return {
    id: objectId,
    intro: entry.intro ?? null,
    characteristics: entry.characteristics ?? null,
    discovery: entry.discovery ?? null,
    description: entry.description ?? null,
    thumbnail: entry.thumbnail ?? null,
    lang: entry.lang ?? null,
  };
}

/**
 * Get content for a cosmic concept from cosmic-extras.json
 * (star type, galaxy type, nebula/cluster type, solar activity, orbital mechanics,
 * theoretical concept, earth astronomy, or space hazard).
 */
export async function getCosmicExtraContent(conceptId: string): Promise<ConceptContent | null> {
  const id = resolveKey(conceptId);
  const data = await getCosmicExtrasData();
  const entry =
    data.starTypes[id] ??
    data.galaxyTypes[id] ??
    data.nebulaeAndClusters[id] ??
    data.solarActivity[id] ??
    data.orbitalMechanics[id] ??
    data.theoretical[id] ??
    data.earthAstronomy[id] ??
    data.hazards[id] ??
    null;
  if (!entry) return null;

  return {
    id: conceptId,
    intro: entry.intro ?? null,
    characteristics: entry.characteristics ?? null,
    discovery: entry.discovery ?? null,
    description: entry.description ?? null,
    thumbnail: entry.thumbnail ?? null,
    lang: entry.lang ?? null,
  };
}

/**
 * Get all entries from a specific cosmic-objects.json category.
 */
export async function getCosmicObjectsByCategory(
  category: keyof Omit<RawCosmicObjects, '_meta'>,
): Promise<Record<string, EducationalEntry>> {
  const data = await getCosmicObjectsData();
  return data[category];
}

/**
 * Get all entries from a specific cosmic-extras.json category.
 */
export async function getCosmicExtrasByCategory(
  category: keyof Omit<RawCosmicExtras, '_meta'>,
): Promise<Record<string, EducationalEntry>> {
  const data = await getCosmicExtrasData();
  return data[category];
}

// ---------------------------------------------------------------------------
// Preload hint — call early to start fetching in background
// ---------------------------------------------------------------------------

/**
 * Start loading core educational content in the background.
 * Call this early (e.g. after initial 3D scene loads) so data is ready
 * when the user opens the Codex.
 */
export function preloadEducationalContent(): void {
  // Fire-and-forget — starts the fetch, caches for later use
  void getEducationalContent();
}
