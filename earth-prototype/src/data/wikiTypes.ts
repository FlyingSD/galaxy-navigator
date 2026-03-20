// ---------------------------------------------------------------------------
// Wikipedia integration — shared TypeScript types
// ---------------------------------------------------------------------------

/** Language of article content */
export type WikiLang = 'bg' | 'en' | 'bg-auto'

/** Single image from Wikipedia/Commons */
export interface WikiImage {
  url: string
  caption: string
  full: string
}

/** Wikidata structured properties for an entity */
export interface WikidataInfo {
  /** Wikidata entity ID (e.g. "Q241" for Cuba) */
  qid: string
  /** P31 — instance of (e.g. "country", "city", "mountain") */
  instanceOf: string[]
  /** P625 — geographic coordinates */
  coordinates: { lat: number; lon: number } | null
  /** P1082 — population (most recent value) */
  population: number | null
  /** P2046 — area in km² */
  area: number | null
  /** P36 — capital (label) */
  capital: string | null
  /** P17 — country (label) */
  country: string | null
  /** P18 — main image filename on Commons */
  image: string | null
  /** P856 — official website */
  website: string | null
  /** P2044 — elevation above sea level (meters) */
  elevation: number | null
}

/** A fully-fetched Wikipedia article */
export interface WikiArticle {
  title: string
  extract: string
  lang: WikiLang
  fullurl: string
  thumbnail?: string
  related: string[]
  images: WikiImage[]
  /** If EN article has a BG Wikipedia equivalent */
  bgTitle?: string | null
  /** Whether this is a disambiguation page */
  isDisambiguation: boolean
  /** Suggested keywords extracted from categories + links */
  keywords: string[]
  /** Structured data from Wikidata (coordinates, population, etc.) */
  wikidata: WikidataInfo | null
}

/** Search suggestion from opensearch API */
export interface WikiSuggestion {
  title: string
  desc: string
  url: string
  lang: WikiLang
}

/** Cache entry with TTL */
export interface WikiCacheEntry {
  article: WikiArticle
  timestamp: number
}

/** State for the wiki panel in the store */
export interface WikiState {
  // Current article
  wikiArticle: WikiArticle | null
  wikiLoading: boolean
  wikiError: string | null

  // Search
  wikiSuggestions: WikiSuggestion[]
  wikiSearchQuery: string

  // Navigation history (for back button)
  wikiHistory: string[]

  // Actions
  setWikiArticle(article: WikiArticle | null): void
  setWikiLoading(loading: boolean): void
  setWikiError(error: string | null): void
  setWikiSuggestions(suggestions: WikiSuggestion[]): void
  setWikiSearchQuery(query: string): void
  pushWikiHistory(title: string): void
  popWikiHistory(): string | undefined
  clearWiki(): void
}
