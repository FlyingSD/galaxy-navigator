import { useState, useEffect, useCallback } from 'react';
import { usePanelStore } from '../../stores/usePanelStore';
import {
  getPlanetContent, getConstellationContent, getDSOContent,
  getSystemContent, getConceptContent, getCosmicObjectContent,
  getCosmicExtraContent,
} from '../../data/contentAccess';
import { wikiSmartFetch, translateArticle } from '../../services/wikiService';
import { getWikiTitle, hasWikiMapping } from '../../services/wikiMappings';
import { PLANETS } from '../../data/planets';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { STAR_SYSTEMS } from '../../data/starSystems';
import { BRIGHT_NAMES_BG } from '../../data/brightStars';
import { enrichMission, fetchSmallBody, fetchNasaImages, fetchExoplanetDetails } from '../../services/nasaService';

type CodexTab = 'science' | 'mythology' | 'observation';
const TAB_LABELS: Record<CodexTab, string> = { science: 'НАУКА', mythology: 'МИТОЛОГИЯ', observation: 'НАБЛЮДЕНИЕ' };

// Content from any source, normalized
interface CodexData {
  intro: string | null;
  characteristics: string | null;
  mythology: string | null;
  discovery: string | null;
  observation: string | null;
  features: string | null;
  thumbnail: string | null;
  facts: string[];
  // Planet-specific
  planetInfo?: typeof PLANETS[number]['info'];
  // Cross-cultural mythology from Stellarium
  culturalMythology?: Record<string, { name: string; nameBg?: string; descriptionBg?: string; constellationName?: string }>;
}

