import { stars } from '../core/starPositions';

/** Brightest stars visible from Earth (magnitude < 1.5) with Bulgarian names */
export interface BrightStar {
  name: string;
  nameBg: string;
  position: [number, number, number];
  magnitude: number;
  hr: number;
}

const BRIGHT_NAMES_BG: Record<number, string> = {
  2491: 'Сириус',
  2326: 'Канопус',
  5340: 'Арктур',
  5459: 'Ригил Кентавър',
  7001: 'Вега',
  1708: 'Капела',
  1713: 'Ригел',
  2943: 'Процион',
  472: 'Ахернар',
  2061: 'Бетелгейз',
  5267: 'Хадар',
  7557: 'Алтаир',
  4730: 'Акрукс',
  1457: 'Алдебаран',
  5056: 'Спика',
  6134: 'Антарес',
  2990: 'Полукс',
  8728: 'Фомалхаут',
  4853: 'Мимоза',
  7924: 'Денеб',
  3982: 'Регул',
};

// Skybox radius — matches Starfield and ConstellationLines
const SKY_RADIUS = 4500;

// Build from real HYG data — projected onto celestial sphere
export const BRIGHT_STARS: BrightStar[] = stars
  .filter((s) => s.hr > 0 && BRIGHT_NAMES_BG[s.hr])
  .map((s) => {
    const dist = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z);
    const scale = dist > 0.001 ? SKY_RADIUS / dist : 0;
    return {
      name: s.name ?? `HR${s.hr}`,
      nameBg: BRIGHT_NAMES_BG[s.hr],
      position: [s.x * scale, s.y * scale, s.z * scale] as [number, number, number],
      magnitude: s.mag,
      hr: s.hr,
    };
  })
  .sort((a, b) => a.magnitude - b.magnitude);
