/**
 * Flyability checks — determines which objects can be flown to in 3D.
 * Extracted from DetailPanel for testability and reuse.
 */
import { PLANETS } from '../data/planets';
import { BRIGHT_STARS } from '../data/brightStars';
import { STAR_SYSTEMS } from '../data/starSystems';
import { CONSTELLATION_NAMES_BG } from '../data/constellationNames';
import { SPACECRAFT } from '../components/Satellites';
import { getAllSystemsCached } from '../data/exoplanetLoader';
import { stars as HYG_STARS } from './starPositions';
import { getGalaxyTree, type SpaceNode } from './spaceTree';

/** Find a SpaceNode by nameBg anywhere in the tree (BFS) */
export function findNodeByLabel(label: string): SpaceNode | null {
  const tree = getGalaxyTree();
  const queue: SpaceNode[] = [tree];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node.nameBg === label || node.name === label) return node;
    for (const child of node.children) queue.push(child);
  }
  return null;
}

/** Find the parent of a node in SpaceTree (DFS) */
export function findParentByLabel(label: string): SpaceNode | null {
  const tree = getGalaxyTree();
  const stack: [SpaceNode, SpaceNode | null][] = [[tree, null]];
  while (stack.length > 0) {
    const [node, parent] = stack.pop()!;
    if (node.nameBg === label || node.name === label) return parent;
    for (const child of node.children) stack.push([child, node]);
  }
  return null;
}

/** Check if an object can be flown to in 3D */
export function isFlyable(type: string, label: string): boolean {
  if (type === 'sun' || label === 'Слънце') return true;
  if (label === 'Слънчева система') return true;
  if (type === 'planet') {
    if (PLANETS.some((p) => p.nameBg === label || p.name === label)) return true;
    // Moons — flyable (navigates to parent planet)
    if (PLANETS.some((p) => p.moons.some((m) => (m.nameBg ?? m.name) === label || m.name === label))) return true;
    // Exoplanets within star systems
    const parent = findParentByLabel(label);
    if (parent && (parent.type === 'system' || parent.type === 'planet')) return true;
    return false;
  }
  // Stars: bright stars are always flyable, and any star with a system link
  if (type === 'star') {
    if (BRIGHT_STARS.some((s) => s.nameBg === label || s.name === label)) return true;
    for (const sys of Object.values(STAR_SYSTEMS)) {
      if (sys.nameBg === label || sys.name === label) return true;
    }
    const node = findNodeByLabel(label);
    if (node && (node.type === 'star' || node.type === 'system')) return true;
    const cached = getAllSystemsCached();
    if (cached?.some((s) => s.nameBg === label || s.name === label)) return true;
    if (HYG_STARS.some((s) => s.name === label)) return true;
    // HR/HD designation match (e.g. "HR3347", "HR 5404", "HD12345")
    const hrMatch = label.match(/^HR\s?(\d+)$/i);
    if (hrMatch && HYG_STARS.some((s) => s.hr === Number(hrMatch[1]))) return true;
    const hdMatch = label.match(/^HD\s?(\d+)$/i);
    if (hdMatch && HYG_STARS.some((s) => s.hd === Number(hdMatch[1]))) return true;
    const parent = findParentByLabel(label);
    if (parent?.type === 'system') return true;
    return false;
  }
  if (type === 'constellation') {
    return Object.values(CONSTELLATION_NAMES_BG).includes(label) || Object.keys(CONSTELLATION_NAMES_BG).includes(label);
  }
  // Missions with 3D spacecraft model
  if (type === 'mission' && SPACECRAFT.some((s) => s.nameBg === label)) return true;
  return false;
}
