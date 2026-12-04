// ---------------------------------------------------------------------------
// Wikipedia integration — shared TypeScript types
// Ported from the Earth close-up prototype (branch prototype/earth-closeup)
// ---------------------------------------------------------------------------

/** Language of article content */
export type WikiLang = 'bg' | 'en' | 'bg-auto';

/** Single image from Wikipedia/Commons */
export interface WikiImage {
  url: string;
  caption: string;
  full: string;
}

/** Wikidata structured properties for an entity */
export interface WikidataInfo {
  qid: string;
  instanceOf: string[];
  occupations: string[];
  coordinates: { lat: number; lon: number } | null;
  population: number | null;
  area: number | null;
  capital: string | null;
  country: string | null;
  image: string | null;
  website: string | null;
  elevation: number | null;
}

/** A fully-fetched Wikipedia article */
export interface WikiArticle {
  title: string;
  extract: string;
  lang: WikiLang;
  fullurl: string;
  thumbnail?: string;
  related: string[];
  images: WikiImage[];
  bgTitle?: string | null;
  isDisambiguation: boolean;
  keywords: string[];
  wikidata: WikidataInfo | null;
}

/** Search suggestion from opensearch API */
export interface WikiSuggestion {
  title: string;
  desc: string;
  url: string;
  lang: WikiLang;
}

/** Cache entry with TTL */
export interface WikiCacheEntry {
  article: WikiArticle;
  timestamp: number;
}
