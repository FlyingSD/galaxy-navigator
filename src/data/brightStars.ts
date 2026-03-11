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

// Build from real HYG data — positions match exactly what's rendered in Starfield
export const BRIGHT_STARS: BrightStar[] = stars
  .filter((s) => s.hr > 0 && BRIGHT_NAMES_BG[s.hr])
  .map((s) => ({
    name: s.name ?? `HR${s.hr}`,
    nameBg: BRIGHT_NAMES_BG[s.hr],
    position: [s.x, s.y, s.z] as [number, number, number],
    magnitude: s.mag,
    hr: s.hr,
  }))
  .sort((a, b) => a.magnitude - b.magnitude);
