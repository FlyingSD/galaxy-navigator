/** Moon / natural satellite data */
export interface MoonData {
  name: string;
  nameBg: string;
  radiusKm: number;
  orbitRadiusKm: number;
  orbitalPeriodDays: number;
  eccentricity: number;
  /** Visual radius in scene units (exaggerated for visibility) */
  visualRadius: number;
  /** Visual orbit distance from parent planet in scene units */
  visualOrbitRadius: number;
  /** Mean anomaly at epoch (JPL Horizons 2025-01-01) — initial orbital position */
  meanAnomalyDeg: number;
  texture?: string;
  textures?: { low: string; high: string };
}

export interface PlanetData {
  name: string;
  nameBg: string;
  texture: string;
  textures: { low: string; high: string };
  radius: number; // visual radius in scene units (exaggerated)
  distance: number; // visual distance from sun in scene units

  // --- Real orbital elements (JPL Horizons, epoch 2025-01-01) ---
  semiMajorAxisAU: number;
  eccentricity: number;
  inclinationDeg: number;
  longitudeAscNodeDeg: number;
  argPerihelionDeg: number;
  meanAnomalyDeg: number;
  orbitalPeriodDays: number;
  rotationPeriodHours: number;
  radiusKm: number;
  tilt: number; // axial tilt in radians

  ring?: {
    texture: string;
    textures: { low: string; high: string };
    innerRadius: number;
    outerRadius: number;
  };

  moons: MoonData[];

  info: {
    type: string;
    diameter: string;
    distanceFromSun: string;
    dayLength: string;
    yearLength: string;
    moons: number;
    temperature: string;
    facts: string[];
  };
}

export const SUN_DATA = {
  name: 'Sun',
  nameBg: 'Слънце',
  texture: '/textures/sun.jpg',
  textures: { low: '/textures/sun_256.ktx2', high: '/textures/sun_1k.ktx2' },
  radius: 4,
  radiusKm: 695700,
  info: {
    type: 'Звезда (жълто джудже, G2V)',
    diameter: '1,392,700 км',
    temperature: '5,500°C (повърхност) / 15,000,000°C (ядро)',
    mass: '99.86% от масата на Слънчевата система',
    age: '4.6 милиарда години',
    facts: [
      'Светлината от Слънцето пътува 8 минути до Земята',
      'Състои се предимно от водород (73%) и хелий (25%)',
      'В ядрото му се сливат 600 милиона тона водород в хелий всяка секунда',
    ],
  },
};

/** Convert real AU to visual scene distance.
 *  Power-law compression (exponent 0.55): inner planets spread out, outer compressed.
 *  24 * AU^0.55 → Mercury=14, Earth=24, Neptune=156 */
export function auToVisual(au: number): number {
  return 24 * Math.pow(au, 0.55);
}

// Time acceleration: 1 real second = TIME_SCALE simulated days
// At 8: Earth orbits in ~46 sec — slow enough to watch and appreciate
export const TIME_SCALE = 8;

/** Compute orbit speed (radians per second) from orbital period */
export function orbitSpeedFromPeriod(periodDays: number): number {
  return ((2 * Math.PI) / periodDays) * TIME_SCALE;
}

/** Compute rotation speed (radians per second) from rotation period */
export function rotationSpeedFromPeriod(periodHours: number): number {
  // Rotation relative to orbit: exaggerate by 50x so it's visible
  return ((2 * Math.PI) / (periodHours / 24)) * TIME_SCALE * 0.5;
}

