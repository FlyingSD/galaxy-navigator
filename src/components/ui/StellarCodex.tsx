import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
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
import { enrichMission, fetchSmallBody, fetchNasaImages, fetchExoplanetDetails, type NasaImage } from '../../services/nasaService';
import { resolveId, getEntry } from '../../data/dataIndex';
import { stars as HYG_STARS, starDistanceLy } from '../../core/starPositions';
import { bvToTemperature, temperatureToSpectralFull, estimateRadius, estimateMass } from '../../lib/stellarPhysics';
import { AnimatedDashedLine } from './HudAnimations';
import { ImageLightbox } from './ImageLightbox';

type CodexTab = 'science' | 'mythology' | 'observation' | 'gallery';
const TAB_LABELS: Record<CodexTab, string> = { science: 'НАУКА', mythology: 'МИТОЛОГИЯ', observation: 'НАБЛЮДЕНИЕ', gallery: 'ГАЛЕРИЯ' };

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

export interface CodexMeta {
  thumbnail: string | null;
  subtitle: string | null;
}

export function StellarCodex({ title, onMeta }: { title?: string; onMeta?: (meta: CodexMeta) => void }) {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const [activeTab, setActiveTab] = useState<CodexTab>('science');
  const [data, setData] = useState<CodexData | null>(null);
  const [loading, setLoading] = useState(false);
  const [galleryImages, setGalleryImages] = useState<NasaImage[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const galleryFetched = useRef(false);
  const scanPlayedFor = useRef<string>('');
  const handleTab = useCallback((tab: CodexTab) => setActiveTab(tab), []);

  const label = title ?? selectedObject?.label ?? '';
  const objType = selectedObject?.type ?? 'star';

  // Track whether we should play scan animation (only once per object)
  const shouldScan = label !== scanPlayedFor.current;
  if (data && shouldScan) {
    scanPlayedFor.current = label;
  }

  // Load gallery images when gallery tab is first selected
  useEffect(() => {
    if (activeTab !== 'gallery' || galleryFetched.current || !label) return;
    galleryFetched.current = true;
    setGalleryLoading(true);
    void fetchNasaImages(resolveNasaQuery(label), 12).then((imgs) => {
      setGalleryImages(imgs);
      setGalleryLoading(false);
    }).catch(() => setGalleryLoading(false));
  }, [activeTab, label]);

  // Load content: static data first, then Wikipedia enrichment for empty fields
  useEffect(() => {
    if (!label) { setData(null); onMeta?.({ thumbnail: null, subtitle: null }); return; }
    let cancelled = false;
    setLoading(true);
    setActiveTab('science');
    galleryFetched.current = false;
    setGalleryImages([]);

    (async () => {
      // Step 1: Load from static JSON (fast)
      const staticData = await loadContent(label, objType);
      if (cancelled) return;
      setData(staticData);
      setLoading(false);

      // Pass metadata to parent (thumbnail + subtitle)
      const subtitle = resolveSubtitle(label, objType);
      onMeta?.({ thumbnail: staticData?.thumbnail ?? null, subtitle });

      // Step 2: Enrich from Wikipedia + NASA APIs (async, updates UI when done)
      {
        let current = staticData ?? {
          intro: null, characteristics: null, mythology: null, discovery: null,
          observation: null, features: null, thumbnail: null, facts: [],
        } as CodexData;

        // Wikipedia enrichment for empty fields
        if (needsWikiEnrichment(current)) {
          const wikiEnriched = await enrichFromWiki(current, label, objType);
          if (!cancelled && wikiEnriched) { current = wikiEnriched; setData(current); }
        }

        // JPL SBDB enrichment — only for actual small bodies (asteroids/comets)
        const entryType = getEntry(label)?.type;
        if (entryType === 'asteroid' || entryType === 'comet') {
          const sbdb = await fetchSmallBody(resolveEnglishName(label));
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
          const images = await fetchNasaImages(resolveNasaQuery(label), 1);
          if (!cancelled && images.length > 0 && images[0].thumbnailUrl) {
            current = { ...current, thumbnail: images[0].thumbnailUrl };
            setData(current);
            onMeta?.({ thumbnail: current.thumbnail, subtitle: resolveSubtitle(label, objType) });
          }
        }
      }
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#555', fontSize: 12, lineHeight: 1.8 }}>
        Няма данни за {label}<br />
        <span style={{ color: 'rgba(62,218,224,0.6)', fontSize: 11 }}>Потърсете в Галактическия интернет (горе вляво)</span>
      </div>
    );
  }

  // Determine which tabs have content — hide empty ones (PRD §4D: hide if no text available)
  const hasMythology = !!(data.mythology || (data.culturalMythology && Object.values(data.culturalMythology).some((c) => c.descriptionBg)));
  const hasObservation = !!(data.observation || data.features);
  const visibleTabs: CodexTab[] = ['science'];
  if (hasMythology) visibleTabs.push('mythology');
  if (hasObservation) visibleTabs.push('observation');
  visibleTabs.push('gallery');

  // Scan animation variants (PRD §4E)
  const scanVariants = {
    hidden: { opacity: 0, y: 6 },
    visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: 0.3 + i * 0.1, duration: 0.35, ease: 'easeOut' as const } }),
  } satisfies Variants;
  const tabBarVariants = {
    hidden: { opacity: 0, x: 16 },
    visible: { opacity: 1, x: 0, transition: { delay: 0.2, duration: 0.3, ease: 'easeOut' as const } },
  } satisfies Variants;

  return (
    <div style={{ position: 'relative' }}>
      {/* Scanning line effect on new object (PRD §4E) */}
      {shouldScan && (
        <motion.div
          initial={{ top: 0, opacity: 0.6 }}
          animate={{ top: '100%', opacity: 0 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          style={{
            position: 'absolute', left: 0, width: '100%', height: 3, zIndex: 5,
            background: 'linear-gradient(to bottom, transparent, rgba(100,210,255,0.5), transparent)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Tabs */}
      <motion.div
        variants={shouldScan ? tabBarVariants : undefined}
        initial={shouldScan ? 'hidden' : false}
        animate="visible"
        style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '0 20px' }}
      >
        {visibleTabs.map((tab) => (
          <button key={tab} className={`hud-tab ${activeTab === tab ? 'hud-tab-active' : ''}`}
            onClick={() => handleTab(tab)} style={{ flex: 1 }}>
            {TAB_LABELS[tab]}
          </button>
        ))}
      </motion.div>

      {/* Content */}
      <div style={{ padding: '16px 20px 20px' }}>
        <AnimatePresence mode="wait">
          {activeTab === 'science' && (
            <motion.div key="science" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <ScienceTab data={data} shouldScan={shouldScan} scanVariants={scanVariants} />
            </motion.div>
          )}
          {activeTab === 'mythology' && (
            <motion.div key="mythology" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <MythologyTab mythology={data.mythology} culturalMythology={data.culturalMythology} />
            </motion.div>
          )}
          {activeTab === 'observation' && (
            <motion.div key="observation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <TextSection text={data.observation ?? data.features} fallback="Няма данни за наблюдение. Потърсете в Галактическия интернет." />
            </motion.div>
          )}
          {activeTab === 'gallery' && (
            <motion.div key="gallery" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <GalleryTab
                images={galleryImages}
                loading={galleryLoading}
                onOpenLightbox={setLightboxIndex}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Lightbox portal — AnimatePresence wraps conditional for exit animation */}
      <AnimatePresence>
        {lightboxIndex != null && galleryImages.length > 0 && (
          <ImageLightbox
            images={galleryImages}
            currentIndex={lightboxIndex}
            onClose={() => setLightboxIndex(null)}
            onNavigate={setLightboxIndex}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Science tab ──

interface ScanProps {
  shouldScan: boolean;
  scanVariants: Variants;
}

function ScienceTab({ data, shouldScan, scanVariants }: { data: CodexData } & ScanProps) {
  let sectionIndex = 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Planet stats grid */}
      {data.planetInfo && <PlanetStats info={data.planetInfo} shouldScan={shouldScan} />}

      {/* Intro */}
      {data.intro && (
        <motion.div custom={sectionIndex++} variants={shouldScan ? scanVariants : undefined} initial={shouldScan ? 'hidden' : false} animate="visible">
          <div className="hud-body">{data.intro}</div>
        </motion.div>
      )}

      {/* Characteristics */}
      {data.characteristics && (
        <motion.div custom={sectionIndex++} variants={shouldScan ? scanVariants : undefined} initial={shouldScan ? 'hidden' : false} animate="visible">
          <div className="readout-section"><span className="readout-section-title">ХАРАКТЕРИСТИКИ</span></div>
          <div className="hud-body">{data.characteristics}</div>
        </motion.div>
      )}

      {/* Discovery */}
      {data.discovery && (
        <motion.div custom={sectionIndex++} variants={shouldScan ? scanVariants : undefined} initial={shouldScan ? 'hidden' : false} animate="visible">
          <div className="readout-section"><span className="readout-section-title">ОТКРИТИЕ</span></div>
          <div className="hud-body">{data.discovery}</div>
        </motion.div>
      )}

      {/* Facts */}
      {data.facts.length > 0 && (
        <motion.div custom={sectionIndex++} variants={shouldScan ? scanVariants : undefined} initial={shouldScan ? 'hidden' : false} animate="visible">
          <div className="readout-section"><span className="readout-section-title">ИНТЕРЕСНИ ФАКТИ</span></div>
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {data.facts.slice(0, 5).map((f, i) => (
              <li key={i} className="hud-body" style={{ marginBottom: 6 }}>{f}</li>
            ))}
          </ul>
        </motion.div>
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


function PlanetStats({ info }: { info: typeof PLANETS[number]['info']; shouldScan: boolean }) {
  const stats = [
    { label: 'ДИАМЕТЪР', value: info.diameter },
    { label: 'РАЗСТОЯНИЕ', value: info.distanceFromSun },
    { label: 'ДЕН', value: info.dayLength },
    { label: 'ГОДИНА', value: info.yearLength },
    { label: 'СПЪТНИЦИ', value: String(info.moons) },
    { label: 'ТЕМПЕРАТУРА', value: info.temperature },
  ];
  return (
    <div>
      {stats.map((s) => (
        <div key={s.label} className="readout-row">
          <span className="readout-label">{s.label}</span>
          <span className="readout-line" />
          <span className="readout-value">{s.value}</span>
        </div>
      ))}
    </div>
  );
}

// Decorative SVG glyphs for culture entries (PRD §4D)
function CultureGlyph({ culture }: { culture: string }) {
  const lc = culture.toLowerCase();
  // Greek column
  if (lc.includes('greek') || lc.includes('гръц') || lc.includes('western'))
    return <svg width="14" height="16" viewBox="0 0 14 16" style={{ opacity: 0.2 }}><rect x="2" y="2" width="10" height="2" rx="0.5" fill="currentColor" /><rect x="3" y="4" width="2" height="9" fill="currentColor" /><rect x="9" y="4" width="2" height="9" fill="currentColor" /><rect x="1" y="13" width="12" height="2" rx="0.5" fill="currentColor" /></svg>;
  // Egyptian eye
  if (lc.includes('egypt') || lc.includes('египет'))
    return <svg width="16" height="12" viewBox="0 0 16 12" style={{ opacity: 0.2 }}><ellipse cx="8" cy="5" rx="6" ry="4" fill="none" stroke="currentColor" strokeWidth="1.2" /><circle cx="8" cy="5" r="2" fill="currentColor" /><line x1="8" y1="9" x2="10" y2="12" stroke="currentColor" strokeWidth="1" /></svg>;
  // Chinese dragon simplified
  if (lc.includes('chinese') || lc.includes('китай'))
    return <svg width="16" height="14" viewBox="0 0 16 14" style={{ opacity: 0.2 }}><path d="M2 7 Q4 2 8 4 Q12 6 14 3" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M8 4 Q10 8 12 10 Q14 12 14 11" fill="none" stroke="currentColor" strokeWidth="1" /></svg>;
  // Norse rune (simplified Ansuz)
  if (lc.includes('norse') || lc.includes('скандинав') || lc.includes('viking'))
    return <svg width="12" height="16" viewBox="0 0 12 16" style={{ opacity: 0.2 }}><line x1="6" y1="1" x2="6" y2="15" stroke="currentColor" strokeWidth="1.2" /><line x1="6" y1="4" x2="10" y2="7" stroke="currentColor" strokeWidth="1" /><line x1="6" y1="8" x2="10" y2="11" stroke="currentColor" strokeWidth="1" /></svg>;
  // Default: star shape
  return <svg width="14" height="14" viewBox="0 0 14 14" style={{ opacity: 0.15 }}><path d="M7 1 L8.5 5 L13 5.5 L9.5 8.5 L10.5 13 L7 10.5 L3.5 13 L4.5 8.5 L1 5.5 L5.5 5 Z" fill="currentColor" /></svg>;
}

function MythologyTab({ mythology, culturalMythology }: { mythology: string | null; culturalMythology?: Record<string, { name: string; nameBg?: string; descriptionBg?: string; constellationName?: string }> }) {
  const cultures = culturalMythology ? Object.values(culturalMythology).filter((c) => c.descriptionBg) : [];
  if (!mythology && cultures.length === 0) {
    return <div style={{ color: '#555', fontSize: 12, fontStyle: 'italic', padding: '20px 0', lineHeight: 1.8 }}>Няма митологични данни за този обект.<br /><span style={{ color: 'rgba(62,218,224,0.5)', fontStyle: 'normal', fontSize: 11 }}>Потърсете в Галактическия интернет</span></div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {mythology && <div className="hud-body">{mythology}</div>}
      {cultures.length > 0 && (
        <>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#999', letterSpacing: '0.06em' }}>НЕБЕСНИ КУЛТУРИ</div>
          {cultures.map((c, idx) => (
            <div key={c.name}>
              {/* Visual divider between cultures (PRD §4D) */}
              {idx > 0 && (
                <div style={{ margin: '0 0 16px' }}>
                  <AnimatedDashedLine color="rgba(232,168,64,0.5)" opacity={0.3} />
                </div>
              )}
              <div style={{ position: 'relative' }}>
                {/* Culture glyph decoration (PRD §4D) */}
                <div style={{ position: 'absolute', top: 0, right: 0, color: 'rgba(232,168,64,0.6)' }}>
                  <CultureGlyph culture={c.name} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(232,168,64,0.8)' }}>{c.nameBg ?? c.name}</span>
                  {c.constellationName && (
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontStyle: 'italic' }}>— &bdquo;{c.constellationName}&ldquo;</span>
                  )}
                </div>
                <div className="hud-body" style={{ paddingRight: 20 }}>{c.descriptionBg}</div>
              </div>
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

// ── Gallery tab (PRD §4B) ──

function GalleryTab({ images, loading, onOpenLightbox }: { images: NasaImage[]; loading: boolean; onOpenLightbox: (index: number) => void }) {
  if (loading) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} style={{
            aspectRatio: '1', background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.06)', borderRadius: 4,
            animation: 'pulse-placeholder 1.5s ease-in-out infinite',
            animationDelay: `${i * 0.1}s`,
          }} />
        ))}
      </div>
    );
  }

  if (images.length === 0) {
    return <div style={{ color: '#555', fontSize: 12, fontStyle: 'italic', padding: '20px 0', lineHeight: 1.8 }}>Няма налични изображения.<br /><span style={{ color: 'rgba(62,218,224,0.5)', fontStyle: 'normal', fontSize: 11 }}>Потърсете в Галактическия интернет</span></div>;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      {images.map((img, i) => (
        <GalleryCell key={i} image={img} onClick={() => onOpenLightbox(i)} />
      ))}
    </div>
  );
}

function GalleryCell({ image, onClick }: { image: NasaImage; onClick: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <button
      onClick={onClick}
      style={{
        position: 'relative', aspectRatio: '1', overflow: 'hidden',
        background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
        borderRadius: 4, cursor: 'pointer', padding: 0,
        transition: 'border-color 0.2s',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(100,210,255,0.3)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}
    >
      {!loaded && (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'rgba(255,255,255,0.03)',
          animation: 'pulse-placeholder 1.5s ease-in-out infinite',
        }} />
      )}
      {image.thumbnailUrl && (
        <img
          src={image.thumbnailUrl}
          alt={image.title}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          style={{
            width: '100%', height: '100%', objectFit: 'cover',
            opacity: loaded ? 1 : 0, transition: 'opacity 0.3s',
          }}
        />
      )}
    </button>
  );
}

// ── Subtitle resolver ──

/** Generate a subtitle string for the identity block header (PRD §4A) */
function resolveSubtitle(label: string, objType: string): string {
  if (objType === 'planet' || objType === 'moon') {
    const planet = PLANETS.find((p) => p.nameBg === label || p.name === label);
    if (planet) return planet.info.type;
  }
  if (objType === 'sun' || label === 'Слънце') return 'Звезда (жълто джудже, G2V)';
  if (objType === 'constellation') {
    // Find Latin abbreviation for constellation subtitle
    const abbr = Object.entries(CONSTELLATION_NAMES_BG).find(([, v]) => v === label)?.[0];
    return abbr ? `Съзвездие (${abbr})` : 'Съзвездие';
  }
  if (objType === 'star') {
    // Check star systems for spectral type from the primary star
    for (const sys of Object.values(STAR_SYSTEMS)) {
      if (sys.nameBg === label || sys.name === label) {
        const primaryType = sys.stars[0]?.type;
        return primaryType ? `Звезда (${primaryType})` : 'Звезда';
      }
    }
    return 'Звезда';
  }
  if (objType === 'mission') return 'Космическа мисия';
  if (objType === 'dso') return 'Обект от дълбокия космос';
  return '';
}

// ── Data loading ──

/** Resolve a label (possibly Bulgarian) to an English kebab-case ID.
 *  Delegates to the canonical dataIndex (11,715 entries + aliases). */
function resolveToId(label: string): string {
  return resolveId(label) ?? label.toLowerCase().replace(/[+]/g, '-').replace(/\s+/g, '-');
}

/** Resolve a BG label to an English search query for NASA Image API */
function resolveNasaQuery(label: string): string {
  return getEntry(label)?.en ?? label;
}

async function loadContent(label: string, type: string): Promise<CodexData | null> {
  try {
    if (type === 'planet' || type === 'sun' || type === 'moon') {
      return await loadPlanetContent(label);
    }
    if (type === 'constellation') {
      const constResult = await loadConstellationContent(label);
      if (constResult?.intro) return constResult;
      // Fallback: virtual nodes like "ЗВЕЗДНО НЕБЕ" may have cosmic-objects data
      const cosmicFallback = await loadCosmicContent(label);
      if (cosmicFallback?.intro) return cosmicFallback;
      return constResult;
    }
    if (type === 'dso') {
      return await loadDSOContent(label);
    }
    if (type === 'star') {
      const starResult = await loadStarContent(label);
      if (starResult?.intro) return starResult;
      // Fallback: category overviews (e.g. "Слънчева система") live in cosmic-objects
      const cosmicFallback = await loadCosmicContent(label);
      if (cosmicFallback?.intro) return cosmicFallback;
      return starResult;
    }
    if (type === 'mission' || type === 'info') {
      // 'info' nodes from SpaceTree are spacecraft/cosmic objects — route through mission loader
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
  const planetId = planet?.name.toLowerCase() ?? resolveToId(label);

  const content = await getPlanetContent(planetId);
  if (content?.intro) {
    return {
      intro: content.intro, characteristics: content.characteristics ?? null,
      mythology: content.mythology ?? null, discovery: content.discovery ?? null,
      observation: content.observation ?? null, features: content.features ?? null,
      thumbnail: content.thumbnail ?? null, facts: [], planetInfo: planet?.info,
    };
  }

  // Exoplanet fallback: find parent system via dataIndex or label stripping
  // e.g. "Проксима b" → parent "alpha-centauri", "TRAPPIST-1 d" → "trappist-1"
  const entry = getEntry(label);
  const systemId = entry?.parent
    ?? label.replace(/\s+[a-zA-Z\d]+$/, '').toLowerCase().replace(/\s+/g, '-');
  if (systemId && systemId !== planetId) {
    const sysContent = await getSystemContent(systemId);
    if (sysContent?.intro) {
      return {
        intro: sysContent.intro, characteristics: sysContent.characteristics ?? null,
        mythology: sysContent.mythology ?? null, discovery: sysContent.discovery ?? null,
        observation: null, features: null,
        thumbnail: sysContent.thumbnail ?? null, facts: sysContent.facts ?? [],
      };
    }
  }

  return {
    intro: null, characteristics: null, mythology: null, discovery: null,
    observation: null, features: null, thumbnail: null, facts: [], planetInfo: planet?.info,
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
  // Resolve label to English ID (handles Bulgarian labels like "Плутон" → "pluto")
  const resolved = resolveToId(label);
  const id = resolved.replace(/-/g, '_');
  const dashId = resolved;

  const content = await getDSOContent(id) ?? await getDSOContent(dashId);
  // If no DSO content, try cosmic-objects and cosmic-extras as fallback
  if (!content) {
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

/** Generate star info from HYG catalog data when no curated content exists */
function generateStarFallback(label: string): CodexData | null {
  // Find star by name, HR, or HD
  const q = label.toLowerCase();
  const star = HYG_STARS.find((s) => {
    if (s.name && s.name.toLowerCase() === q) return true;
    if (s.name && s.name.toLowerCase().includes(q)) return true;
    if (q.startsWith('hr') && s.hr === Number(q.replace(/^hr\s*/, ''))) return true;
    if (q.startsWith('hd') && s.hd === Number(q.replace(/^hd\s*/, ''))) return true;
    return false;
  });
  if (!star) return null;

  const distLy = starDistanceLy(star);
  const temp = bvToTemperature(star.bv);
  const spectral = temperatureToSpectralFull(temp);
  const radius = estimateRadius(star.mag, distLy / 3.26156, temp);
  const mass = estimateMass(temp);
  const constellation = star.constellation
    ? (CONSTELLATION_NAMES_BG[star.constellation] ?? star.constellation)
    : null;

  const catalogIds: string[] = [];
  if (star.hr > 0) catalogIds.push(`HR ${star.hr}`);
  if (star.hd > 0) catalogIds.push(`HD ${star.hd}`);

  const facts: string[] = [];
  facts.push(`Видима величина: ${star.mag.toFixed(2)}`);
  facts.push(`Абсолютна величина: ${star.absMag.toFixed(2)}`);
  facts.push(`Спектрален клас: ${spectral}`);
  facts.push(`Температура: ${Math.round(temp).toLocaleString()} K`);
  facts.push(`Разстояние: ${distLy < 100 ? distLy.toFixed(1) : Math.round(distLy)} светлинни години`);
  facts.push(`Радиус: ${radius.toFixed(2)} R☉`);
  facts.push(`Маса: ${mass.toFixed(2)} M☉`);
  if (constellation) facts.push(`Съзвездие: ${constellation}`);
  if (catalogIds.length > 0) facts.push(`Каталог: ${catalogIds.join(' / ')}`);

  const intro = `${label} е звезда от спектрален клас ${spectral} в ${constellation ? `съзвездие ${constellation}` : 'Млечния път'}. Намира се на ${distLy < 100 ? distLy.toFixed(1) : Math.round(distLy)} светлинни години от Слънцето с видима величина ${star.mag.toFixed(2)}.`;

  return {
    intro,
    characteristics: null,
    mythology: null,
    discovery: null,
    observation: null,
    features: null,
    thumbnail: null,
    facts,
  };
}

/** Convert structured starSystems.ts data into human-readable fact strings.
 *  If componentLabel is provided (e.g. "Спика А"), shows that star's specific data. */
function starSystemFacts(systemId: string, componentLabel?: string): string[] {
  const sys = STAR_SYSTEMS[systemId];
  if (!sys) return [];
  const facts: string[] = [];

  // Find specific star component if label provided (e.g. "Спика А" → match "Спика A")
  const targetStar = componentLabel
    ? sys.stars.find((s) => s.nameBg === componentLabel || s.name === componentLabel)
    : null;

  if (targetStar) {
    // Per-star facts
    facts.push(`${targetStar.nameBg}: спектрален клас ${targetStar.type}`);
    facts.push(`Температура: ${targetStar.temperature.toLocaleString('bg-BG')} K`);
    facts.push(`Маса: ${targetStar.mass} слънчеви маси`);
    facts.push(`Радиус: ${targetStar.radius} слънчеви радиуса`);
  } else {
    // System-level facts
    if (sys.stars.length > 0) {
      const star = sys.stars[0];
      facts.push(`Спектрален клас: ${star.type}, температура ${star.temperature.toLocaleString('bg-BG')} K`);
    }
    if (sys.stars.length > 1) {
      facts.push(`Система с ${sys.stars.length} звезди: ${sys.stars.map((s) => s.nameBg).join(', ')}`);
    }
  }

  facts.push(`Разстояние: ${sys.distanceLy.toLocaleString('bg-BG')} светлинни години`);

  if (sys.planets.length > 0) {
    facts.push(`${sys.planets.length} известни планети`);
    const habitable = sys.planets.filter((p) => p.habitable);
    if (habitable.length > 0) {
      facts.push(`В обитаемата зона: ${habitable.map((p) => p.nameBg).join(', ')}`);
    }
  }
  return facts;
}

async function loadStarContent(label: string): Promise<CodexData> {
  const id = resolveToId(label);
  const content = await getSystemContent(id);
  if (content?.intro) {
    return {
      intro: content.intro,
      characteristics: content.characteristics ?? null,
      mythology: content.mythology ?? null,
      discovery: content.discovery ?? null,
      observation: null,
      features: null,
      thumbnail: content.thumbnail ?? null,
      facts: [...starSystemFacts(id), ...(content.facts ?? [])],
    };
  }

  // Star component fallback: find parent system via dataIndex or label stripping
  // e.g. "Проксима Кентавър (C)" → parent "alpha-centauri", "Спика А" → strip "А" → "Спика"
  const entry = getEntry(label);
  const parentId = entry?.parent ?? (() => {
    // Legacy: strip trailing component letter or "(X)" suffix
    const stripped = label.replace(/\s+(\([A-Za-zА-Яа-я]+\)|[A-Za-zА-Яа-я])$/, '');
    return stripped !== label ? resolveToId(stripped) : null;
  })();
  if (parentId) {
    const parentContent = await getSystemContent(parentId);
    if (parentContent?.intro) {
      return {
        intro: parentContent.intro,
        characteristics: parentContent.characteristics ?? null,
        mythology: parentContent.mythology ?? null,
        discovery: parentContent.discovery ?? null,
        observation: null,
        features: null,
        thumbnail: parentContent.thumbnail ?? null,
        facts: [...starSystemFacts(parentId, label), ...(parentContent.facts ?? [])],
      };
    }
  }

  // Fallback: generate from HYG catalog data
  const fallback = generateStarFallback(label);
  if (fallback) return fallback;

  // Fallback: try cosmic content (overview pages)
  const cosmicFallback = await loadCosmicContent(label);
  if (cosmicFallback?.intro) return cosmicFallback;

  return {
    intro: null, characteristics: null, mythology: null,
    discovery: null, observation: null, features: null,
    thumbnail: null, facts: [],
  };
}

async function loadMissionContent(label: string): Promise<CodexData> {
  const id = resolveToId(label);

  // Fetch static content + NASA live data in parallel
  const [cosmic, concept, nasaData] = await Promise.all([
    getCosmicObjectContent(id),
    getConceptContent(id),
    enrichMission(id, id),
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

/** Resolve Bulgarian label → English name from static data */
function resolveEnglishName(label: string): string {
  return getEntry(label)?.en ?? label;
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
      // Star proper names — use English name so EN Wikipedia fallback actually works
      const enName = resolveEnglishName(label);
      article = await wikiSmartFetch(enName + ' (star)');
      if (!article) article = await wikiSmartFetch(enName);
      if (article && !articleMatchesQuery(article.title, enName)) {
        article = null;
      }
    } else if (objType === 'dso') {
      // DSO — use English name with astronomical suffixes to avoid wrong articles
      const enName = resolveEnglishName(label);
      article = await wikiSmartFetch(enName + ' (nebula)');
      if (!article) article = await wikiSmartFetch(enName + ' (galaxy)');
      if (!article) article = await wikiSmartFetch(enName + ' (cluster)');
      if (!article && isSafeCatalogName(enName)) {
        article = await wikiSmartFetch(enName);
      }
      if (article && (article.isDisambiguation || !articleMatchesQuery(article.title, enName))) {
        article = null;
      }
    }
    // Last resort — try bare label in Wikipedia (covers categories like "Екзопланети")
    if (!article) {
      article = await wikiSmartFetch(label);
      if (article && article.isDisambiguation) article = null;
    }

    if (!article) return null;

    // Translate EN articles to BG via MyMemory (proxied in production)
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
