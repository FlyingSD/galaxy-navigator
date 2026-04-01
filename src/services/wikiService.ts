// ---------------------------------------------------------------------------
// Wikipedia API service — BG-first, EN fallback, full error handling
// ---------------------------------------------------------------------------
// Fixes all 6 CRITICAL issues from prototype analysis:
// 1. HTTP status check on every fetch
// 2. Safe property access (no crash on undefined pg)
// 3. MyMemory quota guard (detects warning strings)
// 4. wikiImages uses Commons API (not hardcoded EN_WIKI)
// 5. Safe extract?.length access
// 6. AbortController support on every fetch
// ---------------------------------------------------------------------------

import type {
  WikiArticle,
  WikiImage,
  WikiLang,
  WikiSuggestion,
  WikiCacheEntry,
  WikidataInfo,
} from './wikiTypes';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BG_WIKI = 'https://bg.wikipedia.org/w/api.php'
const EN_WIKI = 'https://en.wikipedia.org/w/api.php'
const COMMONS_WIKI = 'https://commons.wikimedia.org/w/api.php'

const FETCH_TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 15 * 60 * 1_000 // 15 minutes
const MAX_TRANSLATE_CHUNKS = 6
const CHUNK_SIZE = 450

// Article cache (in-memory, survives within session)
const articleCache = new Map<string, WikiCacheEntry>()

// ---------------------------------------------------------------------------
// Wikipedia API response shapes (no `any`)
// ---------------------------------------------------------------------------

interface WikiPage {
  pageid?: number
  title: string
  missing?: string
  extract?: string
  fullurl?: string
  thumbnail?: { source: string }
  original?: { source: string }
  links?: Array<{ title: string }>
  categories?: Array<{ title: string }>
  langlinks?: Array<{ lang: string; '*': string }>
  images?: Array<{ title: string }>
}

interface WikiQueryResponse {
  query?: {
    pages?: Record<string, WikiPage>
  }
}

interface WikiOpenSearchResponse extends Array<unknown> {
  0: string // query
  1: string[] // titles
  2: string[] // descriptions
  3: string[] // urls
}

interface WikiImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        imageinfo?: Array<{
          url: string
          thumburl?: string
          extmetadata?: {
            ImageDescription?: { value: string }
          }
        }>
      }
    >
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function wikiUrl(base: string, params: Record<string, string>): string {
  const search = new URLSearchParams({
    ...params,
    format: 'json',
    origin: '*',
  })
  return `${base}?${search.toString()}`
}

/** Safe fetch with timeout, HTTP status check, and abort support */
async function fetchSafe<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T | null> {
  try {
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS)
    // Combine user signal + timeout
    const combined = signal
      ? AbortSignal.any([signal, timeoutSignal])
      : timeoutSignal

    const res = await fetch(url, {
      signal: combined,
      headers: { 'Api-User-Agent': 'StellarAtlas/1.0 (educational; kristiantimnevski@gmail.com)' },
    })
    if (!res.ok) {
      console.warn(`[wikiService] HTTP ${res.status} for ${url.slice(0, 100)}`)
      return null
    }
    return (await res.json()) as T
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      // Intentional abort — not an error
      return null
    }
    console.warn('[wikiService] fetch failed:', err)
    return null
  }
}

/** Decode HTML entities in image captions — uses DOMParser (safe, no XSS) */
function decodeEntities(raw: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(raw, 'text/html')
    return doc.body.textContent ?? ''
  }
  // SSR fallback — basic entity decode
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
}

/** Check if a page is a disambiguation page */
function isDisambiguationPage(categories: Array<{ title: string }> | undefined): boolean {
  if (!categories) return false
  return categories.some((c) =>
    /(disambig|пояснение|disambiguation)/i.test(c.title),
  )
}

/** Filter related links — remove service pages */
const SERVICE_PAGE_RE =
  /^(Списък|List of|Wikipedia|Портал|Категория|Category|Template|Шаблон|Help|Помощ|Модул|Module|File|Файл)/i