export const PLANETS: PlanetData[] = [
  {
    name: 'Mercury',
    nameBg: 'Меркурий',
    texture: '/textures/mercury.jpg',
    textures: { low: '/textures/mercury_256.ktx2', high: '/textures/mercury_1k.ktx2' },
    radius: 0.5,
    distance: auToVisual(0.3871),
    semiMajorAxisAU: 0.3871,
    eccentricity: 0.2056,
    inclinationDeg: 7.004,
    longitudeAscNodeDeg: 48.331,
    argPerihelionDeg: 29.124,
    meanAnomalyDeg: 174.796,
    orbitalPeriodDays: 87.97,
    rotationPeriodHours: 1407.5,
    radiusKm: 2439.4,
    tilt: 0.03,
    moons: [],
    info: {
      type: 'Скалиста планета',
      diameter: '4,879 км',
      distanceFromSun: '57.9 млн. км',
      dayLength: '59 земни дни',
      yearLength: '88 земни дни',
      moons: 0,
      temperature: '-180°C до 430°C',
      facts: [
        'Най-малката планета в Слънчевата система',
        'Няма атмосфера — няма защита от метеорити',
        'Една година на Меркурий е по-кратка от два негови дни',
      ],
    },
  },
  {
    name: 'Venus',
    nameBg: 'Венера',
    texture: '/textures/venus.jpg',
    textures: { low: '/textures/venus_256.ktx2', high: '/textures/venus_1k.ktx2' },
    radius: 1.0,
    distance: auToVisual(0.7233),
    semiMajorAxisAU: 0.7233,
    eccentricity: 0.0067,
    inclinationDeg: 3.395,
    longitudeAscNodeDeg: 76.68,
    argPerihelionDeg: 54.884,
    meanAnomalyDeg: 50.115,
    orbitalPeriodDays: 224.7,
    rotationPeriodHours: 5832.5, // retrograde, 243 days
    radiusKm: 6051.84,
    tilt: 3.09, // ~177° actual, but visual tilt
    moons: [],
    info: {
      type: 'Скалиста планета',
      diameter: '12,104 км',
      distanceFromSun: '108.2 млн. км',
      dayLength: '243 земни дни',
      yearLength: '225 земни дни',
      moons: 0,
      temperature: '465°C (средно)',
      facts: [
        'Най-горещата планета заради парников ефект',
        'Върти се в обратна посока — Слънцето изгрява на запад',
        'Денят на Венера е по-дълъг от годината ѝ',
      ],
    },
  },
  {
    name: 'Earth',
    nameBg: 'Земя',
    texture: '/textures/earth.jpg',
    textures: { low: '/textures/earth_256.ktx2', high: '/textures/earth_1k.ktx2' },
    radius: 1.1,
    distance: auToVisual(1.0009),
    semiMajorAxisAU: 1.0009,
    eccentricity: 0.0176,
    inclinationDeg: 0.003,
    longitudeAscNodeDeg: 190.17,
    argPerihelionDeg: 272.98,
    meanAnomalyDeg: 357.41,
    orbitalPeriodDays: 365.76,
    rotationPeriodHours: 23.934,
    radiusKm: 6371.01,
    tilt: 0.41,
    moons: [
      {
        name: 'Moon',
        nameBg: 'Луна',
        radiusKm: 1737.4,
        orbitRadiusKm: 384400,
        orbitalPeriodDays: 27.53,
        eccentricity: 0.0549,
        visualRadius: 0.27,
        visualOrbitRadius: 2.5,
        meanAnomalyDeg: 290.783,
        texture: '/textures/moon_1k.jpg',
        textures: { low: '/textures/moon_256.jpg', high: '/textures/moon_1k.jpg' },
      },
    ],
    info: {
      type: 'Скалиста планета',
      diameter: '12,742 км',
      distanceFromSun: '149.6 млн. км',
      dayLength: '24 часа',
      yearLength: '365.25 дни',
      moons: 1,
      temperature: '15°C (средно)',
      facts: [
        'Единствената известна планета с живот',
        '71% от повърхността е покрита с вода',
        'Магнитното поле ни защитава от слънчевия вятър',
      ],
    },
  },
  {
    name: 'Mars',
    nameBg: 'Марс',
    texture: '/textures/mars.jpg',
    textures: { low: '/textures/mars_256.ktx2', high: '/textures/mars_1k.ktx2' },
    radius: 0.7,
    distance: auToVisual(1.5237),
    semiMajorAxisAU: 1.5237,
    eccentricity: 0.0934,
    inclinationDeg: 1.85,
    longitudeAscNodeDeg: 49.558,
    argPerihelionDeg: 286.502,
    meanAnomalyDeg: 19.373,
    orbitalPeriodDays: 687.01,
    rotationPeriodHours: 24.623,
    radiusKm: 3389.92,
    tilt: 0.44,
    moons: [
      {
        name: 'Phobos',
        nameBg: 'Фобос',
        radiusKm: 13.1,
        orbitRadiusKm: 9376,
        orbitalPeriodDays: 0.32,
        eccentricity: 0.0151,
        visualRadius: 0.08,
        visualOrbitRadius: 1.2,
        meanAnomalyDeg: 342.601,
        texture: '/textures/moons/phobos_1k.jpg',
        textures: { low: '/textures/moons/phobos_256.jpg', high: '/textures/moons/phobos_1k.jpg' },
      },
      {
        name: 'Deimos',
        nameBg: 'Деймос',
        radiusKm: 7.8,
        orbitRadiusKm: 23463,
        orbitalPeriodDays: 1.26,
        eccentricity: 0.0003,
        visualRadius: 0.05,
        visualOrbitRadius: 1.8,
        meanAnomalyDeg: 273.894,
        texture: '/textures/moons/deimos_1k.jpg',
        textures: { low: '/textures/moons/deimos_256.jpg', high: '/textures/moons/deimos_1k.jpg' },
      },
    ],
    info: {
      type: 'Скалиста планета',
      diameter: '6,779 км',
      distanceFromSun: '227.9 млн. км',
      dayLength: '24 часа 37 мин.',
      yearLength: '687 земни дни',
      moons: 2,
      temperature: '-60°C (средно)',
      facts: [
        'Олимп — най-високият вулкан в Слънчевата система (21.9 км)',
        'Има два малки спътника: Фобос и Деймос',
        'NASA изпрати роувъри Curiosity и Perseverance на повърхността',
      ],
    },
  },
  {
    name: 'Jupiter',
    nameBg: 'Юпитер',
    texture: '/textures/jupiter.jpg',
    textures: { low: '/textures/jupiter_256.ktx2', high: '/textures/jupiter_1k.ktx2' },
    radius: 3.0,
    distance: auToVisual(5.2028),
    semiMajorAxisAU: 5.2028,
    eccentricity: 0.0483,
    inclinationDeg: 1.303,
    longitudeAscNodeDeg: 100.464,
    argPerihelionDeg: 273.867,
    meanAnomalyDeg: 20.02,
    orbitalPeriodDays: 4332.62,
    rotationPeriodHours: 9.925,
    radiusKm: 69911,
    tilt: 0.05,
    moons: [
      {
        name: 'Io',
        nameBg: 'Йо',
        radiusKm: 1821.49,
        orbitRadiusKm: 421700,
        orbitalPeriodDays: 1.77,
        eccentricity: 0.0041,
        visualRadius: 0.25,
        visualOrbitRadius: 4.5,
        meanAnomalyDeg: 74.885,
        texture: '/textures/moons/io_1k.jpg',
        textures: { low: '/textures/moons/io_256.jpg', high: '/textures/moons/io_1k.jpg' },
      },
      {
        name: 'Europa',
        nameBg: 'Европа',
        radiusKm: 1560.8,
        orbitRadiusKm: 671034,
        orbitalPeriodDays: 3.55,
        eccentricity: 0.0094,
        visualRadius: 0.22,
        visualOrbitRadius: 5.8,
        meanAnomalyDeg: 40.726,
        texture: '/textures/moons/europa_1k.jpg',
        textures: { low: '/textures/moons/europa_256.jpg', high: '/textures/moons/europa_1k.jpg' },
      },
      {
        name: 'Ganymede',
        nameBg: 'Ганимед',
        radiusKm: 2631.2,
        orbitRadiusKm: 1070412,
        orbitalPeriodDays: 7.15,
        eccentricity: 0.0013,
        visualRadius: 0.3,
        visualOrbitRadius: 7.2,
        meanAnomalyDeg: 355.725,
        texture: '/textures/moons/ganymede_1k.jpg',
        textures: {
          low: '/textures/moons/ganymede_256.jpg',
          high: '/textures/moons/ganymede_1k.jpg',
        },
      },
      {
        name: 'Callisto',
        nameBg: 'Калисто',
        radiusKm: 2410.3,
        orbitRadiusKm: 1882709,
        orbitalPeriodDays: 16.69,
        eccentricity: 0.0074,
        visualRadius: 0.28,
        visualOrbitRadius: 9.0,
        meanAnomalyDeg: 126.02,
        texture: '/textures/moons/callisto_1k.jpg',
        textures: {
          low: '/textures/moons/callisto_256.jpg',
          high: '/textures/moons/callisto_1k.jpg',
        },
      },
    ],
    info: {
      type: 'Газов гигант',
      diameter: '139,820 км',
      distanceFromSun: '778.5 млн. км',
      dayLength: '9 часа 55 мин.',
      yearLength: '11.86 земни години',
      moons: 95,
      temperature: '-110°C (средно)',
      facts: [
        'Най-голямата планета — побира 1300 Земи',
        'Голямото червено петно е буря, по-голяма от Земята, от 350+ години',
        'Действа като "прахосмукачка" — защитава вътрешните планети от астероиди',
      ],
    },
  },
  {
    name: 'Saturn',
    nameBg: 'Сатурн',
    texture: '/textures/saturn.jpg',
    textures: { low: '/textures/saturn_256.ktx2', high: '/textures/saturn_1k.ktx2' },
    radius: 2.6,
    distance: auToVisual(9.5557),
    semiMajorAxisAU: 9.5557,
    eccentricity: 0.0552,
    inclinationDeg: 2.489,
    longitudeAscNodeDeg: 113.665,
    argPerihelionDeg: 339.392,
    meanAnomalyDeg: 317.02,
    orbitalPeriodDays: 10787.69,
    rotationPeriodHours: 10.656,
    radiusKm: 58232,
    tilt: 0.47,
    ring: {
      texture: '/textures/saturn_ring.png',
      textures: { low: '/textures/saturn_ring_256.ktx2', high: '/textures/saturn_ring_1k.ktx2' },
      innerRadius: 3.0,
      outerRadius: 5.0,
    },
    moons: [
      {
        name: 'Mimas',
        nameBg: 'Мимас',
        radiusKm: 198.8,
        orbitRadiusKm: 185539,
        orbitalPeriodDays: 0.94,
        eccentricity: 0.0196,
        visualRadius: 0.08,
        visualOrbitRadius: 5.0,
        meanAnomalyDeg: 338.67,
        texture: '/textures/moons/mimas_1k.jpg',
        textures: { low: '/textures/moons/mimas_256.jpg', high: '/textures/moons/mimas_1k.jpg' },
      },
      {
        name: 'Enceladus',
        nameBg: 'Енцелад',
        radiusKm: 252.3,
        orbitRadiusKm: 238042,
        orbitalPeriodDays: 1.37,
        eccentricity: 0.0047,
        visualRadius: 0.1,
        visualOrbitRadius: 5.8,
        meanAnomalyDeg: 280.471,
        texture: '/textures/moons/enceladus_1k.jpg',
        textures: {
          low: '/textures/moons/enceladus_256.jpg',
          high: '/textures/moons/enceladus_1k.jpg',
        },
      },
      {
        name: 'Tethys',
        nameBg: 'Тетис',
        radiusKm: 536.3,
        orbitRadiusKm: 294672,
        orbitalPeriodDays: 1.89,
        eccentricity: 0.0001,
        visualRadius: 0.12,
        visualOrbitRadius: 6.5,
        meanAnomalyDeg: 349.905,
        texture: '/textures/moons/tethys_1k.jpg',
        textures: { low: '/textures/moons/tethys_256.jpg', high: '/textures/moons/tethys_1k.jpg' },
      },
      {
        name: 'Dione',
        nameBg: 'Диона',
        radiusKm: 562.5,
        orbitRadiusKm: 377415,
        orbitalPeriodDays: 2.74,
        eccentricity: 0.0022,
        visualRadius: 0.12,
        visualOrbitRadius: 7.2,
        meanAnomalyDeg: 54.37,
        texture: '/textures/moons/dione_1k.jpg',
        textures: { low: '/textures/moons/dione_256.jpg', high: '/textures/moons/dione_1k.jpg' },
      },
      {
        name: 'Rhea',
        nameBg: 'Рея',
        radiusKm: 764.5,
        orbitRadiusKm: 527068,
        orbitalPeriodDays: 4.52,
        eccentricity: 0.001,
        visualRadius: 0.15,
        visualOrbitRadius: 8.0,
        meanAnomalyDeg: 336.035,
        texture: '/textures/moons/rhea_1k.jpg',
        textures: { low: '/textures/moons/rhea_256.jpg', high: '/textures/moons/rhea_1k.jpg' },
      },
      {
        name: 'Titan',
        nameBg: 'Титан',
        radiusKm: 2575.5,
        orbitRadiusKm: 1221870,
        orbitalPeriodDays: 15.95,
        eccentricity: 0.0288,
        visualRadius: 0.3,
        visualOrbitRadius: 10.0,
        meanAnomalyDeg: 32.189,
        texture: '/textures/moons/titan_1k.jpg',
        textures: { low: '/textures/moons/titan_256.jpg', high: '/textures/moons/titan_1k.jpg' },
      },
      {
        name: 'Iapetus',
        nameBg: 'Япет',
        radiusKm: 734.5,
        orbitRadiusKm: 3560854,
        orbitalPeriodDays: 79.32,
        eccentricity: 0.0283,
        visualRadius: 0.14,
        visualOrbitRadius: 13.0,
        meanAnomalyDeg: 244.754,
        texture: '/textures/moons/iapetus_1k.jpg',
        textures: {
          low: '/textures/moons/iapetus_256.jpg',
          high: '/textures/moons/iapetus_1k.jpg',
        },
      },
    ],
    info: {
      type: 'Газов гигант',
      diameter: '116,460 км',
      distanceFromSun: '1.43 млрд. км',
      dayLength: '10 часа 33 мин.',
      yearLength: '29.46 земни години',
      moons: 146,
      temperature: '-140°C (средно)',
      facts: [
        'Пръстените са от милиарди парчета лед и скали',
        'Толкова е лек, че би плувал във вода (плътност < 1)',
        'Спътникът Титан има езера от течен метан',
      ],
    },
  },
  {
    name: 'Uranus',
    nameBg: 'Уран',
    texture: '/textures/uranus.jpg',
    textures: { low: '/textures/uranus_256.ktx2', high: '/textures/uranus_1k.ktx2' },
    radius: 1.8,
    distance: auToVisual(19.3014),
    ring: {
      texture: '/textures/uranus_rings.png',
      textures: { low: '/textures/uranus_rings.png', high: '/textures/uranus_rings.png' },
      innerRadius: 2.0,
      outerRadius: 3.2,
    },
    semiMajorAxisAU: 19.3014,
    eccentricity: 0.0456,
    inclinationDeg: 0.773,
    longitudeAscNodeDeg: 74.006,
    argPerihelionDeg: 96.999,
    meanAnomalyDeg: 142.238,
    orbitalPeriodDays: 30972.09,
    rotationPeriodHours: 17.24, // retrograde
    radiusKm: 25362,
    tilt: 1.71,
    moons: [
      {
        name: 'Miranda',
        nameBg: 'Миранда',
        radiusKm: 235.8,
        orbitRadiusKm: 129900,
        orbitalPeriodDays: 1.41,
        eccentricity: 0.0013,
        visualRadius: 0.08,
        visualOrbitRadius: 3.0,
        meanAnomalyDeg: 0.065,
        texture: '/textures/moons/miranda_1k.jpg',
        textures: {
          low: '/textures/moons/miranda_256.jpg',
          high: '/textures/moons/miranda_1k.jpg',
        },
      },
      {
        name: 'Ariel',
        nameBg: 'Ариел',
        radiusKm: 578.9,
        orbitRadiusKm: 190900,
        orbitalPeriodDays: 2.52,
        eccentricity: 0.0012,
        visualRadius: 0.12,
        visualOrbitRadius: 4.0,
        meanAnomalyDeg: 350.342,
        texture: '/textures/moons/ariel_1k.jpg',
        textures: { low: '/textures/moons/ariel_256.jpg', high: '/textures/moons/ariel_1k.jpg' },
      },
      {
        name: 'Umbriel',
        nameBg: 'Умбриел',
        radiusKm: 584.7,
        orbitRadiusKm: 266000,
        orbitalPeriodDays: 4.14,
        eccentricity: 0.0039,
        visualRadius: 0.12,
        visualOrbitRadius: 5.0,
        meanAnomalyDeg: 14.785,
        texture: '/textures/moons/umbriel_1k.jpg',
        textures: {
          low: '/textures/moons/umbriel_256.jpg',
          high: '/textures/moons/umbriel_1k.jpg',
        },
      },
      {
        name: 'Titania',
        nameBg: 'Титания',
        radiusKm: 788.9,
        orbitRadiusKm: 436300,
        orbitalPeriodDays: 8.71,
        eccentricity: 0.0011,
        visualRadius: 0.15,
        visualOrbitRadius: 6.5,
        meanAnomalyDeg: 216.188,
        texture: '/textures/moons/titania_1k.jpg',
        textures: {
          low: '/textures/moons/titania_256.jpg',
          high: '/textures/moons/titania_1k.jpg',
        },
      },
      {
        name: 'Oberon',
        nameBg: 'Оберон',
        radiusKm: 761.4,
        orbitRadiusKm: 583500,
        orbitalPeriodDays: 13.46,
        eccentricity: 0.0014,
        visualRadius: 0.15,
        visualOrbitRadius: 8.0,
        meanAnomalyDeg: 31.408,
        texture: '/textures/moons/oberon_1k.jpg',
        textures: { low: '/textures/moons/oberon_256.jpg', high: '/textures/moons/oberon_1k.jpg' },
      },
    ],
    info: {
      type: 'Леден гигант',
      diameter: '50,724 км',
      distanceFromSun: '2.87 млрд. км',
      dayLength: '17 часа 14 мин.',
      yearLength: '84 земни години',
      moons: 28,
      temperature: '-195°C (средно)',
      facts: [
        'Върти се "на една страна" — наклонът му е 98°',
        'Открит от Уилям Хершел през 1781 г.',
        'Има 13 слаби пръстена',
      ],
    },
  },
  {
    name: 'Neptune',
    nameBg: 'Нептун',
    texture: '/textures/neptune.jpg',
    textures: { low: '/textures/neptune_256.ktx2', high: '/textures/neptune_1k.ktx2' },
    radius: 1.7,
    distance: auToVisual(30.1836),
    semiMajorAxisAU: 30.1836,
    eccentricity: 0.0127,
    inclinationDeg: 1.77,
    longitudeAscNodeDeg: 131.784,
    argPerihelionDeg: 276.336,
    meanAnomalyDeg: 256.228,
    orbitalPeriodDays: 60568.16,
    rotationPeriodHours: 16.11,
    radiusKm: 24624,
    tilt: 0.49,
    moons: [
      {
        name: 'Triton',
        nameBg: 'Тритон',
        radiusKm: 1353.4,
        orbitRadiusKm: 354759,
        orbitalPeriodDays: 5.88,
        eccentricity: 0.0,
        visualRadius: 0.2,
        visualOrbitRadius: 4.0,
        meanAnomalyDeg: 30.322,
        texture: '/textures/moons/triton_1k.jpg',
        textures: { low: '/textures/moons/triton_256.jpg', high: '/textures/moons/triton_1k.jpg' },
      },
    ],
    info: {
      type: 'Леден гигант',
      diameter: '49,244 км',
      distanceFromSun: '4.5 млрд. км',
      dayLength: '16 часа 6 мин.',
      yearLength: '164.8 земни години',
      moons: 16,
      temperature: '-200°C (средно)',
      facts: [
        'Най-силните ветрове в Слънчевата система — до 2100 км/ч',
        'Открит математически преди да бъде видян с телескоп (1846)',
        'Спътникът Тритон обикаля в обратна посока',
      ],
    },
  },
];

