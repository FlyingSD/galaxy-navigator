/**
 * Universal search index — covers DATA_INDEX (11,715) + HYG named stars.
 * Pure data module, no React. Used by UniversalSearch, WorkspacePanel, quiz, etc.
 */

import { DATA_INDEX, type DataEntry } from '../data/dataIndex';
import { stars as HYG_STARS } from './starPositions';

// ── Search result type ───────────────────────────────────────────────────────

export interface SearchResult {
  /** Display name (BG preferred) */
  label: string;
  /** Secondary text (type, catalog, etc.) */
  detail: string;
  /** Type icon */
  icon: string;
  /** Category accent color */
  color: string;
  /** Object type for panel routing */
  type: string;
  /** DataEntry if from DATA_INDEX (null for HYG-only stars) */
  entry: DataEntry | null;
  /** EN name (for display under BG) */
  en: string;
}

// ── Colors & icons by type ───────────────────────────────────────────────────

export const TYPE_COLORS: Record<string, string> = {
  star: '#e8a840', system: '#3edae0', planet: '#4ade80',
  moon: '#4ade80', nebula: '#e06055', dso: '#e06055',
  constellation: '#e8a840', spacecraft: '#4ade80',
  comet: '#aa66ff', asteroid: '#aa66ff',
  concept: '#888', region: '#888', phenomenon: '#3edae0',
};

export const TYPE_ICONS: Record<string, string> = {
  star: '★', system: '☉', planet: '●', moon: '○',
  nebula: '◎', dso: '◎', constellation: '⋆',
  spacecraft: '▸', comet: '☄', asteroid: '◇',
  concept: 'ℹ', region: '◈', phenomenon: '✧',
};

// ── Search index — built lazily, cached ──────────────────────────────────────

interface IndexEntry {
  result: SearchResult;
  bgLower: string;
  enLower: string;
}

let _cachedIndex: IndexEntry[] | null = null;

function getSearchIndex(): IndexEntry[] {
  if (_cachedIndex) return _cachedIndex;

  const index: IndexEntry[] = [];
  const seenLabels = new Set<string>();

  // 1. DATA_INDEX (11,715 entries — planets, stars, systems, DSO, etc.)
  for (const entry of Object.values(DATA_INDEX)) {
    seenLabels.add(entry.bg);
    index.push({
      result: {
        label: entry.bg,
        detail: entry.type,
        icon: TYPE_ICONS[entry.type] ?? '·',
        color: TYPE_COLORS[entry.type] ?? '#888',
        type: entry.type,
        entry,
        en: entry.en,
      },
      bgLower: entry.bg.toLowerCase(),
      enLower: entry.en.toLowerCase(),
    });
  }

  // 2. HYG stars with names (not already in DATA_INDEX)
  for (const star of HYG_STARS) {
    if (!star.name || seenLabels.has(star.name)) continue;
    seenLabels.add(star.name);
    index.push({
      result: {
        label: star.name,
        detail: star.constellation ? `HYG · ${star.constellation}` : 'HYG',
        icon: '★',
        color: '#e8a840',
        type: 'star',
        entry: null,
        en: star.name,
      },
      bgLower: star.name.toLowerCase(),
      enLower: star.name.toLowerCase(),
    });
  }

  _cachedIndex = index;
  return index;
}

// ── Search function ──────────────────────────────────────────────────────────

export function searchAll(query: string, limit = 8): SearchResult[] {
  if (!query || query.length < 2) return [];
  const q = query.toLowerCase();
  const index = getSearchIndex();

  const startsWith: SearchResult[] = [];
  const contains: SearchResult[] = [];

  for (const { result, bgLower, enLower } of index) {
    if (bgLower.startsWith(q) || enLower.startsWith(q)) {
      startsWith.push(result);
      if (startsWith.length >= limit) return startsWith;
    } else if (bgLower.includes(q) || enLower.includes(q)) {
      contains.push(result);
    }
  }

  const combined = startsWith;
  for (const r of contains) {
    combined.push(r);
    if (combined.length >= limit) break;
  }
  return combined;
}