function filterRelatedLinks(links: Array<{ title: string }> | undefined): string[] {
  if (!links) return []
  return links
    .map((l) => l.title)
    .filter((t) => !SERVICE_PAGE_RE.test(t))
    .slice(0, 15)
}

/** Extract keywords from categories + related links */
function extractKeywords(
  categories: Array<{ title: string }> | undefined,
  related: string[],
): string[] {
  const keywords: string[] = []

  // From categories (remove "Категория:" prefix)
  if (categories) {
    for (const cat of categories) {
      const clean = cat.title
        .replace(/^Категория:/i, '')
        .replace(/^Category:/i, '')
        .trim()
      if (clean && !/(stub|мъниче|hidden|скрит)/i.test(clean)) {
        keywords.push(clean)
      }
    }
  }

  // Top related links as keywords (first 5)
  for (const r of related.slice(0, 5)) {
    if (!keywords.includes(r)) {
      keywords.push(r)
    }
  }

  return keywords.slice(0, 12)
}

// ---------------------------------------------------------------------------
// Image blacklist (logos, icons, maintenance images)
// ---------------------------------------------------------------------------

const IMAGE_BLACKLIST_RE =
  /Commons-logo|Wikimedia|Icon|Symbol|Logo|Ambox|Edit-|Lock-|Question|Stub|Folder|Portal|Crystal|Nuvola|Fairytale|Gnome|Wikt|Padlock|Semi-protection|Increase|Decrease|Steady|P_history|Cscr-featured|Featured_article|Good_article|Disambig|Red_pog|Green_pog|Blue_pog|Gnome-globe|Information_icon|Tango-|Coat_of_arms/i

const IMAGE_EXTENSION_RE = /\.(jpg|jpeg|png|webp)$/i

// ---------------------------------------------------------------------------
// Core API functions
// ---------------------------------------------------------------------------

/** Search suggestions (opensearch API) */
export async function wikiSuggest(
  query: string,
  signal?: AbortSignal,
): Promise<WikiSuggestion[]> {
  if (query.trim().length < 2) return []

  const results: WikiSuggestion[] = []

  // BG suggestions
  const bgData = await fetchSafe<WikiOpenSearchResponse>(
    wikiUrl(BG_WIKI, { action: 'opensearch', search: query, limit: '6' }),
    signal,
  )
  if (bgData && Array.isArray(bgData[1])) {
    const titles = bgData[1] as string[]
    const descs = (bgData[2] ?? []) as string[]
    const urls = (bgData[3] ?? []) as string[]
    for (let i = 0; i < titles.length; i++) {
      results.push({
        title: titles[i],
        desc: descs[i]?.slice(0, 100) ?? '',
        url: urls[i] ?? '',
        lang: 'bg',
      })
    }
  }

  // EN suggestions (if query has latin chars or BG returned few results)
  const hasLatin = /[a-zA-Z]/.test(query)
  if (hasLatin || results.length < 3) {
    const enData = await fetchSafe<WikiOpenSearchResponse>(
      wikiUrl(EN_WIKI, { action: 'opensearch', search: query, limit: '4' }),
      signal,
    )
    if (enData && Array.isArray(enData[1])) {
      const titles = enData[1] as string[]
      const descs = (enData[2] ?? []) as string[]
      const urls = (enData[3] ?? []) as string[]
      const existingTitles = new Set(results.map((r) => r.title.toLowerCase()))
      for (let i = 0; i < titles.length; i++) {
        if (!existingTitles.has(titles[i].toLowerCase())) {
          results.push({
            title: titles[i],
            desc: descs[i]?.slice(0, 100) ?? '',
            url: urls[i] ?? '',
            lang: 'en',
          })
        }
      }
    }
  }

  return results.slice(0, 8)
}

