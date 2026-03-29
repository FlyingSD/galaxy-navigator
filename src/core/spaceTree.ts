/**
 * spaceTree.ts — Unified recursive data tree for the holographic minimap.
 *
 * Everything is a SpaceNode with children.
 * Galaxy → Constellation (×88) → Star/System/Nebula (×N) → Planet (×N)
 *
 * Built once from existing data sources, cached.
 */

import {
  computeConstellationCenters,
  CONSTELLATION_NAMES_BG,
} from '../data/constellationNames';
import { STAR_SYSTEMS, HR_TO_SYSTEM } from '../data/starSystems';
import { BRIGHT_STARS, BRIGHT_NAMES_BG } from '../data/brightStars';
import { NEBULAE, nebulaPosition } from '../data/nebulae';
import { PLANETS } from '../data/planets';
import { SPACECRAFT } from '../components/Satellites';
import { COSMIC_KEY_TO_BG, COSMIC_CATEGORIES } from '../data/cosmicNamesBg';
import { stars as HYG_STARS } from './starPositions';

// ── Types ────────────────────────────────────────────────────────────────

export type NodeType = 'galaxy' | 'constellation' | 'star' | 'system' | 'planet' | 'nebula' | 'dso' | 'info';

export interface SpaceNode {
  id: string;
  name: string;
  nameBg: string;
  type: NodeType;
  children: SpaceNode[];
  /** Position on parent's sphere surface (unit sphere, normalized) */
  position: [number, number, number];
  /** Quick stats shown in left panel */
  stats: Record<string, string>;
  /** Description for Codex */
  description: string;
}

// ── Coordinate helpers ───────────────────────────────────────────────────

/** 3D galaxy position → unit sphere direction */
function toUnitSphere(x: number, y: number, z: number): [number, number, number] {
  const len = Math.sqrt(x * x + y * y + z * z);
  if (len < 0.001) return [0, 0, 1];
  return [x / len, y / len, z / len];
}

// ── Star → constellation mapping ─────────────────────────────────────────

/**
 * Build constellation → top bright stars map from the full HYG catalog.
 * Takes the 8 brightest stars per constellation (by magnitude).
 * Augments with Bulgarian names from BRIGHT_NAMES_BG where available.
 */
function buildConstellationStarsMap(): Record<string, { name: string; nameBg: string; hr: number; mag: number; x: number; y: number; z: number }[]> {
  const map: Record<string, typeof result[string]> = {};
  type StarEntry = { name: string; nameBg: string; hr: number; mag: number; x: number; y: number; z: number };
  const result: Record<string, StarEntry[]> = {};

  // Collect all HYG stars with constellation field
  for (const star of HYG_STARS) {
    if (!star.constellation || star.mag > 6) continue; // skip faint + unassigned
    const abbr = star.constellation;
    if (!map[abbr]) map[abbr] = [];
    const bgName = star.hr > 0 ? (BRIGHT_NAMES_BG[star.hr] ?? null) : null;
    map[abbr].push({
      name: star.name ?? (star.hr > 0 ? `HR${star.hr}` : `HD${star.hd}`),
      nameBg: bgName ?? star.name ?? (star.hr > 0 ? `HR${star.hr}` : `HD${star.hd}`),
      hr: star.hr,
      mag: star.mag,
      x: star.x, y: star.y, z: star.z,
    });
  }

  // Sort by brightness (lowest mag = brightest) and take top 8
  for (const [abbr, stars] of Object.entries(map)) {
    stars.sort((a, b) => a.mag - b.mag);
    result[abbr] = stars.slice(0, 8);
  }

  return result;
}

let _constellationStarsMap: ReturnType<typeof buildConstellationStarsMap> | null = null;
function getConstellationStarsMap() {
  _constellationStarsMap ??= buildConstellationStarsMap();
  return _constellationStarsMap;
}

// HR → bright star position lookup
const HR_TO_POS: Record<number, [number, number, number]> = {};
for (const star of BRIGHT_STARS) {
  HR_TO_POS[star.hr] = star.position;
}

// HR → system id reverse map
const SYSTEM_TO_HR: Record<string, number> = {};
for (const [hr, sysId] of Object.entries(HR_TO_SYSTEM)) {
  SYSTEM_TO_HR[sysId] = Number(hr);
}

// ── Tree builder ─────────────────────────────────────────────────────────

let _cachedTree: SpaceNode | null = null;

/** Build the full galaxy tree (cached after first call) */
export function getGalaxyTree(): SpaceNode {
  if (_cachedTree) return _cachedTree;
  _cachedTree = buildGalaxyTree();
  return _cachedTree;
}

