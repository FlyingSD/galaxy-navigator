import { BRIGHT_NAMES_BG } from '../data/brightStars';
import { STAR_SYSTEMS } from '../data/starSystems';

/** Convert systemId like "star-hr-4825" or "alpha-centauri" to a Bulgarian display name */
export function resolveStarName(systemId: string): string {
  const system = STAR_SYSTEMS[systemId];
  if (system) return system.nameBg;

  const hrMatch = systemId.match(/^star-hr-(\d+)$/);
  if (hrMatch) {
    const hr = parseInt(hrMatch[1], 10);
    return BRIGHT_NAMES_BG[hr] ?? `HR ${hr}`;
  }

  const hdMatch = systemId.match(/^star-hd-(\d+)$/);
  if (hdMatch) return `HD ${hdMatch[1]}`;

  return systemId;
}
