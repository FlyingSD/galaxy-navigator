/**
 * Creates a minimal UnifiedSystem from any HYG star record.
 * Used by StarInteraction (3D click) and DetailPanel (Codex navigation)
 * so that StarDetail can render a procedural star for ANY of the 80K+ HYG stars.
 */
import { starDistanceLy, type StarPosition } from './starPositions';
import { registerDynamicSystem } from '../data/exoplanetLoader';
import {
  bvToTemperature,
  temperatureToSpectralFull,
  estimateRadius,
  estimateMass,
} from '../lib/stellarPhysics';

export function getOrCreateSoloSystem(star: StarPosition): string {
  const id = star.hr
    ? `star-hr-${star.hr}`
    : star.hd
      ? `star-hd-${star.hd}`
      : `star-${Math.round(star.x * 10)}-${Math.round(star.y * 10)}-${Math.round(star.z * 10)}`;

  const temp = bvToTemperature(star.bv);
  const spectral = temperatureToSpectralFull(temp);
  const distLy = starDistanceLy(star);
  const distPc = distLy / 3.26156;
  const radius = estimateRadius(star.mag, distPc, temp);
  const mass = estimateMass(temp);
  const name = star.name ?? (star.hr ? `HR ${star.hr}` : star.hd ? `HD ${star.hd}` : 'Звезда');

  registerDynamicSystem({
    id,
    name,
    nameBg: null,
    ra: null,
    dec: null,
    distance: distPc,
    distanceLy: Math.round(distLy * 100) / 100,
    hd: star.hd || null,
    hip: null,
    tic: null,
    gaia: null,
    starCount: 1,
    moonCount: null,
    nasaStar: null,
    stars: [
      {
        name,
        nameBg: name,
        type: spectral,
        temperature: temp,
        mass: Math.round(mass * 1000) / 1000,
        radius: Math.round(radius * 1000) / 1000,
        bv: star.bv,
      },
    ],
    planets: [],
    description: null,
    planetCount: 0,
    hasHabitable: false,
    source: 'nasa',
  });

  return id;
}
