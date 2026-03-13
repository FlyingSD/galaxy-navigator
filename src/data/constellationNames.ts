import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';

/**
 * Important constellations only — zodiac + most recognizable.
 * Bulgarian names verified for quality.
 */
const CONSTELLATION_NAMES_BG: Record<string, string> = {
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

// Sphere radius for label centers (matches ConstellationLines)
const LINE_RADIUS = 4500;

// Build HR → position projected onto sphere (labels sit on the constellation sphere)
const hrToPos = new Map<number, { x: number; y: number; z: number }>();
for (const star of stars) {
  if (star.hr > 0) {
    const len = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
    if (len > 0.01) {
      const scale = LINE_RADIUS / len;
      hrToPos.set(star.hr, { x: star.x * scale, y: star.y * scale, z: star.z * scale });
    }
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
      results.push({
        abbr,
        nameBg,
        center: [sx / count, sy / count, sz / count],
      });
    }
  }

  return results;
}