/** Fetch full article data (extracts, links, categories, langlinks, images) */
async function wikiArticleFull(
  title: string,
  lang: WikiLang,
  signal?: AbortSignal,
): Promise<WikiPage | null> {
  const base = lang === 'en' ? EN_WIKI : BG_WIKI

  const params: Record<string, string> = {
    action: 'query',
    titles: title,
    prop: 'extracts|pageimages|info|links|categories|images',
    explaintext: 'true',
    exsectionformat: 'plain',
    piprop: 'thumbnail|original',
    pithumbsize: '800',
    inprop: 'url',
    redirects: '1',
    pllimit: '50',
    plnamespace: '0',
    cllimit: '20',
    imlimit: '20',
  }

  // For EN articles: also fetch langlinks to check for BG version
  if (lang === 'en') {
    params.prop += '|langlinks'
    params.lllang = 'bg'
    params.lllimit = '1'
  }

  const data = await fetchSafe<WikiQueryResponse>(wikiUrl(base, params), signal)
  if (!data?.query?.pages) return null

  const pg = Object.values(data.query.pages)[0] ?? null
  if (!pg || pg.missing !== undefined) return null

  return pg
}

/** Fetch image URLs from Commons (FIX #4: use COMMONS_WIKI, not EN_WIKI) */
async function fetchImageUrls(
  imageList: Array<{ title: string }>,
  signal?: AbortSignal,
): Promise<WikiImage[]> {
  // Filter by extension and blacklist
  const validImages = imageList
    .map((i) => i.title)
    .filter((t) => IMAGE_EXTENSION_RE.test(t))
    .filter((t) => !IMAGE_BLACKLIST_RE.test(t))
    .slice(0, 6)

  if (validImages.length === 0) return []

  const results = await Promise.all(
    validImages.map(async (imgTitle): Promise<WikiImage | null> => {
      try {
        const data = await fetchSafe<WikiImageInfoResponse>(
          wikiUrl(COMMONS_WIKI, {
            action: 'query',
            titles: imgTitle,
            prop: 'imageinfo',
            iiprop: 'url|extmetadata',
            iiurlwidth: '600',
          }),
          signal,
        )

        if (!data?.query?.pages) return null
        const pg = Object.values(data.query.pages)[0]
        const info = pg?.imageinfo?.[0]
        if (!info) return null

        const rawCaption =
          info.extmetadata?.ImageDescription?.value ?? ''
        // Strip HTML tags, then decode entities safely
        const stripped = rawCaption.replace(/<[^>]*>/g, '').slice(0, 150)
        const caption = decodeEntities(stripped)

        return {
          url: info.thumburl ?? info.url,
          caption,
          full: info.url,
        }
      } catch {
        return null
      }
    }),
  )

  return results.filter((r): r is WikiImage => r !== null).slice(0, 4)
}

// ---------------------------------------------------------------------------
// Wikidata — structured properties
// ---------------------------------------------------------------------------

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'

/** Property IDs we care about */
const WD_PROPS = {
  instanceOf: 'P31',
  occupation: 'P106',
  coordinates: 'P625',
  population: 'P1082',
  area: 'P2046',
  capital: 'P36',
  country: 'P17',
  image: 'P18',
  website: 'P856',
  elevation: 'P2044',
} as const

interface WdClaim {
  mainsnak?: {
    datavalue?: {
      type: string
      value: unknown
    }
  }
}

interface WdEntity {
  id: string
  labels?: Record<string, { value: string }>
  claims?: Record<string, WdClaim[]>
}

interface WdEntitiesResponse {
  entities?: Record<string, WdEntity>
}

/** Extract a numeric quantity from a Wikidata claim */
function wdQuantity(claims: WdClaim[] | undefined): number | null {
  if (!claims || claims.length === 0) return null
  // Get the most recent (last) claim
  const claim = claims[claims.length - 1]
  const val = claim.mainsnak?.datavalue?.value
  if (val && typeof val === 'object' && 'amount' in val) {
    return parseFloat(String((val as { amount: string }).amount))
  }
  return null
}

/** Extract a string from a Wikidata claim (entity label via QID) */
function wdEntityLabel(claims: WdClaim[] | undefined, entity: WdEntity): string | null {
  if (!claims || claims.length === 0) return null
  const val = claims[0].mainsnak?.datavalue?.value
  if (val && typeof val === 'object' && 'id' in val) {
    // Return the QID — we'll resolve labels in a batch if needed
    // For now, check if entity labels have it
    const qid = String((val as { id: string }).id)
    // Try to get label from the entity's own labels (won't work for referenced entities)
    // This is a simplification — full resolution would need another API call
    void qid
    void entity
    return qid
  }
  return null
}