function buildGalaxyTree(): SpaceNode {
  const centers = computeConstellationCenters();

  // Build constellation children
  const constellationNodes: SpaceNode[] = centers.map((c) => {
    const pos = toUnitSphere(c.center[0], c.center[1], c.center[2]);
    const children = buildConstellationChildren(c.abbr);
    const childCount = children.length;

    return {
      id: c.abbr,
      name: c.abbr,
      nameBg: c.nameBg,
      type: 'constellation' as NodeType,
      children,
      position: pos,
      stats: { обекти: String(childCount) },
      description: `Съзвездие ${c.nameBg} — ${childCount} обекта`,
    };
  });

  // Add solar system as special child
  const solarNode = buildSolarSystemNode();
  constellationNodes.unshift(solarNode);

  // Build cosmic encyclopedia categories (educational data-only content)
  const cosmosNode = buildCosmosNode();

  return {
    id: 'galaxy',
    name: 'Milky Way',
    nameBg: 'Млечен път',
    type: 'galaxy',
    children: [solarNode, ...constellationNodes.filter((c) => c.id !== 'solar-system'), cosmosNode],
    position: [0, 0, 1],
    stats: { съзвездия: '88' },
    description: 'Млечният път — нашата галактика',
  };
}

/** Build the "Космос" encyclopedia node from cosmic-objects/cosmic-extras categories */
function buildCosmosNode(): SpaceNode {
  const categoryNodes: SpaceNode[] = COSMIC_CATEGORIES.map((cat, ci) => {
    const angle = (ci / COSMIC_CATEGORIES.length) * Math.PI * 2;
    const pos = toUnitSphere(Math.cos(angle), 0.2, Math.sin(angle));

    const children: SpaceNode[] = cat.keys.map((key, ki) => {
      const a = (ki / cat.keys.length) * Math.PI * 2;
      const p = toUnitSphere(Math.cos(a), 0, Math.sin(a));
      return {
        id: `cosmic-${key}`,
        name: key,
        nameBg: COSMIC_KEY_TO_BG[key] ?? key,
        type: 'info' as NodeType,
        children: [],
        position: p,
        stats: {},
        description: COSMIC_KEY_TO_BG[key] ?? key,
      };
    });

    return {
      id: `cosmic-cat-${cat.id}`,
      name: cat.id,
      nameBg: cat.labelBg,
      type: 'info' as NodeType,
      children,
      position: pos,
      stats: { обекти: String(children.length) },
      description: cat.labelBg,
    };
  });

  return {
    id: 'cosmos',
    name: 'Cosmos',
    nameBg: 'Космос',
    type: 'galaxy',
    children: categoryNodes,
    position: [0, -1, 0],
    stats: { категории: String(categoryNodes.length) },
    description: 'Енциклопедия на космоса — обекти, феномени, концепции',
  };
}

/** Build children for a constellation: stars + systems + nebulae */
function buildConstellationChildren(abbr: string): SpaceNode[] {
  const children: SpaceNode[] = [];

  // 1. Bright stars in this constellation (from HYG catalog, top 8 by magnitude)
  const starsMap = getConstellationStarsMap();
  const starList = starsMap[abbr] ?? [];
  for (const star of starList) {
    const pos = toUnitSphere(star.x, star.y, star.z);
    // Check if this star has a linked system
    const systemId = HR_TO_SYSTEM[star.hr];
    const system = systemId ? STAR_SYSTEMS[systemId] : null;

    if (system) {
      // Star system — has children (stars + planets)
      children.push({
        id: systemId,
        name: system.name,
        nameBg: system.nameBg,
        type: 'system',
        children: buildSystemChildren(system),
        position: pos,
        stats: {
          звезди: String(system.stars.length),
          планети: String(system.planets.length),
          разстояние: `${system.distanceLy.toFixed(1)} св.г.`,
        },
        description: system.description,
      });
    } else {
      // Standalone star (no linked system)
      const starId = star.hr > 0 ? `star-${star.hr}` : `star-${star.name}`;
      children.push({
        id: starId,
        name: star.name,
        nameBg: star.nameBg,
        type: 'star',
        children: [],
        position: pos,
        stats: { mag: star.mag.toFixed(1) },
        description: `${star.nameBg} — звезда в ${CONSTELLATION_NAMES_BG[abbr] ?? abbr}`,
      });
    }
  }

  // 2. Star systems not linked to bright stars but whose HR star IS in this constellation
  for (const sys of Object.values(STAR_SYSTEMS)) {
    const hr = SYSTEM_TO_HR[sys.id];
    if (!hr) continue;
    // Already added above via bright star link?
    if (children.some((c) => c.id === sys.id)) continue;
    // Only add if the HR star belongs to THIS constellation
    const hrStar = HYG_STARS.find((s) => s.hr === hr);
    if (!hrStar || hrStar.constellation !== abbr) continue;
    const hrPos = HR_TO_POS[hr];
    if (!hrPos) continue;
    const pos = toUnitSphere(hrPos[0], hrPos[1], hrPos[2]);

    children.push({
      id: sys.id,
      name: sys.name,
      nameBg: sys.nameBg,
      type: 'system',
      children: buildSystemChildren(sys),
      position: pos,
      stats: {
        звезди: String(sys.stars.length),
        планети: String(sys.planets.length),
      },
      description: sys.description,
    });
  }

  // 3. Nebulae near this constellation (simple RA/Dec proximity check)
  // For now, add nebulae that are commonly associated with known constellations
  const NEBULA_CONSTELLATION: Record<string, string[]> = {
    Ori: ['orion-nebula', 'horsehead'],
    Sgr: ['lagoon', 'omega'],
    Ser: ['eagle'],
    Car: ['carina'],
    Mon: ['rosette'],
    Lyr: ['ring'],
    Aqr: ['helix'],
    Dra: ['cats-eye'],
    Tau: ['crab', 'pleiades'],
    Eri: ['witch-head'],
    Cen: ['omega-centauri'],
  };

  const nebulaIds = NEBULA_CONSTELLATION[abbr] ?? [];
  for (const nId of nebulaIds) {
    const neb = NEBULAE.find((n) => n.id === nId);
    if (!neb) continue;
    const nebPos = nebulaPosition(neb);
    const pos = toUnitSphere(nebPos[0], nebPos[1], nebPos[2]);

    children.push({
      id: `neb-${neb.id}`,
      name: neb.name,
      nameBg: neb.nameBg,
      type: 'nebula',
      children: [],
      position: pos,
      stats: {
        тип: neb.type,
        каталог: neb.catalog,
      },
      description: `${neb.nameBg} (${neb.catalog}) — ${neb.type}`,
    });
  }

  return children;
}

