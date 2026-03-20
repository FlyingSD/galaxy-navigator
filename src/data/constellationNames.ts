import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';

/** Radius of the constellation sky sphere (must be > HARD_LIMIT 400,000) */
export const CONSTELLATION_SKY_RADIUS = 450_000;

/**
 * Important constellations only — zodiac + most recognizable.
 * Bulgarian names verified for quality.
 */
export const CONSTELLATION_NAMES_BG: Record<string, string> = {
  // --- Зодиакални (12) ---
  Ari: 'Овен',
  Tau: 'Телец',
  Gem: 'Близнаци',
  Cnc: 'Рак',
  Leo: 'Лъв',
  Vir: 'Дева',
  Lib: 'Везни',
  Sco: 'Скорпион',
  Sgr: 'Стрелец',
  Cap: 'Козирог',
  Aqr: 'Водолей',
  Psc: 'Риби',

  // --- Известни (13) ---
  Ori: 'Орион',
  UMa: 'Голяма мечка',
  UMi: 'Малка мечка',
  Cas: 'Касиопея',
  Cyg: 'Лебед',
  Aql: 'Орел',
  Lyr: 'Лира',
  And: 'Андромеда',
  Per: 'Персей',
  Peg: 'Пегас',
  Dra: 'Дракон',
  Her: 'Херкулес',
  CMa: 'Голямо куче',
  Cru: 'Южен кръст',
  Cru1: 'Южен кръст',
  Cru2: 'Южен кръст',
  Cen: 'Кентавър',
};

/** Set of constellation abbreviations we render (for filtering lines) */
export const VISIBLE_CONSTELLATIONS = new Set(Object.keys(CONSTELLATION_NAMES_BG));

// Real 3D star positions — no sphere projection
const hrToPos = new Map<number, { x: number; y: number; z: number }>();
for (const star of stars) {
  if (star.hr > 0) {
    hrToPos.set(star.hr, { x: star.x, y: star.y, z: star.z });
  }
}

/** Constellation center position */
export interface ConstellationCenter {
  abbr: string;
  nameBg: string;
  center: [number, number, number];
}

/** Compute constellation centers — only important ones */
export function computeConstellationCenters(): ConstellationCenter[] {
  // Merge split constellations (Cru1+Cru2)
  const merged = new Map<string, number[]>();
  for (const [abbr, data] of Object.entries(constelations)) {
    const base = abbr.replace(/[12]$/, '');
    if (!CONSTELLATION_NAMES_BG[base] && !CONSTELLATION_NAMES_BG[abbr]) continue;
    const existing = merged.get(base) ?? [];
    existing.push(...data.stars);
    merged.set(base, existing);
  }

  const results: ConstellationCenter[] = [];

  for (const [abbr, starHrs] of merged) {
    const nameBg = CONSTELLATION_NAMES_BG[abbr];
    if (!nameBg) continue;

    const unique = [...new Set(starHrs)];
    let sx = 0,
      sy = 0,
      sz = 0,
      count = 0;

    for (const hr of unique) {
      const s = hrToPos.get(hr);
      if (s) {
        sx += s.x;
        sy += s.y;
        sz += s.z;
        count++;
      }
    }

    if (count > 0) {
      // Project center onto sky sphere (same radius as constellation lines)
      const ax = sx / count,
        ay = sy / count,
        az = sz / count;
      const len = Math.sqrt(ax * ax + ay * ay + az * az);
      const s = len > 0.001 ? CONSTELLATION_SKY_RADIUS / len : 0;
      results.push({
        abbr,
        nameBg,
        center: [ax * s, ay * s, az * s],
      });
    }
  }

  return results;
}