/** Extract a simple string value from a Wikidata claim */
function wdString(claims: WdClaim[] | undefined): string | null {
  if (!claims || claims.length === 0) return null
  const val = claims[0].mainsnak?.datavalue?.value
  if (typeof val === 'string') return val
  return null
}

/** Fetch Wikidata entity by Wikipedia article title */
export async function fetchWikidata(
  title: string,
  lang: WikiLang,
  signal?: AbortSignal,
): Promise<WikidataInfo | null> {
  const site = lang === 'en' ? 'enwiki' : 'bgwiki'

  // Step 1: Get entity by Wikipedia title
  const data = await fetchSafe<WdEntitiesResponse>(
    wikiUrl(WIKIDATA_API, {
      action: 'wbgetentities',
      sites: site,
      titles: title,
      props: 'claims|labels',
      languages: 'bg|en',
    }),
    signal,
  )

  if (!data?.entities) return null
  const entity = Object.values(data.entities)[0]
  if (!entity || !entity.claims) return null

  const claims = entity.claims

  // Parse coordinates (P625)
  let coordinates: WikidataInfo['coordinates'] = null
  const coordClaims = claims[WD_PROPS.coordinates]
  if (coordClaims && coordClaims[0]) {
    const val = coordClaims[0].mainsnak?.datavalue?.value
    if (val && typeof val === 'object' && 'latitude' in val && 'longitude' in val) {
      const geo = val as { latitude: number; longitude: number }
      coordinates = { lat: geo.latitude, lon: geo.longitude }
    }
  }

  // Parse instanceOf (P31) — get labels
  const instanceOf: string[] = []
  const instanceClaims = claims[WD_PROPS.instanceOf]
  if (instanceClaims) {
    for (const claim of instanceClaims.slice(0, 3)) {
      const val = claim.mainsnak?.datavalue?.value
      if (val && typeof val === 'object' && 'id' in val) {
        instanceOf.push(String((val as { id: string }).id))
      }
    }
  }

  // Parse occupation (P106) — QIDs for content filtering
  const occupations: string[] = []
  const occupationClaims = claims[WD_PROPS.occupation]
  if (occupationClaims) {
    for (const claim of occupationClaims.slice(0, 5)) {
      const val = claim.mainsnak?.datavalue?.value
      if (val && typeof val === 'object' && 'id' in val) {
        occupations.push(String((val as { id: string }).id))
      }
    }
  }

  // Parse image (P18)
  const imageFilename = wdString(claims[WD_PROPS.image])

  return {
    qid: entity.id,
    instanceOf,
    occupations,
    coordinates,
    population: wdQuantity(claims[WD_PROPS.population]),
    area: wdQuantity(claims[WD_PROPS.area]),
    capital: wdEntityLabel(claims[WD_PROPS.capital], entity),
    country: wdEntityLabel(claims[WD_PROPS.country], entity),
    image: imageFilename,
    website: wdString(claims[WD_PROPS.website]),
    elevation: wdQuantity(claims[WD_PROPS.elevation]),
  }
}

// ---------------------------------------------------------------------------
// Translation
// ---------------------------------------------------------------------------

