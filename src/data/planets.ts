export interface PlanetData {
  name: string;
  nameBg: string;
  texture: string;
  textures: { low: string; high: string };
  radius: number; // visual radius in scene units
  distance: number; // distance from sun in scene units
  orbitSpeed: number; // radians per frame
  rotationSpeed: number; // self-rotation speed
  tilt: number; // axial tilt in radians
  ring?: {
    texture: string;
    textures: { low: string; high: string };
    innerRadius: number;
    outerRadius: number;
  };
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
  info: {
    type: 'Звезда (жълт джудже, G2V)',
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

export const PLANETS: PlanetData[] = [
  {
    name: 'Mercury',
    nameBg: 'Меркурий',
    texture: '/textures/mercury.jpg',
    textures: { low: '/textures/mercury_256.ktx2', high: '/textures/mercury_1k.ktx2' },
    radius: 0.4,
    distance: 8,
    orbitSpeed: 0.004,
    rotationSpeed: 0.005,
    tilt: 0.03,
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
    radius: 0.9,
    distance: 12,
    orbitSpeed: 0.0015,
    rotationSpeed: -0.002,
    tilt: 3.09,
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
    radius: 1,
    distance: 16,
    orbitSpeed: 0.001,
    rotationSpeed: 0.01,
    tilt: 0.41,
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
    radius: 0.5,
    distance: 21,
    orbitSpeed: 0.0008,
    rotationSpeed: 0.009,
    tilt: 0.44,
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
    radius: 2.5,
    distance: 28,
    orbitSpeed: 0.0004,
    rotationSpeed: 0.02,
    tilt: 0.05,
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
    radius: 2.2,
    distance: 36,
    orbitSpeed: 0.0003,
    rotationSpeed: 0.018,
    tilt: 0.47,
    ring: {
      texture: '/textures/saturn_ring.png',
      textures: { low: '/textures/saturn_ring_256.ktx2', high: '/textures/saturn_ring_1k.ktx2' },
      innerRadius: 2.5,
      outerRadius: 4.5,
    },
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
    radius: 1.5,
    distance: 44,
    orbitSpeed: 0.0002,
    rotationSpeed: 0.012,
    tilt: 1.71,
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
    radius: 1.4,
    distance: 52,
    orbitSpeed: 0.00015,
    rotationSpeed: 0.011,
    tilt: 0.49,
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

export const MOON_DATA = {
  name: 'Moon',
  nameBg: 'Луна',
  texture: '/textures/moon.jpg',
  textures: { low: '/textures/moon_256.ktx2', high: '/textures/moon_1k.ktx2' },
  radius: 0.27,
  distance: 2.5,
  orbitSpeed: 0.01,
  rotationSpeed: 0.005,
  info: {
    diameter: '3,474 км',
    distanceFromEarth: '384,400 км',
    orbitalPeriod: '27.3 дни',
    facts: [
      'Единственото небесно тяло, на което човек е стъпвал',
      'Няма атмосфера — небето винаги е черно',
      'Приливите на Земята са причинени от гравитацията на Луната',
    ],
  },
};
