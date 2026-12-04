// ---------------------------------------------------------------------------
// NASA + TheSpaceDevs API service — live mission data
// ---------------------------------------------------------------------------
// Three layers:
// 1. Mars Rover Photos API — launch/landing dates, status, photo count
// 2. NASA Image Library — thumbnails + official descriptions (no key needed)
// 3. TheSpaceDevs LL2 — rich history/details for major missions
// ---------------------------------------------------------------------------

const NASA_API_KEY = import.meta.env.VITE_NASA_API_KEY || 'DEMO_KEY'; // DEMO_KEY: NASA's shared, rate-limited key
const MARS_ROVER_BASE = 'https://api.nasa.gov/mars-photos/api/v1';
const NASA_IMAGES_BASE = 'https://images-api.nasa.gov';
const LL2_BASE = 'https://lldev.thespacedevs.com/2.3.0';
const EXOPLANET_TAP_DIRECT = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';
const EXOPLANET_TAP_PROXY = '/galaxy-navigator/api/exoplanet-proxy.php';
const EXOPLANET_TAP = import.meta.env.PROD ? EXOPLANET_TAP_PROXY : EXOPLANET_TAP_DIRECT;

const FETCH_TIMEOUT_MS = 8_000;

// In-memory cache (survives within session)
const cache = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL_MS = 15 * 60 * 1_000; // 15 minutes

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function fetchSafe<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  const cacheKey = url;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data as T;
  }

  try {
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    const res = await fetch(url, { signal: combined });
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    cache.set(cacheKey, { data, timestamp: Date.now() });
    return data;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RoverManifest {
  name: string;
  landingDate: string;
  launchDate: string;
  status: string;
  maxDate: string;
  totalPhotos: number;
}

export interface NasaImage {
  title: string;
  description: string;
  dateCreated: string;
  thumbnailUrl: string | null;
  keywords: string[];
}

export interface SpaceDevsInfo {
  name: string;
  history: string | null;
  details: string | null;
  maidenFlight: string | null;
  status: string | null;
  imageUrl: string | null;
  wikiLink: string | null;
  crewCapacity: number | null;
}

export interface MissionEnrichment {
  rover: RoverManifest | null;
  image: NasaImage | null;
  spaceDevs: SpaceDevsInfo | null;
}

// ---------------------------------------------------------------------------
// Mars Rover Photos API
// ---------------------------------------------------------------------------

interface RawManifest {
  photo_manifest: {
    name: string;
    landing_date: string;
    launch_date: string;
    status: string;
    max_date: string;
    total_photos: number;
  };
}

const ROVER_NAMES = new Set(['perseverance', 'curiosity', 'opportunity', 'spirit']);

export async function fetchRoverManifest(
  roverId: string,
  signal?: AbortSignal,
): Promise<RoverManifest | null> {
  if (!ROVER_NAMES.has(roverId.toLowerCase())) return null;

  const data = await fetchSafe<RawManifest>(
    `${MARS_ROVER_BASE}/manifests/${roverId.toLowerCase()}?api_key=${NASA_API_KEY}`,
    signal,
  );
  if (!data?.photo_manifest) return null;

  const m = data.photo_manifest;
  return {
    name: m.name,
    landingDate: m.landing_date,
    launchDate: m.launch_date,
    status: m.status,
    maxDate: m.max_date,
    totalPhotos: m.total_photos,
  };
}

// ---------------------------------------------------------------------------
// NASA Image and Video Library (no API key needed)
// ---------------------------------------------------------------------------

interface RawImageSearchResponse {
  collection: {
    items: Array<{
      data: Array<{
        title: string;
        description: string;
        date_created: string;
        keywords?: string[];
        nasa_id: string;
      }>;
      links?: Array<{ href: string; rel: string }>;
    }>;
  };
}

export async function fetchNasaImage(
  query: string,
  signal?: AbortSignal,
): Promise<NasaImage | null> {
  const data = await fetchSafe<RawImageSearchResponse>(
    `${NASA_IMAGES_BASE}/search?q=${encodeURIComponent(query)}&media_type=image&page_size=1`,
    signal,
  );

  const item = data?.collection?.items?.[0];
  if (!item) return null;

  const info = item.data[0];
  const thumb = item.links?.find((l) => l.rel === 'preview')?.href ?? null;

  return {
    title: info.title,
    description: info.description,
    dateCreated: info.date_created,
    thumbnailUrl: thumb,
    keywords: info.keywords ?? [],
  };
}

// ---------------------------------------------------------------------------
// TheSpaceDevs Launch Library 2
// ---------------------------------------------------------------------------

interface RawLL2Response {
  results: Array<{
    name: string;
    history?: string;
    details?: string;
    maiden_flight?: string;
    in_use?: boolean;
    human_rated?: boolean;
    crew_capacity?: number;
    image_url?: string;
    wiki_link?: string;
  }>;
}

export async function fetchSpaceDevsInfo(
  missionName: string,
  signal?: AbortSignal,
): Promise<SpaceDevsInfo | null> {
  const data = await fetchSafe<RawLL2Response>(
    `${LL2_BASE}/config/spacecraft/?search=${encodeURIComponent(missionName)}&format=json`,
    signal,
  );

  const config = data?.results?.[0];
  if (!config) return null;

  return {
    name: config.name,
    history: config.history ?? null,
    details: config.details ?? null,
    maidenFlight: config.maiden_flight ?? null,
    status: config.in_use ? 'Active' : 'Inactive',
    imageUrl: config.image_url ?? null,
    wikiLink: config.wiki_link ?? null,
    crewCapacity: config.crew_capacity ?? null,
  };
}

// ---------------------------------------------------------------------------
// Combined enrichment — fetches all sources in parallel
// ---------------------------------------------------------------------------

export async function enrichMission(
  missionId: string,
  missionName: string,
  signal?: AbortSignal,
): Promise<MissionEnrichment> {
  const [rover, image, spaceDevs] = await Promise.all([
    fetchRoverManifest(missionId, signal),
    fetchNasaImage(missionName, signal),
    fetchSpaceDevsInfo(missionName, signal),
  ]);

  return { rover, image, spaceDevs };
}

// ---------------------------------------------------------------------------
// JPL Small-Body Database (SBDB) — asteroids & comets
// ---------------------------------------------------------------------------

const SBDB_DIRECT = 'https://ssd-api.jpl.nasa.gov/sbdb.api';
const SBDB_PROXY = '/galaxy-navigator/api/sbdb-proxy.php';
const SBDB_BASE = import.meta.env.PROD ? SBDB_PROXY : SBDB_DIRECT;

export interface SmallBodyData {
  fullname: string;
  kind: string;                   // "an"=asteroid, "cn"=comet
  neo: boolean;
  pha: boolean;                   // Potentially Hazardous
  orbitClass: string | null;
  citation: string | null;        // IAU naming backstory — perfect for mythology
  discoveryText: string | null;   // Human-readable discovery sentence
  discoveryDate: string | null;
  discoveryWho: string | null;
  diameter: string | null;        // km
  density: string | null;         // g/cm³
  albedo: string | null;
  rotationPeriod: string | null;  // hours
  spectralType: string | null;
}

interface RawSBDB {
  object?: {
    fullname?: string;
    kind?: string;
    neo?: boolean;
    pha?: boolean;
    orbit_class?: { name?: string };
  };
  phys_par?: Array<{ name: string; value: string; units?: string }>;
  discovery?: {
    date?: string;
    who?: string;
    discovery?: string;
    citation?: string;
  };
}

export async function fetchSmallBody(
  name: string,
  signal?: AbortSignal,
): Promise<SmallBodyData | null> {
  const data = await fetchSafe<RawSBDB>(
    `${SBDB_BASE}?sstr=${encodeURIComponent(name)}&phys-par=1&discovery=1`,
    signal,
  );

  if (!data?.object) return null;

  const obj = data.object;
  const phys = data.phys_par ?? [];
  const disc = data.discovery;

  const getPhys = (field: string): string | null =>
    phys.find((p) => p.name === field)?.value ?? null;

  return {
    fullname: obj.fullname ?? name,
    kind: obj.kind ?? 'unknown',
    neo: obj.neo ?? false,
    pha: obj.pha ?? false,
    orbitClass: obj.orbit_class?.name ?? null,
    citation: disc?.citation ?? null,
    discoveryText: disc?.discovery ?? null,
    discoveryDate: disc?.date ?? null,
    discoveryWho: disc?.who ?? null,
    diameter: getPhys('diameter'),
    density: getPhys('density'),
    albedo: getPhys('albedo'),
    rotationPeriod: getPhys('rot_per'),
    spectralType: getPhys('spec_B') ?? getPhys('spec_T'),
  };
}

// ---------------------------------------------------------------------------
// NASA Image search — images for ANY astronomical object
// ---------------------------------------------------------------------------

export async function fetchNasaImages(
  query: string,
  count: number = 4,
  signal?: AbortSignal,
): Promise<NasaImage[]> {
  const data = await fetchSafe<RawImageSearchResponse>(
    `${NASA_IMAGES_BASE}/search?q=${encodeURIComponent(query)}&media_type=image&page_size=${count}`,
    signal,
  );

  if (!data?.collection?.items) return [];

  return data.collection.items
    .map((item) => {
      const info = item.data[0];
      if (!info) return null;
      const thumb = item.links?.find((l) => l.rel === 'preview')?.href ?? null;
      return {
        title: info.title,
        description: info.description,
        dateCreated: info.date_created,
        thumbnailUrl: thumb,
        keywords: info.keywords ?? [],
      };
    })
    .filter((r): r is NasaImage => r != null);
}

// ---------------------------------------------------------------------------
// NASA Exoplanet Archive — detailed planet data (TAP/ADQL)
// ---------------------------------------------------------------------------

export interface ExoplanetDetail {
  plName: string;
  hostname: string;
  discoveryMethod: string | null;
  discFacility: string | null;
  discTelescope: string | null;
  discInstrument: string | null;
  discReference: string | null;
  discYear: number | null;
  insolation: number | null;       // Earth flux units
  density: number | null;          // g/cm³
  mass: number | null;             // Earth masses
  radius: number | null;           // Earth radii
  hostSpectralType: string | null;
  hostAge: number | null;          // Gyr
  hostTeff: number | null;         // K
  planetsInSystem: number | null;
}

/** Fetch detailed exoplanet data from NASA Exoplanet Archive */
export async function fetchExoplanetDetails(
  systemName: string,
  signal?: AbortSignal,
): Promise<ExoplanetDetail[]> {
  const query = `SELECT pl_name,hostname,discoverymethod,disc_facility,disc_telescope,disc_instrument,disc_refname,disc_year,pl_insol,pl_dens,pl_bmasse,pl_rade,st_spectype,st_age,st_teff,sy_pnum FROM pscomppars WHERE hostname='${systemName.replace(/'/g, "''")}'`;

  const data = await fetchSafe<Array<{
    pl_name: string; hostname: string; discoverymethod: string | null;
    disc_facility: string | null; disc_telescope: string | null;
    disc_instrument: string | null; disc_refname: string | null;
    disc_year: number | null; pl_insol: number | null; pl_dens: number | null;
    pl_bmasse: number | null; pl_rade: number | null;
    st_spectype: string | null; st_age: number | null; st_teff: number | null;
    sy_pnum: number | null;
  }>>(
    `${EXOPLANET_TAP}?query=${encodeURIComponent(query)}&format=json`,
    signal,
  );

  if (!data || !Array.isArray(data)) return [];

  return data.map((row) => ({
    plName: row.pl_name,
    hostname: row.hostname,
    discoveryMethod: row.discoverymethod,
    discFacility: row.disc_facility,
    discTelescope: row.disc_telescope,
    discInstrument: row.disc_instrument,
    discReference: row.disc_refname?.replace(/<[^>]*>/g, '') ?? null, // strip HTML
    discYear: row.disc_year,
    insolation: row.pl_insol,
    density: row.pl_dens,
    mass: row.pl_bmasse,
    radius: row.pl_rade,
    hostSpectralType: row.st_spectype,
    hostAge: row.st_age,
    hostTeff: row.st_teff,
    planetsInSystem: row.sy_pnum,
  }));
}