/** Build children for a star system: individual stars + exoplanets */
function buildSystemChildren(sys: typeof STAR_SYSTEMS[string]): SpaceNode[] {
  const children: SpaceNode[] = [];

  // Stars
  sys.stars.forEach((star, i) => {
    // Distribute stars evenly on sphere
    const angle = (i / Math.max(sys.stars.length, 1)) * Math.PI * 2;
    const pos: [number, number, number] = [
      Math.cos(angle) * 0.8,
      0.3,
      Math.sin(angle) * 0.8,
    ];
    const len = Math.sqrt(pos[0] ** 2 + pos[1] ** 2 + pos[2] ** 2);
    pos[0] /= len; pos[1] /= len; pos[2] /= len;

    children.push({
      id: `${sys.id}-star-${i}`,
      name: star.name,
      nameBg: star.nameBg,
      type: 'star',
      children: [],
      position: pos,
      stats: {
        тип: star.type,
        маса: `${star.mass}M☉`,
        температура: `${star.temperature}K`,
      },
      description: `${star.nameBg} — ${star.type}, ${star.temperature}K`,
    });
  });

  // Exoplanets
  sys.planets.forEach((planet, i) => {
    const angle = (i / Math.max(sys.planets.length, 1)) * Math.PI * 2;
    const pos: [number, number, number] = [
      Math.cos(angle) * 0.7,
      -0.3,
      Math.sin(angle) * 0.7,
    ];
    const len = Math.sqrt(pos[0] ** 2 + pos[1] ** 2 + pos[2] ** 2);
    pos[0] /= len; pos[1] /= len; pos[2] /= len;

    children.push({
      id: `${sys.id}-planet-${planet.name}`,
      name: planet.name,
      nameBg: planet.nameBg,
      type: 'planet',
      children: [],
      position: pos,
      stats: {
        маса: `${planet.mass}M⊕`,
        орбита: `${planet.orbitRadius} AU`,
        ...(planet.habitable ? { обитаема: '🟢 да' } : {}),
      },
      description: `${planet.nameBg} — ${planet.habitable ? 'в обитаемата зона' : `${planet.orbitRadius} AU от звездата`}`,
    });
  });

  return children;
}