export function StellarCodex({ title }: { title?: string }) {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const [activeTab, setActiveTab] = useState<CodexTab>('science');
  const [data, setData] = useState<CodexData | null>(null);
  const [loading, setLoading] = useState(false);
  const handleTab = useCallback((tab: CodexTab) => setActiveTab(tab), []);

  const label = title ?? selectedObject?.label ?? '';
  const objType = selectedObject?.type ?? 'star';

  // Load content: static data first, then Wikipedia enrichment for empty fields
  useEffect(() => {
    if (!label) { setData(null); return; }
    let cancelled = false;
    setLoading(true);
    setActiveTab('science');

    (async () => {
      // Step 1: Load from static JSON (fast)
      const staticData = await loadContent(label, objType);
      if (cancelled) return;
      setData(staticData);
      setLoading(false);

      // Step 2: Enrich from Wikipedia + NASA APIs (async, updates UI when done)
      if (staticData) {
        let current = staticData;

        // Wikipedia enrichment for empty fields
        if (needsWikiEnrichment(current)) {
          const wikiEnriched = await enrichFromWiki(current, label, objType);
          if (!cancelled && wikiEnriched) { current = wikiEnriched; setData(current); }
        }

        // JPL SBDB enrichment for asteroids/comets (citation → mythology, physical params → facts)
        if (objType === 'dso' || objType === 'planet') {
          const sbdb = await fetchSmallBody(label);
          if (!cancelled && sbdb) {
            const facts = [...current.facts];
            if (sbdb.diameter) facts.push(`Диаметър: ${sbdb.diameter} км`);
            if (sbdb.density) facts.push(`Плътност: ${sbdb.density} г/см³`);
            if (sbdb.albedo) facts.push(`Албедо: ${sbdb.albedo}`);
            if (sbdb.rotationPeriod) facts.push(`Период на въртене: ${sbdb.rotationPeriod} ч`);
            if (sbdb.spectralType) facts.push(`Спектрален тип: ${sbdb.spectralType}`);
            if (sbdb.pha) facts.push('⚠️ Потенциално опасен астероид (PHA)');
            if (sbdb.orbitClass) facts.push(`Орбитален клас: ${sbdb.orbitClass}`);
            current = {
              ...current,
              mythology: current.mythology ?? sbdb.citation ?? null,
              discovery: current.discovery ?? sbdb.discoveryText ?? null,
              facts,
            };
            setData(current);
          }
        }

        // NASA Exoplanet Archive — live data for exoplanet systems
        if (objType === 'star' && isSafeCatalogName(label)) {
          const planets = await fetchExoplanetDetails(label);
          if (!cancelled && planets.length > 0) {
            const facts = [...current.facts];
            const p0 = planets[0];
            if (p0.discoveryMethod) facts.push(`Метод на откритие: ${p0.discoveryMethod}`);
            if (p0.discFacility) facts.push(`Обсерватория: ${p0.discFacility}`);
            if (p0.discTelescope) facts.push(`Телескоп: ${p0.discTelescope}`);
            if (p0.discReference) facts.push(`Статия: ${p0.discReference}`);
            if (p0.hostSpectralType) facts.push(`Спектрален тип на звездата: ${p0.hostSpectralType}`);
            if (p0.hostAge != null) facts.push(`Възраст на звездата: ${p0.hostAge} млрд. години`);
            for (const pl of planets) {
              const parts: string[] = [pl.plName];
              if (pl.mass != null) parts.push(`${pl.mass.toFixed(1)} M⊕`);
              if (pl.radius != null) parts.push(`${pl.radius.toFixed(2)} R⊕`);
              if (pl.insolation != null) parts.push(`${pl.insolation.toFixed(2)}× земна инсолация`);
              if (pl.density != null) parts.push(`ρ=${pl.density.toFixed(1)} г/см³`);
              facts.push(parts.join(' — '));
            }
            current = { ...current, facts };
            if (!current.discovery && p0.discReference) {
              current = { ...current, discovery: `Открита ${p0.discYear ?? ''} от ${p0.discFacility ?? 'N/A'} с ${p0.discTelescope ?? 'N/A'} (${p0.discoveryMethod ?? ''}).` };
            }
            setData(current);
          }
        }

        // NASA Image Library — fill thumbnail if still missing
        if (!current.thumbnail) {
          const images = await fetchNasaImages(label, 1);
          if (!cancelled && images.length > 0 && images[0].thumbnailUrl) {
            current = { ...current, thumbnail: images[0].thumbnailUrl };
            setData(current);
          }
        }
      }
    })();

    return () => { cancelled = true; };
  }, [label, objType]);

  if (loading) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center' }}>
        <div style={{ fontSize: 11, color: '#666', letterSpacing: '0.05em' }}>ЗАРЕЖДАНЕ...</div>
        <div style={{ width: 60, height: 2, background: 'rgba(255,255,255,0.1)', borderRadius: 1, margin: '12px auto', overflow: 'hidden' }}>
          <div style={{ width: '40%', height: '100%', background: 'rgba(100,210,255,0.4)', borderRadius: 1, animation: 'loading-progress 1.5s ease-in-out infinite' }} />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#555', fontSize: 12 }}>
        Няма данни за {label}
      </div>
    );
  }

  return (
    <div>
      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '0 20px' }}>
        {(['science', 'mythology', 'observation'] as CodexTab[]).map((tab) => (
          <button key={tab} className={`hud-tab ${activeTab === tab ? 'hud-tab-active' : ''}`}
            onClick={() => handleTab(tab)} style={{ flex: 1 }}>
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: '16px 20px 20px' }}>
        {activeTab === 'science' && <ScienceTab data={data} />}
        {activeTab === 'mythology' && <MythologyTab mythology={data.mythology} culturalMythology={data.culturalMythology} />}
        {activeTab === 'observation' && <TextSection text={data.observation ?? data.features} fallback="Няма данни за наблюдение." />}
      </div>
    </div>
  );
}

// ── Science tab ──