/** Translate EN→BG via MyMemory (with quota detection) */
async function translateText(
  text: string,
  signal?: AbortSignal,
): Promise<{ translated: string; truncated: boolean }> {
  // Split into ~450 char chunks at sentence boundaries
  const chunks: string[] = []
  let remaining = text
  while (remaining.length > 0) {
    if (remaining.length <= CHUNK_SIZE) {
      chunks.push(remaining)
      break
    }
    let cut = remaining.lastIndexOf('. ', CHUNK_SIZE)
    if (cut < 100) cut = remaining.lastIndexOf(' ', CHUNK_SIZE)
    if (cut < 100) cut = CHUNK_SIZE
    chunks.push(remaining.slice(0, cut + 1))
    remaining = remaining.slice(cut + 1)
  }

  const results: string[] = []

  for (const chunk of chunks.slice(0, MAX_TRANSLATE_CHUNKS)) {
    try {
      const data = await fetchSafe<{
        responseStatus: number
        responseData?: { translatedText: string }
      }>(
        `${import.meta.env.PROD ? '/galaxy-navigator/api/translate-proxy.php' : 'https://api.mymemory.translated.net/get'}?q=${encodeURIComponent(chunk)}&langpair=en|bg`,
        signal,
      )

      if (!data) {
        results.push(chunk)
        continue
      }

      // FIX #3: Detect MyMemory quota exhaustion
      const translated = data.responseData?.translatedText ?? ''
      if (
        data.responseStatus !== 200 ||
        /MYMEMORY WARNING|PLEASE CONTACT/i.test(translated)
      ) {
        // Quota exhausted — return original text for remaining chunks
        results.push(chunk)
        break
      }

      results.push(translated)
    } catch {
      results.push(chunk)
    }
  }

  const truncated = chunks.length > MAX_TRANSLATE_CHUNKS
  let output = results.join('')
  if (truncated) {
    output += '\n\n[… текстът е съкратен, пълната статия е в Wikipedia]'
  }

  return { translated: output, truncated }
}

/** Try to get BG version, or machine-translate EN */
export async function translateArticle(
  article: WikiArticle,
  signal?: AbortSignal,
): Promise<WikiArticle> {
  // Strategy 1: EN article has a BG Wikipedia equivalent — load it
  if (article.bgTitle) {
    const bgPage = await wikiArticleFull(article.bgTitle, 'bg', signal)
    if (bgPage && (bgPage.extract?.length ?? 0) > 80) {
      const images = await fetchImageUrls(bgPage.images ?? [], signal)
      const related = filterRelatedLinks(bgPage.links)
      const keywords = extractKeywords(bgPage.categories, related)
      return {
        title: bgPage.title,
        extract: bgPage.extract ?? '',
        lang: 'bg',
        fullurl: bgPage.fullurl ?? article.fullurl,
        thumbnail: bgPage.thumbnail?.source,
        related,
        images: images.length > 0 ? images : article.images,
        bgTitle: null,
        isDisambiguation: isDisambiguationPage(bgPage.categories),
        keywords,
        wikidata: article.wikidata, // preserve from original
      }
    }
  }

  // Strategy 2: Machine translate via MyMemory
  const { translated } = await translateText(article.extract, signal)

  return {
    ...article,
    extract: translated,
    lang: 'bg-auto',
  }
}

// ---------------------------------------------------------------------------
// Main entry point — smart fetch with cache
// ---------------------------------------------------------------------------

/**
 * Fetch a Wikipedia article with BG→EN fallback.
 * Returns cached result if available and fresh.
 */
