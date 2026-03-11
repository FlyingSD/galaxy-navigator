import { visibleStars } from 'three-starmap/src/data/visibleStarsFormatted.js';

import type { POI } from './types';
import { computeConstellationCenters } from '../data/constellationNames';
import { PLANETS } from '../data/planets';

/**
 * Build POIs for the galaxy grid level (stars, constellations, sun).
 * Stars use pre-computed x/y/z from the HYG catalog (three-starmap).
 */
export function buildGalaxyPOIs(): POI[] {
  const pois: POI[] = [];

  // Named stars from HYG catalog
  for (const star of visibleStars) {
    if (star.proper) {
      pois.push({
        id: `star-${String(star.hr)}`,
        position: [star.x, star.y, star.z],
        type: 'star',
        label: star.proper,
        labelBg: star.proper,
        magnitude: star.mag,
        gridLevel: 0,
      });
    }
  }

  // Constellation centers
  const centers = computeConstellationCenters();
  for (const c of centers) {
    pois.push({
      id: `constellation-${c.abbr}`,
      position: c.center,
      type: 'constellation',
      label: c.abbr,
      labelBg: c.nameBg,
      gridLevel: 0,
    });
  }

  // Sun as origin point
  pois.push({
    id: 'sun',
    position: [0, 0, 0],
    type: 'sun',
    label: 'Слънце',
    labelBg: 'Слънчева система',
    gridLevel: 0,
  });

  return pois;
}

/**
 * Build POIs for the stellar (solar system) grid level — one per planet.
 * Position uses the planet's orbital distance along +X as initial placement.
 */
export function buildStellarPOIs(): POI[] {
  return PLANETS.map((planet) => ({
    id: `planet-${planet.name.toLowerCase()}`,
    position: [planet.distance, 0, 0] as [number, number, number],
    type: 'planet' as const,
    label: planet.name,
    labelBg: planet.nameBg,
    gridLevel: 1 as const,
  }));
}
