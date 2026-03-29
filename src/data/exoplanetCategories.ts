/**
 * Exoplanet browsing categories for Axis navigation.
 *
 * Pure data module — defines narrative categories with filter functions,
 * builds a SpaceNode subtree from UnifiedSystem[].
 */
import type { UnifiedSystem } from './exoplanetLoader';
import type { SpaceNode, NodeType } from '../core/spaceTree';
import { systemGalaxyPosition } from '../core/navigationHandlers';

// ── Category definitions ─────────────────────────────────────────────────

interface ExoCategory {
  id: string;
  labelBg: string;
  icon: string;
  descBg: string;
  filter: (sys: UnifiedSystem) => boolean;
  /** Sort comparator — first items are "most interesting" */
  sort: (a: UnifiedSystem, b: UnifiedSystem) => number;
  maxItems: number;
}

// Sort helpers
const byDistance = (a: UnifiedSystem, b: UnifiedSystem) =>
  (a.distanceLy ?? 1e9) - (b.distanceLy ?? 1e9);
const byPlanetCount = (a: UnifiedSystem, b: UnifiedSystem) =>
  b.planetCount - a.planetCount;
const byMass = (a: UnifiedSystem, b: UnifiedSystem) => {
  const am = Math.max(...a.planets.map((p) => p.mass ?? 0));
  const bm = Math.max(...b.planets.map((p) => p.mass ?? 0));
  return bm - am;
};

const CATEGORIES: ExoCategory[] = [
  {
    id: 'habitable',
    labelBg: 'Светове като Земята',
    icon: '🌍',
    descBg: 'Къде може да има живот?',
    filter: (sys) => sys.hasHabitable,
    sort: byDistance,
    maxItems: 50,
  },
  {
    id: 'nearby',
    labelBg: 'Нашите съседи',
    icon: '📍',
    descBg: 'Кои са най-близо до нас?',
    filter: (sys) => sys.distanceLy != null && sys.distanceLy < 50,
    sort: byDistance,
    maxItems: 50,
  },
  {
    id: 'giants',
    labelBg: 'Гигантски светове',
    icon: '⬤',
    descBg: 'Колко голяма може да е една планета?',
    filter: (sys) => sys.planets.some((p) => (p.mass ?? 0) > 50),
    sort: byMass,
    maxItems: 50,
  },
  {
    id: 'families',
    labelBg: 'Семейства',
    icon: '☉',
    descBg: 'Кои системи приличат на нашата?',
    filter: (sys) => sys.planetCount >= 3,
    sort: byPlanetCount,
    maxItems: 50,
  },
  {
    id: 'records',
    labelBg: 'Рекордьори',
    icon: '🏆',
    descBg: 'Най-горещата? Най-бързата орбита?',
    filter: () => true, // special — built from top-N per metric
    sort: byDistance,
    maxItems: 50,
  },
  {
    id: 'extreme-temp',
    labelBg: 'Екстремни температури',
    icon: '🌡',
    descBg: 'Най-горещите и най-студените светове',
    filter: (sys) => sys.planets.some((p) => p.eqTemp != null && (p.eqTemp > 1500 || p.eqTemp < 200)),
    sort: (a, b) => {
      const at = Math.max(...a.planets.map((p) => p.eqTemp ?? 0));
      const bt = Math.max(...b.planets.map((p) => p.eqTemp ?? 0));
      return bt - at;
    },
    maxItems: 50,
  },
];

// ── Records category (special — top-N per metric) ────────────────────────

function buildRecords(systems: UnifiedSystem[]): UnifiedSystem[] {
  const all = systems.filter((s) => s.planets.length > 0);
  const seen = new Set<string>();
  const result: UnifiedSystem[] = [];

  const addTop = (
    sorted: UnifiedSystem[],
    count: number,
  ) => {
    for (const sys of sorted) {
      if (seen.has(sys.id)) continue;
      seen.add(sys.id);
      result.push(sys);
      if (result.length >= count) break;
    }
  };

  // Hottest planet
  addTop(
    [...all].sort((a, b) => {
      const at = Math.max(...a.planets.map((p) => p.eqTemp ?? 0));
      const bt = Math.max(...b.planets.map((p) => p.eqTemp ?? 0));
      return bt - at;
    }),
    10,
  );

  // Most massive planet
  addTop([...all].sort(byMass), 10);

  // Shortest orbital period
  addTop(
    [...all].sort((a, b) => {
      const ap = Math.min(...a.planets.map((p) => p.orbitPeriod ?? 1e9));
      const bp = Math.min(...b.planets.map((p) => p.orbitPeriod ?? 1e9));
      return ap - bp;
    }),
    10,
  );

  // Closest to Earth
  addTop([...all].sort(byDistance), 10);

  // Most planets
  addTop([...all].sort(byPlanetCount), 10);

  return result;
}

// ── Unit sphere helper ───────────────────────────────────────────────────

function toUnitSphere(x: number, y: number, z: number): [number, number, number] {
  const len = Math.sqrt(x * x + y * y + z * z);
  if (len < 0.001) return [0, 0, 1];
  return [x / len, y / len, z / len];
}

// ── Build SpaceNode subtree ──────────────────────────────────────────────

function systemToNode(sys: UnifiedSystem, index: number, total: number): SpaceNode {
  const angle = (index / total) * Math.PI * 2;
  const gp = systemGalaxyPosition(sys);
  const pos: [number, number, number] = gp
    ? toUnitSphere(gp[0], gp[1], gp[2])
    : [Math.cos(angle), 0, Math.sin(angle)];

  const distStr = sys.distanceLy != null ? `${sys.distanceLy.toFixed(1)} св.г.` : '?';

  return {
    id: `exo-${sys.id}`,
    name: sys.name,
    nameBg: sys.nameBg ?? sys.name,
    type: 'system' as NodeType,
    children: [],
    position: pos,
    stats: { 'Планети': String(sys.planetCount), 'Разстояние': distStr },
    description: sys.description ?? `Система с ${sys.planetCount} екзопланети`,
  };
}

/** Build the ЕКЗОПЛАНЕТИ SpaceNode subtree from loaded systems */
export function buildExoplanetNode(systems: UnifiedSystem[]): SpaceNode {
  const categoryNodes: SpaceNode[] = CATEGORIES.map((cat, ci) => {
    const angle = (ci / CATEGORIES.length) * Math.PI * 2;

    let filtered: UnifiedSystem[];
    if (cat.id === 'records') {
      filtered = buildRecords(systems);
    } else {
      filtered = systems
        .filter(cat.filter)
        .sort(cat.sort)
        .slice(0, cat.maxItems);
    }

    const children = filtered.map((sys, i) => systemToNode(sys, i, filtered.length));

    return {
      id: `exo-cat-${cat.id}`,
      name: cat.id,
      nameBg: cat.labelBg,
      type: 'info' as NodeType,
      children,
      position: toUnitSphere(Math.cos(angle), 0.2, Math.sin(angle)),
      stats: { 'системи': String(children.length) },
      description: cat.descBg,
    };
  });

  return {
    id: 'exoplanets',
    name: 'Exoplanets',
    nameBg: 'Екзопланети',
    type: 'galaxy' as NodeType,
    children: categoryNodes,
    position: [0, 1, 0],
    stats: { 'категории': String(categoryNodes.length) },
    description: 'Открити планетни системи отвъд Слънчевата система',
  };
}
