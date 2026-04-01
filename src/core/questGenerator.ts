/**
 * Quest Generator — generates exploration quests from unread objects.
 *
 * A quest = "read about object X in the Codex". Completion = readInfo === true.
 * Objects are picked from the full data catalog, filtered against what the user
 * has already read. Templates rotate to avoid repetition.
 */

import { PLANETS, SUN_DATA } from '../data/planets';
import { STAR_SYSTEMS } from '../data/starSystems';
import { computeConstellationCenters } from '../data/constellationNames';
import { getByType } from '../data/dataIndex';
import type { ViewedObjectType } from '../stores/useEngagementStore';

// ─── Types ─────────────────────────────────────────────────────

export interface QuestTarget {
  id: string;
  type: ViewedObjectType;
  nameBg: string;
}

export interface Quest {
  id: string;
  target: QuestTarget;
  title: string;
  description: string;
  templateIndex: number;
}

// ─── Title templates — {name} is replaced with target nameBg ──

const TEMPLATES = [
  { title: 'Открий тайната на {name}', desc: 'Отвори Кодекса и научи за {name}.' },
  { title: 'Какво е особеното на {name}?', desc: 'Разгледай информацията за {name} в Кодекса.' },
  { title: 'Изследвай {name}', desc: 'Потърси {name} и прочети за него в Кодекса.' },
  { title: 'Научи за {name}', desc: 'Открий какво знае науката за {name}.' },
  { title: '{name} — какво крие?', desc: 'Намери {name} в Кодекса и разбери повече.' },
  { title: 'Мисия: {name}', desc: 'Разгледай {name} — знанието е твоята награда.' },
];

// ─── Build the full catalog of questable objects ───────────────

let cachedCatalog: QuestTarget[] | null = null;

function buildCatalog(): QuestTarget[] {
  if (cachedCatalog) return cachedCatalog;

  const catalog: QuestTarget[] = [];

  // Sun — type: star → loadStarContent → edu.solarSystem
  catalog.push({ id: 'Sun', type: 'star', nameBg: SUN_DATA.nameBg });

  // 8 planets — type: planet → loadPlanetContent → edu.solarSystem
  // Moons excluded — not clickable as separate 3D objects
  for (const p of PLANETS) {
    catalog.push({ id: p.name, type: 'planet', nameBg: p.nameBg });
  }

  // All star systems — curated (21) + dataIndex (4,589 from NASA exoplanets)
  // Latin/catalog names OK (e.g. "TOI-178", "HD-110067")
  const addedSystems = new Set<string>();
  for (const sys of Object.values(STAR_SYSTEMS)) {
    catalog.push({ id: sys.id, type: 'system', nameBg: sys.nameBg });
    addedSystems.add(sys.id);
  }
  for (const entry of getByType('system')) {
    if (addedSystems.has(entry.id)) continue;
    catalog.push({ id: entry.id, type: 'system', nameBg: entry.bg });
  }

  // Individual stars excluded — StarInteraction records capitalized names
  // (e.g. "Sirius") but dataIndex uses kebab-case ("sirius"). ID mismatch
  // means quest completion won't trigger. Fix: normalize IDs in engagement.

  // Constellations — type: constellation → loadConstellationContent
  const centers = computeConstellationCenters();
  for (const c of centers) {
    catalog.push({ id: c.abbr, type: 'constellation', nameBg: c.nameBg });
  }

  // Cosmic objects (comets, asteroids, dwarf planets) excluded —
  // they have no 3D visual, so quests can't be completed via click.

  cachedCatalog = catalog;
  return catalog;
}

// ─── Generator state ──────────────────────────────────────────

let lastTemplateIndex = -1;
let questCounter = 0;

/**
 * Generate a quest for an object the user hasn't read about yet.
 *
 * @param readIds — Set of object IDs where readInfo === true
 * @param recentTypes — Types of recent quests (to vary object types)
 * @returns Quest or null if no unread objects remain
 */
export function generateQuest(
  readIds: Set<string>,
  recentTypes: ViewedObjectType[],
): Quest | null {
  const catalog = buildCatalog();

  // Filter: only unread objects
  const pool = catalog.filter(t => !readIds.has(t.id));
  if (pool.length === 0) return null;

  // Weight by type variety — prefer types NOT in recent quests
  const recentTypeSet = new Set(recentTypes);
  const preferred = pool.filter(t => !recentTypeSet.has(t.type));
  const candidates = preferred.length > 0 ? preferred : pool;

  // Random pick
  const target = candidates[Math.floor(Math.random() * candidates.length)];

  // Rotate template — never same as last
  let tIdx = Math.floor(Math.random() * TEMPLATES.length);
  if (tIdx === lastTemplateIndex && TEMPLATES.length > 1) {
    tIdx = (tIdx + 1) % TEMPLATES.length;
  }
  lastTemplateIndex = tIdx;

  const tmpl = TEMPLATES[tIdx];
  questCounter++;

  return {
    id: `quest-${questCounter}-${target.id}`,
    target,
    title: tmpl.title.replace('{name}', target.nameBg),
    description: tmpl.desc.replace(/\{name\}/g, target.nameBg),
    templateIndex: tIdx,
  };
}

/** Get total catalog size (for UI: "X обекта за изследване") */
export function getCatalogSize(): number {
  return buildCatalog().length;
}
