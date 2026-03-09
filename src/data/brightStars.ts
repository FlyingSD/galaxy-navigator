/** Brightest stars visible from Earth (magnitude < 1.5) with Bulgarian names */
interface BrightStar {
  name: string;
  nameBg: string;
  position: [number, number, number];
  magnitude: number;
}

// Positions from HYG catalog (three-starmap), sorted by magnitude
export const BRIGHT_STARS: BrightStar[] = [
  { name: 'Sirius', nameBg: 'Сириус', position: [37.5, -57.5, 187.8], magnitude: -1.44 },
  { name: 'Canopus', nameBg: 'Канопус', position: [12.6, -159.1, 120.5], magnitude: -0.62 },
  { name: 'Arcturus', nameBg: 'Арктур', position: [156.8, 65.7, -105.4], magnitude: -0.05 },
  { name: 'Vega', nameBg: 'Вега', position: [-25.0, 125.3, -153.9], magnitude: 0.03 },
  { name: 'Capella', nameBg: 'Капела', position: [-26.1, 143.9, 136.5], magnitude: 0.08 },
  { name: 'Rigel', nameBg: 'Ригел', position: [-39.0, -28.5, 194.1], magnitude: 0.18 },
  { name: 'Procyon', nameBg: 'Процион', position: [83.6, 18.2, 180.8], magnitude: 0.4 },
  { name: 'Betelgeuse', nameBg: 'Бетелгейз', position: [-4.2, 25.8, 198.3], magnitude: 0.45 },
  { name: 'Altair', nameBg: 'Алтаир', position: [-91.8, 30.8, -175.0], magnitude: 0.76 },
  { name: 'Aldebaran', nameBg: 'Алдебаран', position: [-68.8, 56.8, 179.0], magnitude: 0.87 },
  { name: 'Spica', nameBg: 'Спика', position: [182.8, -38.7, -71.3], magnitude: 0.98 },
  { name: 'Antares', nameBg: 'Антарес', position: [69.0, -89.0, -165.3], magnitude: 1.06 },
  { name: 'Pollux', nameBg: 'Полукс', position: [78.3, 94.0, 158.2], magnitude: 1.16 },
  { name: 'Fomalhaut', nameBg: 'Фомалхаут', position: [-167.5, -98.9, -46.7], magnitude: 1.17 },
  { name: 'Deneb', nameBg: 'Денеб', position: [-91.1, 142.1, -107.2], magnitude: 1.25 },
  { name: 'Regulus', nameBg: 'Регул', position: [172.9, 41.5, 91.6], magnitude: 1.36 },
];