export async function wikiSmartFetch(
  query: string,
  signal?: AbortSignal,
): Promise<WikiArticle | null> {
  const cacheKey = query.toLowerCase().trim()

  // Check cache
  const cached = articleCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.article
  }

  // 1. Try BG Wikipedia — exact title first, then opensearch fallback
  //    This prevents "Ирак" matching "ИРА" (Irish Republican Army) via fuzzy search
  let bgPage = await wikiArticleFull(query, 'bg', signal)

  if (!bgPage || (bgPage.extract?.length ?? 0) <= 100) {
    // Exact title miss — try opensearch
    const bgSearch = await fetchSafe<WikiOpenSearchResponse>(
      wikiUrl(BG_WIKI, { action: 'opensearch', search: query, limit: '3' }),
      signal,
    )
    const bgTitles = (bgSearch as unknown as string[][])?.[1] ?? []
    // Pick the best match — prefer exact case-insensitive match
    const exactMatch = bgTitles.find(
      (t) => t.toLowerCase() === query.toLowerCase(),
    )
    const bgTitle = exactMatch ?? bgTitles[0]
    if (bgTitle && bgTitle !== query) {
      bgPage = await wikiArticleFull(bgTitle, 'bg', signal)
    }
  }

  if (bgPage && (bgPage.extract?.length ?? 0) > 100) {
      // Fetch images and Wikidata in parallel
      const [images, wikidata] = await Promise.all([
        fetchImageUrls(bgPage.images ?? [], signal),
        fetchWikidata(bgPage.title, 'bg', signal),
      ])
      const related = filterRelatedLinks(bgPage.links)
      const keywords = extractKeywords(bgPage.categories, related)
      const article: WikiArticle = {
        title: bgPage.title,
        extract: bgPage.extract ?? '',
        lang: 'bg',
        fullurl: bgPage.fullurl ?? '',
        thumbnail: bgPage.thumbnail?.source,
        related,
        images,
        bgTitle: null,
        isDisambiguation: isDisambiguationPage(bgPage.categories),
        keywords,
        wikidata,
      }

      articleCache.set(cacheKey, { article, timestamp: Date.now() })
      return article
  }

  // 2. Fallback: EN Wikipedia — exact title first, then opensearch
  let enPage = await wikiArticleFull(query, 'en', signal)

  if (!enPage || (enPage.extract?.length ?? 0) === 0) {
    const enSearch = await fetchSafe<WikiOpenSearchResponse>(
      wikiUrl(EN_WIKI, { action: 'opensearch', search: query, limit: '3' }),
      signal,
    )
    const enTitles = (enSearch as unknown as string[][])?.[1] ?? []
    const exactMatch = enTitles.find(
      (t) => t.toLowerCase() === query.toLowerCase(),
    )
    const enTitle = exactMatch ?? enTitles[0]
    if (enTitle && enTitle !== query) {
      enPage = await wikiArticleFull(enTitle, 'en', signal)
    }
  }

  if (enPage && (enPage.extract?.length ?? 0) > 0) {
    const [images, wikidata] = await Promise.all([
      fetchImageUrls(enPage.images ?? [], signal),
      fetchWikidata(enPage.title, 'en', signal),
    ])
    const related = filterRelatedLinks(enPage.links)
    const keywords = extractKeywords(enPage.categories, related)
    const bgEquiv =
      enPage.langlinks && enPage.langlinks[0]
        ? enPage.langlinks[0]['*']
        : null

    const article: WikiArticle = {
      title: enPage.title,
      extract: enPage.extract ?? '',
      lang: 'en',
      fullurl: enPage.fullurl ?? '',
      thumbnail: enPage.thumbnail?.source,
      related,
      images,
      bgTitle: bgEquiv,
      isDisambiguation: isDisambiguationPage(enPage.categories),
      keywords,
      wikidata,
    }

    articleCache.set(cacheKey, { article, timestamp: Date.now() })
    return article
  }

  return null
}

/**
 * Fetch Wikipedia article for a COUNTRY specifically.
 * Uses the ENGLISH name (from REST Countries) to search EN Wikipedia first —
 * English country names are always unambiguous ("Spain", "Niger", "Iraq").
 * Then checks for BG langlink to load the Bulgarian version.
 */
export async function wikiSmartFetchCountry(
  nameEnglish: string,
  signal?: AbortSignal,
): Promise<WikiArticle | null> {
  const cacheKey = `country:${nameEnglish.toLowerCase()}`
  const cached = articleCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.article
  }

  // Step 1: Fetch EN Wikipedia by exact English name (always unambiguous)
  const enPage = await wikiArticleFull(nameEnglish, 'en', signal)
  if (!enPage || (enPage.extract?.length ?? 0) === 0) {
    // English name not found — very unlikely for countries, but fallback
    return wikiSmartFetch(nameEnglish, signal)
  }

  // Step 2: Check if BG version exists via langlinks
  const bgTitle =
    enPage.langlinks && enPage.langlinks[0]
      ? enPage.langlinks[0]['*']
      : null

  if (bgTitle) {
    // Load the BG article directly
    const bgPage = await wikiArticleFull(bgTitle, 'bg', signal)
    if (bgPage && (bgPage.extract?.length ?? 0) > 100) {
      const article = await buildArticle(bgPage, 'bg', signal)
      articleCache.set(cacheKey, { article, timestamp: Date.now() })
      return article
    }
  }

  // Step 3: No BG version — return EN article
  const article = await buildArticle(enPage, 'en', signal)
  article.bgTitle = bgTitle
  articleCache.set(cacheKey, { article, timestamp: Date.now() })
  return article
}