/** Dwarf planets for Kuiper belt visualization */
export interface DwarfPlanetData {
  name: string;
  nameBg: string;
  semiMajorAxisAU: number;
  eccentricity: number;
  inclinationDeg: number;
  orbitalPeriodDays: number;
  radiusKm: number;
  visualRadius: number;
  texture?: string;
  textures?: { low: string; high: string };
  moons?: MoonData[];
}

export const DWARF_PLANETS: DwarfPlanetData[] = [
  {
    name: 'Ceres',
    nameBg: 'Церес',
    semiMajorAxisAU: 2.7664,
    eccentricity: 0.0793,
    inclinationDeg: 10.59,
    orbitalPeriodDays: 1680.59,
    radiusKm: 473,
    visualRadius: 0.15,
    texture: '/textures/moons/ceres_1k.jpg',
    textures: { low: '/textures/moons/ceres_256.jpg', high: '/textures/moons/ceres_1k.jpg' },
  },
  {
    name: 'Pluto',
    nameBg: 'Плутон',
    semiMajorAxisAU: 39.2878,
    eccentricity: 0.2439,
    inclinationDeg: 17.16,
    orbitalPeriodDays: 89946.59,
    radiusKm: 1188.3,
    visualRadius: 0.3,
    texture: '/textures/moons/pluto_1k.jpg',
    textures: { low: '/textures/moons/pluto_256.jpg', high: '/textures/moons/pluto_1k.jpg' },
    moons: [
      {
        name: 'Charon',
        nameBg: 'Харон',
        radiusKm: 606,
        orbitRadiusKm: 19596,
        orbitalPeriodDays: 6.39,
        eccentricity: 0.0002,
        visualRadius: 0.18,
        visualOrbitRadius: 1.5,
        meanAnomalyDeg: 23.171,
        texture: '/textures/moons/charon_1k.jpg',
        textures: { low: '/textures/moons/charon_256.jpg', high: '/textures/moons/charon_1k.jpg' },
      },
    ],
  },
  {
    name: 'Eris',
    nameBg: 'Ерида',
    semiMajorAxisAU: 68.0867,
    eccentricity: 0.4348,
    inclinationDeg: 44.04,
    orbitalPeriodDays: 205207.04,
    radiusKm: 1163,
    visualRadius: 0.28,
  },
  {
    name: 'Haumea',
    nameBg: 'Хаумеа',
    semiMajorAxisAU: 42.9319,
    eccentricity: 0.1979,
    inclinationDeg: 28.19,
    orbitalPeriodDays: 102746.73,
    radiusKm: 816,
    visualRadius: 0.2,
  },
  {
    name: 'Makemake',
    nameBg: 'Макемаке',
    semiMajorAxisAU: 45.4081,
    eccentricity: 0.163,
    inclinationDeg: 28.98,
    orbitalPeriodDays: 111763.06,
    radiusKm: 715,
    visualRadius: 0.18,
  },
];

/** Belt definitions for visual rendering */
export const ASTEROID_BELT = {
  innerAU: 2.1,
  outerAU: 3.3,
  particleCount: 2000,
};

export const KUIPER_BELT = {
  innerAU: 30,
  outerAU: 55,
  particleCount: 3000,
};