function ScienceTab({ data }: { data: CodexData }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Planet stats grid */}
      {data.planetInfo && <PlanetStats info={data.planetInfo} />}

      {/* Intro */}
      {data.intro && (
        <div>
          <div className="hud-body">{data.intro}</div>
        </div>
      )}

      {/* Characteristics */}
      {data.characteristics && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#999', letterSpacing: '0.06em', marginBottom: 6 }}>ХАРАКТЕРИСТИКИ</div>
          <div className="hud-body">{data.characteristics}</div>
        </div>
      )}

      {/* Discovery */}
      {data.discovery && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#999', letterSpacing: '0.06em', marginBottom: 6 }}>ОТКРИТИЕ</div>
          <div className="hud-body">{data.discovery}</div>
        </div>
      )}

      {/* Facts */}
      {data.facts.length > 0 && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#999', letterSpacing: '0.06em', marginBottom: 6 }}>ИНТЕРЕСНИ ФАКТИ</div>
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {data.facts.slice(0, 5).map((f, i) => (
              <li key={i} className="hud-body" style={{ marginBottom: 6 }}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {/* No content fallback */}
      {!data.intro && !data.characteristics && !data.discovery && data.facts.length === 0 && !data.planetInfo && (
        <div style={{ color: '#555', fontSize: 12, fontStyle: 'italic', padding: '20px 0' }}>
          Научни данни ще бъдат добавени скоро.
        </div>
      )}
    </div>
  );
}

function PlanetStats({ info }: { info: typeof PLANETS[number]['info'] }) {
  const stats = [
    { label: 'Диаметър', value: info.diameter },
    { label: 'Разстояние', value: info.distanceFromSun },
    { label: 'Ден', value: info.dayLength },
    { label: 'Година', value: info.yearLength },
    { label: 'Спътници', value: String(info.moons) },
    { label: 'Температура', value: info.temperature },
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      {stats.map((s) => (
        <div key={s.label} className="glass-inner" style={{ padding: '10px 12px' }}>
          <div style={{ fontSize: 9, fontWeight: 500, letterSpacing: '0.06em', color: '#777', textTransform: 'uppercase' }}>{s.label}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#e8e8ed', marginTop: 4 }}>{s.value}</div>
        </div>
      ))}
    </div>
  );
}

function MythologyTab({ mythology, culturalMythology }: { mythology: string | null; culturalMythology?: Record<string, { name: string; nameBg?: string; descriptionBg?: string; constellationName?: string }> }) {
  const cultures = culturalMythology ? Object.values(culturalMythology).filter((c) => c.descriptionBg) : [];
  if (!mythology && cultures.length === 0) {
    return <div style={{ color: '#555', fontSize: 12, fontStyle: 'italic', padding: '20px 0' }}>Няма митологични данни за този обект.</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {mythology && <div className="hud-body">{mythology}</div>}
      {cultures.length > 0 && (
        <>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#999', letterSpacing: '0.06em' }}>НЕБЕСНИ КУЛТУРИ</div>
          {cultures.map((c) => (
            <div key={c.name}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(232,168,64,0.8)' }}>{c.nameBg ?? c.name}</span>
                {c.constellationName && (
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', fontStyle: 'italic' }}>— „{c.constellationName}"</span>
                )}
              </div>
              <div className="hud-body">{c.descriptionBg}</div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function TextSection({ text, fallback }: { text: string | null; fallback: string }) {
  if (!text) {
    return <div style={{ color: '#555', fontSize: 12, fontStyle: 'italic', padding: '20px 0' }}>{fallback}</div>;
  }
  return <div className="hud-body">{text}</div>;
}

// ── Data loading ──

/** Resolve a label (possibly Bulgarian) to an English kebab-case ID */
function resolveToId(label: string): string {
  // Check planets (BG name → English name)
  const planet = PLANETS.find((p) => p.nameBg === label);
  if (planet) return planet.name.toLowerCase();

  // Check star systems (BG name → system ID)
  for (const [id, sys] of Object.entries(STAR_SYSTEMS)) {
    if (sys.nameBg === label || sys.name === label) return id;
  }

  // Check bright stars (BG name → star-hr-XXX format)
  for (const [hr, bgName] of Object.entries(BRIGHT_NAMES_BG)) {
    if (bgName === label) return `star-hr-${hr}`;
  }

  // Default: kebab-case the label
  return label.toLowerCase().replace(/\s+/g, '-');
}

async function loadContent(label: string, type: string): Promise<CodexData | null> {
  try {
    if (type === 'planet' || type === 'sun' || type === 'moon') {
      return await loadPlanetContent(label);
    }
    if (type === 'constellation') {
      return await loadConstellationContent(label);
    }
    if (type === 'dso') {
      return await loadDSOContent(label);
    }
    if (type === 'star') {
      return await loadStarContent(label);
    }
    if (type === 'mission') {
      return await loadMissionContent(label);
    }
    // Fallback chain: try star → cosmic object → cosmic extra → concept
    const starResult = await loadStarContent(label);
    if (starResult?.intro) return starResult;
    const cosmicResult = await loadCosmicContent(label);
    if (cosmicResult?.intro) return cosmicResult;
    return starResult;
  } catch {
    return null;
  }
}

async function loadPlanetContent(label: string): Promise<CodexData> {
  // Find planet by Bulgarian name; handle Sun separately (not in PLANETS array)
  if (label === 'Слънце' || label.toLowerCase() === 'sun') {
    const content = await getPlanetContent('sun');
    return { intro: content?.intro ?? null, characteristics: content?.characteristics ?? null, mythology: content?.mythology ?? null, discovery: content?.discovery ?? null, observation: content?.observation ?? null, features: content?.features ?? null, thumbnail: content?.thumbnail ?? null, facts: [], planetInfo: undefined };
  }
  const planet = PLANETS.find((p) => p.nameBg === label || p.name === label);
  const planetId = planet?.name.toLowerCase() ?? label.toLowerCase();

  const content = await getPlanetContent(planetId);
  return {
    intro: content?.intro ?? null,
    characteristics: content?.characteristics ?? null,
    mythology: content?.mythology ?? null,
    discovery: content?.discovery ?? null,
    observation: content?.observation ?? null,
    features: content?.features ?? null,
    thumbnail: content?.thumbnail ?? null,
    facts: [],
    planetInfo: planet?.info,
  };
}

async function loadConstellationContent(label: string): Promise<CodexData> {
  // Find abbreviation from Bulgarian name
  const abbr = Object.entries(CONSTELLATION_NAMES_BG).find(([, v]) => v === label)?.[0] ?? label;
  const content = await getConstellationContent(abbr);
  return {
    intro: content?.intro ?? null,
    characteristics: null,
    mythology: content?.mythology ?? null,
    discovery: content?.discovery ?? null,
    observation: content?.observation ?? null,
    features: content?.features ?? null,
    thumbnail: content?.thumbnail ?? null,
    facts: [],
    culturalMythology: content?.culturalMythology,
  };
}

async function loadDSOContent(label: string): Promise<CodexData> {
  const id = label.toLowerCase().replace(/\s+/g, '_');
  const content = await getDSOContent(id);
  // If no DSO content, try cosmic-objects and cosmic-extras as fallback
  if (!content) {
    const dashId = label.toLowerCase().replace(/\s+/g, '-');
    const cosmic = await getCosmicObjectContent(dashId) ?? await getCosmicExtraContent(dashId);
    if (cosmic) {
      return {
        intro: cosmic.intro, characteristics: cosmic.characteristics, mythology: null,
        discovery: cosmic.discovery, observation: null, features: null,
        thumbnail: cosmic.thumbnail, facts: [],
      };
    }
  }
  return {
    intro: content?.intro ?? null,
    characteristics: content?.characteristics ?? null,
    mythology: null,
    discovery: content?.discovery ?? null,
    observation: null,
    features: content?.features ?? null,
    thumbnail: content?.thumbnail ?? null,
    facts: [],
  };
}

async function loadStarContent(label: string): Promise<CodexData> {
  const id = resolveToId(label);
  const content = await getSystemContent(id);
  return {
    intro: content?.intro ?? null,
    characteristics: content?.characteristics ?? null,
    mythology: content?.mythology ?? null,
    discovery: content?.discovery ?? null,
    observation: null,
    features: null,
    thumbnail: content?.thumbnail ?? null,
    facts: content?.facts ?? [],
  };
}

async function loadMissionContent(label: string): Promise<CodexData> {
  const id = label.toLowerCase().replace(/\s+/g, '-');

  // Fetch static content + NASA live data in parallel
  const [cosmic, concept, nasaData] = await Promise.all([
    getCosmicObjectContent(id),
    getConceptContent(id),
    enrichMission(id, label),
  ]);

  const content = cosmic ?? concept;

  // Build facts from NASA live data
  const facts: string[] = [];
  if (nasaData.rover) {
    facts.push(`Изстрелване: ${nasaData.rover.launchDate}`);
    facts.push(`Кацане: ${nasaData.rover.landingDate}`);
    facts.push(`Статус: ${nasaData.rover.status === 'active' ? 'Активен' : 'Завършен'}`);
    facts.push(`Общо снимки: ${nasaData.rover.totalPhotos.toLocaleString()}`);
    facts.push(`Последна активност: ${nasaData.rover.maxDate}`);
  }
  if (nasaData.spaceDevs?.maidenFlight) {
    facts.push(`Първи полет: ${nasaData.spaceDevs.maidenFlight}`);
  }
  if (nasaData.spaceDevs?.crewCapacity) {
    facts.push(`Капацитет на екипаж: ${nasaData.spaceDevs.crewCapacity} души`);
  }

  // Merge: static intro > SpaceDevs history > NASA Image description
  const intro = content?.intro
    ?? nasaData.spaceDevs?.history
    ?? nasaData.spaceDevs?.details
    ?? nasaData.image?.description
    ?? null;

  return {
    intro,
    characteristics: content?.characteristics ?? nasaData.spaceDevs?.details ?? null,
    mythology: null,
    discovery: content?.discovery ?? null,
    observation: null,
    features: null,
    thumbnail: content?.thumbnail ?? nasaData.image?.thumbnailUrl ?? nasaData.spaceDevs?.imageUrl ?? null,
    facts,
  };
}

async function loadCosmicContent(label: string): Promise<CodexData | null> {
  const id = resolveToId(label);
  // Try cosmic-objects first, then cosmic-extras
  const cosmic = await getCosmicObjectContent(id);
  if (cosmic?.intro) {
    return {
      intro: cosmic.intro, characteristics: cosmic.characteristics, mythology: null,
      discovery: cosmic.discovery, observation: null, features: null,
      thumbnail: cosmic.thumbnail, facts: [],
    };
  }
  const extra = await getCosmicExtraContent(id);
  if (extra?.intro) {
    return {
      intro: extra.intro, characteristics: extra.characteristics, mythology: null,
      discovery: extra.discovery, observation: null, features: null,
      thumbnail: extra.thumbnail, facts: [],
    };
  }
  return null;
}

// ── Wikipedia enrichment ──────────────────────────────────────────────────

/** Verify Wikipedia returned the article we asked for, not a fuzzy match */
function articleMatchesQuery(title: string, query: string): boolean {
  const t = title.toLowerCase().replace(/[_\s]+/g, ' ').trim();
  const q = query.toLowerCase().replace(/[_\s]+/g, ' ').trim();
  // Exact match or title starts with query (e.g. "HR 3890" matches "HR 3890 (star)")
  return t === q || t.startsWith(q + ' ') || t.startsWith(q + '(');
}

/** Catalog designations are unambiguous — safe to search Wikipedia without curated mapping */
const SAFE_CATALOG_RE = /^(HR|HD|HIP|TYC|KOI|TOI|Kepler|TRAPPIST|GJ|WASP|HAT-P|XO|CoRoT|K2|LHS|Ross|Wolf|Barnard|Lalande|Lacaille|Groombridge|61 Cyg|40 Eri|Gliese)\b/i;
function isSafeCatalogName(label: string): boolean {
  return SAFE_CATALOG_RE.test(label);
}

/** Check if static data has empty fields that Wikipedia could fill */
function needsWikiEnrichment(data: CodexData): boolean {
  // If we have no intro at all, definitely need wiki
  if (!data.intro) return true;
  // If mythology is empty, wiki might have it
  if (!data.mythology) return true;
  // If discovery is empty
  if (!data.discovery) return true;
  return false;
}

/** Parse Wikipedia article extract into structured sections */
function parseWikiSections(extract: string): Record<string, string> {
  const sections: Record<string, string> = {};

  // Split by common section headers (works for both BG and EN Wikipedia)
  const sectionPatterns: Array<{ field: string; patterns: RegExp[] }> = [
    { field: 'mythology', patterns: [/^==\s*(Митология|Mythology|В митологията|Произход на името|Име|Etymology|Name)\s*==/mi] },
    { field: 'discovery', patterns: [/^==\s*(Откритие|Discovery|История|History|Наблюдение|Откриване)\s*==/mi] },
    { field: 'characteristics', patterns: [/^==\s*(Характеристики|Characteristics|Физически свойства|Physical characteristics|Параметри|Орбита)\s*==/mi] },
    { field: 'observation', patterns: [/^==\s*(Наблюдение|Observation|Видимост|Visibility|Наблюдаване)\s*==/mi] },
    { field: 'features', patterns: [/^==\s*(Особености|Features|Атмосфера|Atmosphere|Повърхност|Surface|Структура)\s*==/mi] },
  ];

  for (const { field, patterns } of sectionPatterns) {
    for (const pattern of patterns) {
      const match = extract.match(pattern);
      if (match && match.index != null) {
        // Find the end of this section (next == heading or end of text)
        const startIdx = match.index + match[0].length;
        const nextSection = extract.slice(startIdx).search(/^==/m);
        const sectionText = nextSection > 0
          ? extract.slice(startIdx, startIdx + nextSection).trim()
          : extract.slice(startIdx).trim();

        if (sectionText.length > 50) {
          sections[field] = sectionText;
        }
        break;
      }
    }
  }

  // If no structured intro in sections, use the first paragraph before any heading
  if (!sections.intro) {
    const firstHeading = extract.search(/^==/m);
    const introText = firstHeading > 0 ? extract.slice(0, firstHeading).trim() : extract.trim();
    if (introText.length > 50) {
      sections.intro = introText;
    }
  }

  return sections;
}

/** Fetch Wikipedia article and merge into existing static data */
async function enrichFromWiki(staticData: CodexData, label: string, objType: string): Promise<CodexData | null> {
  try {
    const id = resolveToId(label);

    // ONLY use curated wiki titles to avoid wrong articles (e.g. "Castor" → beaver)
    let article = null;
    if (hasWikiMapping(id)) {
      const bgTitle = getWikiTitle(id, 'bg');
      const enTitle = getWikiTitle(id, 'en');
      article = await wikiSmartFetch(bgTitle ?? enTitle ?? label);
    } else if (objType === 'constellation') {
      // Constellations have unambiguous Bulgarian names — safe to search
      article = await wikiSmartFetch(label + ' (съзвездие)');
      if (!article) article = await wikiSmartFetch(label);
    } else if (isSafeCatalogName(label)) {
      // Catalog designations — search wiki but VERIFY the result matches our query
      article = await wikiSmartFetch(label);
      if (article && !articleMatchesQuery(article.title, label)) {
        article = null;
      }
    } else if (objType === 'star') {
      // Star proper names — add "(star)" suffix to disambiguate (Porrima → Porrima (star))
      article = await wikiSmartFetch(label + ' (star)');
      if (article && !articleMatchesQuery(article.title, label)) {
        article = null;
      }
    } else if (objType === 'dso') {
      // DSO — add "(nebula)" or "(galaxy)" or try as-is
      article = await wikiSmartFetch(label + ' (nebula)');
      if (!article) article = await wikiSmartFetch(label + ' (galaxy)');
      if (!article) article = await wikiSmartFetch(label);
      if (article && article.isDisambiguation) article = null;
    }
    // For other unmapped objects — do NOT fuzzy search Wikipedia.

    if (!article || article.isDisambiguation) return null;

    // Translate if needed
    const finalArticle = article.lang === 'en' ? await translateArticle(article) : article;

    // Parse sections from the full extract
    const wikiSections = parseWikiSections(finalArticle.extract);

    // Merge: static data takes priority, wiki fills gaps
    const merged: CodexData = {
      ...staticData,
      intro: staticData.intro ?? wikiSections.intro ?? null,
      mythology: staticData.mythology ?? wikiSections.mythology ?? null,
      discovery: staticData.discovery ?? wikiSections.discovery ?? null,
      characteristics: staticData.characteristics ?? wikiSections.characteristics ?? null,
      observation: staticData.observation ?? wikiSections.observation ?? null,
      features: staticData.features ?? wikiSections.features ?? null,
      thumbnail: staticData.thumbnail ?? finalArticle.thumbnail ?? null,
    };

    // Only return merged if we actually added something
    const addedSomething =
      (merged.intro !== staticData.intro) ||
      (merged.mythology !== staticData.mythology) ||
      (merged.discovery !== staticData.discovery) ||
      (merged.characteristics !== staticData.characteristics) ||
      (merged.observation !== staticData.observation) ||
      (merged.features !== staticData.features) ||
      (merged.thumbnail !== staticData.thumbnail);

    return addedSomething ? merged : null;
  } catch {
    // Wikipedia fetch failed — no problem, static data stands
    return null;
  }
}
