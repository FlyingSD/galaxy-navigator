// Unified data access layer for all educational content.
// Lazy-loads JSON files on first access, caches in memory.
// Components use hooks (useSystemData, etc.) — they don't know about JSON files.
//
// NOT connected to any UI yet — just the data plumbing.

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
  description: string;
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
  culturalMythology: Record<string, string>;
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

// ---------------------------------------------------------------------------
// Lazy-loading cache
// ---------------------------------------------------------------------------

let _educationalContent: RawEducationalContent | null = null;
let _extraContent: RawExtraContent | null = null;
let _systemFacts: RawSystemFacts | null = null;
let _gaiaEnrichment: RawGaiaEnrichment | null = null;
let _stellariumMythology: RawStellariumMythology | null = null;

// Loading promises (prevent duplicate fetches)
let _loadingEducational: Promise<RawEducationalContent> | null = null;
let _loadingExtra: Promise<RawExtraContent> | null = null;
let _loadingFacts: Promise<RawSystemFacts> | null = null;
let _loadingGaia: Promise<RawGaiaEnrichment> | null = null;
let _loadingStellarium: Promise<RawStellariumMythology> | null = null;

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
  const eduEntry =
    edu.stars[systemId] ?? edu.exoplanets[systemId] ?? extra.exoplanets[systemId] ?? null;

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

  const eduEntry = edu.constellations[abbr] ?? extra.constellations[abbr] ?? null;

  // Collect cross-cultural mythology from Stellarium
  const culturalMythology: Record<string, string> = {};
  for (const [cultureId, culture] of Object.entries(stellarium.cultures)) {
    if (culture.description) {
      // Stellarium has culture-level descriptions, not per-constellation
      // Store the culture name for reference
      culturalMythology[cultureId] = culture.name;
    }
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
 */
export async function getPlanetContent(planetId: string): Promise<PlanetContent | null> {
  const edu = await getEducationalContent();
  const entry = edu.solarSystem[planetId] ?? null;
  if (!entry) return null;

  return {
    id: planetId,
    nameBg: '',
    nameEn: '',
    intro: entry.intro ?? null,
    mythology: entry.mythology ?? null,
    discovery: entry.discovery ?? null,
    characteristics: entry.characteristics ?? null,
    observation: entry.observation ?? null,
    features: entry.features ?? null,
    description: entry.description ?? null,
    thumbnail: entry.thumbnail ?? null,
    lang: entry.lang ?? null,
  };
}

/**
 * Get content for a deep sky object (nebula, galaxy, cluster).
 */
export async function getDSOContent(dsoId: string): Promise<DSOContent | null> {
  const extra = await getExtraContent();
  const entry = extra.deepSkyObjects[dsoId] ?? null;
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
  const edu = await getEducationalContent();
  const entry = edu.concepts[conceptId] ?? null;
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
}> {
  const [edu, extra] = await Promise.all([getEducationalContent(), getExtraContent()]);

  const q = query.toLowerCase();
  const match = (entry: EducationalEntry | undefined) =>
    entry != null &&
    (entry.intro?.toLowerCase().includes(q) ??
      entry.description?.toLowerCase().includes(q) ??
      entry.id?.toLowerCase().includes(q));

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
  };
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