/** Helper: build WikiArticle from a fetched WikiPage */
async function buildArticle(
  page: NonNullable<Awaited<ReturnType<typeof wikiArticleFull>>>,
  lang: WikiLang,
  signal?: AbortSignal,
): Promise<WikiArticle> {
  const [images, wikidata] = await Promise.all([
    fetchImageUrls(page.images ?? [], signal),
    fetchWikidata(page.title, lang, signal),
  ])
  const related = filterRelatedLinks(page.links)
  const keywords = extractKeywords(page.categories, related)
  const bgEquiv =
    lang === 'en' && page.langlinks && page.langlinks[0]
      ? page.langlinks[0]['*']
      : null

  const article: WikiArticle = {
    title: page.title,
    extract: page.extract ?? '',
    lang,
    fullurl: page.fullurl ?? '',
    thumbnail: page.thumbnail?.source,
    related,
    images,
    bgTitle: bgEquiv,
    isDisambiguation: isDisambiguationPage(page.categories),
    keywords,
    wikidata,
  }

  articleCache.set(page.title.toLowerCase(), { article, timestamp: Date.now() })
  return article
}

/**
 * Fetch Wikipedia article by Nominatim's `extratags.wikipedia` tag.
 * Format: "bg:Витоша" or "en:Vitosha" — lang:title.
 * This is the most reliable way: Nominatim gives us the EXACT article.
 * If tag is in BG → load directly. If EN → check for BG langlink.
 */
export async function wikiSmartFetchByTag(
  wikiTag: string,
  signal?: AbortSignal,
): Promise<WikiArticle | null> {
  const cacheKey = `tag:${wikiTag.toLowerCase()}`
  const cached = articleCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.article
  }

  // Parse "bg:Витоша" → { lang: "bg", title: "Витоша" }
  const colonIdx = wikiTag.indexOf(':')
  if (colonIdx < 1) return wikiSmartFetch(wikiTag, signal)

  const tagLang = wikiTag.slice(0, colonIdx) as 'bg' | 'en'
  const tagTitle = wikiTag.slice(colonIdx + 1)

  if (tagLang === 'bg') {
    // Direct BG article
    const page = await wikiArticleFull(tagTitle, 'bg', signal)
    if (page && (page.extract?.length ?? 0) > 50) {
      const article = await buildArticle(page, 'bg', signal)
      articleCache.set(cacheKey, { article, timestamp: Date.now() })
      return article
    }
  }

  // EN or other language — fetch and check for BG langlink
  const enPage = await wikiArticleFull(tagTitle, 'en', signal)
  if (!enPage || (enPage.extract?.length ?? 0) === 0) {
    return null
  }

  // Try BG version via langlinks
  const bgTitle =
    enPage.langlinks && enPage.langlinks[0]
      ? enPage.langlinks[0]['*']
      : null

  if (bgTitle) {
    const bgPage = await wikiArticleFull(bgTitle, 'bg', signal)
    if (bgPage && (bgPage.extract?.length ?? 0) > 50) {
      const article = await buildArticle(bgPage, 'bg', signal)
      articleCache.set(cacheKey, { article, timestamp: Date.now() })
      return article
    }
  }

  // No BG — return EN
  const article = await buildArticle(enPage, 'en', signal)
  article.bgTitle = bgTitle
  articleCache.set(cacheKey, { article, timestamp: Date.now() })
  return article
}

/** Clear the article cache */
export function clearWikiCache(): void {
  articleCache.clear()
}

/** Get cache size (for debugging) */
export function getWikiCacheSize(): number {
  return articleCache.size
}
