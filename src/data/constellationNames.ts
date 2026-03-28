import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';

/** Radius of the constellation sky sphere (must be > HARD_LIMIT 400,000) */
export const CONSTELLATION_SKY_RADIUS = 450_000;

/**
 * All 88 IAU constellations with verified Bulgarian names.
 * Sources: БАН Астрономически институт, bg.wikipedia.org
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

  // --- Известни (15) ---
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

  // --- Останалите 61 (IAU 88 пълен списък) ---
  Ant: 'Помпа',
  Aps: 'Райска птица',
  Ara: 'Жертвеник',
  Aur: 'Колар',
  Boo: 'Воловар',
  Cae: 'Длето',
  Cam: 'Жираф',
  Car: 'Кил',
  Cep: 'Цефей',
  Cet: 'Кит',
  Cha: 'Хамелеон',
  Cir: 'Пергел',
  CMi: 'Малко куче',
  Col: 'Гълъб',
  Com: 'Косите на Вероника',
  CrA: 'Южна корона',
  CrB: 'Северна корона',
  Crt: 'Чаша',
  Crv: 'Гарван',
  CVn: 'Ловджийски кучета',
  Del: 'Делфин',
  Dor: 'Златна рибка',
  Equ: 'Жребче',
  Eri: 'Еридан',
  For: 'Пещ',
  Gru: 'Жерав',
  Hor: 'Часовник',
  Hya: 'Хидра',
  Hyi: 'Малка хидра',
  Ind: 'Индианец',
  Lac: 'Гущер',
  Lep: 'Заек',
  LMi: 'Малък лъв',
  Lup: 'Вълк',
  Lyn: 'Рис',
  Men: 'Маса',
  Mic: 'Микроскоп',
  Mon: 'Еднорог',
  Mus: 'Муха',
  Nor: 'Ъгломер',
  Oct: 'Октант',
  Oph: 'Змиеносец',
  Pav: 'Паун',
  Phe: 'Феникс',
  Pic: 'Живописец',
  PsA: 'Южна риба',
  Pup: 'Кърма',
  Pyx: 'Компас',
  Ret: 'Мрежичка',
  Scl: 'Скулптор',
  Sct: 'Щит',
  Ser: 'Змия',
  Sex: 'Секстант',
  Sge: 'Стрела',
  Tel: 'Телескоп',
  Tri: 'Триъгълник',
  TrA: 'Южен триъгълник',
  Tuc: 'Тукан',
  Vel: 'Корабни платна',
  Vol: 'Летяща риба',
  Vul: 'Малка лисица',
};

/** Prominent constellations — zodiac + most recognizable (used for rendering priority) */
export const PROMINENT_CONSTELLATIONS = new Set([
  'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc',
  'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Aql', 'Lyr', 'And', 'Per', 'Peg', 'Dra', 'Her',
  'CMa', 'Cru', 'Cen',
]);

/** Set of constellation abbreviations we render (for filtering lines) — all 88 IAU */
export const VISIBLE_CONSTELLATIONS = new Set(
  Object.keys(CONSTELLATION_NAMES_BG).filter(k => !k.match(/\d$/)) // exclude Cru1, Cru2
);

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
  /** Projected to sky sphere (for lines alignment) */
  center: [number, number, number];
  /** Average of real 3D star positions (for labels among stars) */
  realCenter: [number, number, number];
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
        realCenter: [ax, ay, az],
      });
    }
  }

  return results;
}