/** Build children for a planet: moons + spacecraft orbiting it */
function buildPlanetChildren(planetName: string, moons: typeof PLANETS[number]['moons']): SpaceNode[] {
  const children: SpaceNode[] = [];

  // Moons from planets.ts
  for (let i = 0; i < moons.length; i++) {
    const moon = moons[i];
    const angle = (i / Math.max(moons.length, 1)) * Math.PI * 2;
    const pos = toUnitSphere(Math.cos(angle), 0.3, Math.sin(angle));
    children.push({
      id: `moon-${moon.name}`,
      name: moon.name,
      nameBg: moon.nameBg ?? moon.name,
      type: 'planet', // moons display as planet type (celestial body)
      children: [],
      position: pos,
      stats: { радиус: `${moon.radiusKm} km`, орбита: `${moon.orbitRadiusKm} km` },
      description: `${moon.nameBg ?? moon.name} — спътник на ${planetName}`,
    });
  }

  // Spacecraft orbiting this planet
  const craft = SPACECRAFT.filter((s) => s.parentBody === planetName);
  for (let i = 0; i < craft.length; i++) {
    const sc = craft[i];
    const angle = ((moons.length + i) / Math.max(moons.length + craft.length, 1)) * Math.PI * 2;
    const pos = toUnitSphere(Math.cos(angle), -0.3, Math.sin(angle));
    // Extract model filename as cosmic-objects key (e.g., '/models/soho.glb' → 'soho')
    const modelKey = sc.model.split('/').pop()?.replace('.glb', '') ?? sc.nameBg;
    children.push({
      id: `spacecraft-${modelKey}`,
      name: sc.nameBg,
      nameBg: COSMIC_KEY_TO_BG[modelKey] ?? sc.nameBg,
      type: 'info',
      children: [],
      position: pos,
      stats: {},
      description: sc.info,
    });
  }

  return children;
}

/** Solar system as a special node at the galaxy level */
function buildSolarSystemNode(): SpaceNode {
  // Sun node with spacecraft orbiting it
  const sunCraft = SPACECRAFT.filter((s) => s.parentBody === 'Sun');
  const sunChildren: SpaceNode[] = sunCraft.map((sc, i) => {
    const angle = (i / Math.max(sunCraft.length, 1)) * Math.PI * 2;
    const pos = toUnitSphere(Math.cos(angle), 0, Math.sin(angle));
    const modelKey = sc.model.split('/').pop()?.replace('.glb', '') ?? sc.nameBg;
    return {
      id: `spacecraft-${modelKey}`,
      name: sc.nameBg,
      nameBg: COSMIC_KEY_TO_BG[modelKey] ?? sc.nameBg,
      type: 'info' as NodeType,
      children: [],
      position: pos,
      stats: {},
      description: sc.info,
    };
  });

  const sunNode: SpaceNode = {
    id: 'sun',
    name: 'Sun',
    nameBg: 'Слънце',
    type: 'star',
    children: sunChildren,
    position: [0, 1, 0],
    stats: { тип: 'G2V', температура: '5778 K' },
    description: 'Слънцето — нашата звезда',
  };

  // Planet nodes with moons + spacecraft as children
  const planetNodes: SpaceNode[] = PLANETS.map((p, i) => {
    const angle = (i / PLANETS.length) * Math.PI * 2;
    const pos: [number, number, number] = [Math.cos(angle), 0, Math.sin(angle)];
    const len = Math.sqrt(pos[0] ** 2 + pos[1] ** 2 + pos[2] ** 2);
    pos[0] /= len; pos[1] /= len; pos[2] /= len;

    const children = buildPlanetChildren(p.name, p.moons);

    return {
      id: `planet-${p.name}`,
      name: p.name,
      nameBg: p.nameBg ?? p.name,
      type: 'planet' as NodeType,
      children,
      position: pos,
      stats: {
        диаметър: p.info.diameter,
        спътници: String(p.info.moons),
      },
      description: p.info.facts?.[0] ?? `${p.nameBg ?? p.name} — планета в Слънчевата система`,
    };
  });

  return {
    id: 'solar-system',
    name: 'Solar System',
    nameBg: 'Слънчева система',
    type: 'system',
    children: [sunNode, ...planetNodes],
    position: [0, 0, 1],
    stats: { планети: '8', спътници: '200+' },
    description: 'Слънчевата система — нашият дом в Млечния път',
  };
}

/** Find which child of `parent` contains a descendant with `targetId` (BFS). */
export function findChildContaining(parent: SpaceNode, targetId: string): SpaceNode | null {
  for (const child of parent.children) {
    if (child.id === targetId) return child;
    // BFS into child's subtree
    const queue: SpaceNode[] = [...child.children];
    while (queue.length > 0) {
      const node = queue.shift()!;
      if (node.id === targetId) return child; // return the top-level child, not the match
      for (const c of node.children) queue.push(c);
    }
  }
  return null;
}

/** Resolve a node from the tree by drill path */
export function resolveNode(root: SpaceNode, path: string[]): SpaceNode {
  let node = root;
  for (let i = 1; i < path.length; i++) {
    const child = node.children.find((c) => c.id === path[i]);
    if (!child) break;
    node = child;
  }
  return node;
}

// ── Async injection for dynamically loaded data (exoplanets) ─────────────

let _treeVersion = 0;

/** Current tree version — incremented on injection. */
export function getTreeVersion(): number {
  return _treeVersion;
}

/** Inject a top-level child into the cached galaxy tree (idempotent). */
export function injectTopLevelChild(child: SpaceNode): void {
  const tree = getGalaxyTree();
  if (tree.children.some((c) => c.id === child.id)) return;
  tree.children.push(child);
  _treeVersion++;
}

