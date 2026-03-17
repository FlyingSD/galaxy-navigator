// Known star systems with detailed data for StarDetail view
// Sources: NASA Exoplanet Archive, Wikipedia, Stellar Catalog, SIMBAD

export interface StarSystemStar {
  name: string;
  nameBg: string;
  type: string; // spectral type
  temperature: number; // Kelvin
  mass: number; // solar masses
  radius: number; // solar radii
  bv: number; // B-V color index
  orbitRadius?: number; // AU from primary (for companions)
  orbitPeriod?: number; // years
}

export interface Exoplanet {
  name: string;
  nameBg: string;
  mass: number; // Earth masses
  radius: number; // Earth radii (estimated)
  orbitRadius: number; // AU from host star
  orbitPeriod: number; // days
  habitable: boolean;
  confirmed: boolean;
  hostStar: string; // name of the host star
  inclination?: number; // orbital inclination in degrees
  eccentricity?: number; // orbital eccentricity 0-1
  longPericenter?: number; // longitude of pericenter in degrees
  eqTemp?: number; // equilibrium temperature in Kelvin (from NASA)
}

export interface StarSystem {
  id: string;
  name: string;
  nameBg: string;
  distance: number; // parsecs from Sun
  distanceLy: number; // light-years
  stars: StarSystemStar[];
  planets: Exoplanet[];
  description: string; // Bulgarian
}

export const STAR_SYSTEMS: Record<string, StarSystem> = {
  'alpha-centauri': {
    id: 'alpha-centauri',
    name: 'Alpha Centauri',
    nameBg: 'Алфа Центавър',
    distance: 1.332,
    distanceLy: 4.344,
    stars: [
      {
        name: 'Rigil Kentaurus',
        nameBg: 'Ригил Кентаврус (A)',
        type: 'G2V',
        temperature: 5804,
        mass: 1.079,
        radius: 1.218,
        bv: 0.71,
      },
      {
        name: 'Toliman',
        nameBg: 'Толиман (B)',
        type: 'K1V',
        temperature: 5260,
        mass: 0.909,
        radius: 0.863,
        bv: 0.88,
        orbitRadius: 23.3,
        orbitPeriod: 79.76,
      },
      {
        name: 'Proxima Centauri',
        nameBg: 'Проксима Центавър (C)',
        type: 'M5.5V',
        temperature: 3050,
        mass: 0.122,
        radius: 0.154,
        bv: 1.82,
        orbitRadius: 12950,
        orbitPeriod: 511000,
      },
    ],
    planets: [
      {
        name: 'Proxima d',
        nameBg: 'Проксима d',
        mass: 0.26,
        radius: 0.8,
        orbitRadius: 0.029,
        orbitPeriod: 5.12,
        habitable: false,
        confirmed: true,
        hostStar: 'Proxima Centauri',
      },
      {
        name: 'Proxima b',
        nameBg: 'Проксима b',
        mass: 1.07,
        radius: 1.1,
        orbitRadius: 0.049,
        orbitPeriod: 11.19,
        habitable: true,
        confirmed: true,
        hostStar: 'Proxima Centauri',
      },
      {
        name: 'Proxima c',
        nameBg: 'Проксима c',
        mass: 7.0,
        radius: 2.0,
        orbitRadius: 1.49,
        orbitPeriod: 1928,
        habitable: false,
        confirmed: false,
        hostStar: 'Proxima Centauri',
      },
    ],
    description:
      'Най-близката звездна система до Слънцето. Тройна система: две слънцеподобни звезди (A и B), орбитиращи една около друга, и далечното червено джудже Проксима с потвърдена скалиста планета в обитаемата зона.',
  },

  sirius: {
    id: 'sirius',
    name: 'Sirius',
    nameBg: 'Сириус',
    distance: 2.64,
    distanceLy: 8.6,
    stars: [
      {
        name: 'Sirius A',
        nameBg: 'Сириус A',
        type: 'A1V',
        temperature: 9940,
        mass: 2.02,
        radius: 1.71,
        bv: 0.0,
      },
      {
        name: 'Sirius B',
        nameBg: 'Сириус B',
        type: 'DA2',
        temperature: 25000,
        mass: 1.018,
        radius: 0.008,
        bv: -0.03,
        orbitRadius: 20.0,
        orbitPeriod: 50.09,
      },
    ],
    planets: [],
    description:
      'Най-ярката звезда на нощното небе. Двойна система от бяло-синя звезда от главната последователност и бяло джудже — един от първите открити бели джуджета. Намира се на едва 8,6 светлинни години от Земята.',
  },

  capella: {
    id: 'capella',
    name: 'Capella',
    nameBg: 'Капела',
    distance: 13.2,
    distanceLy: 42.9,
    stars: [
      {
        name: 'Capella Aa',
        nameBg: 'Капела Aa',
        type: 'G8III',
        temperature: 4970,
        mass: 2.569,
        radius: 11.98,
        bv: 0.8,
      },
      {
        name: 'Capella Ab',
        nameBg: 'Капела Ab',
        type: 'G0III',
        temperature: 5700,
        mass: 2.488,
        radius: 8.83,
        bv: 0.64,
        orbitRadius: 0.74,
        orbitPeriod: 0.285,
      },
      {
        name: 'Capella H',
        nameBg: 'Капела H',
        type: 'M2.5V',
        temperature: 3400,
        mass: 0.57,
        radius: 0.54,
        bv: 1.5,
        orbitRadius: 10000,
        orbitPeriod: 400000,
      },
      {
        name: 'Capella L',
        nameBg: 'Капела L',
        type: 'M4V',
        temperature: 3200,
        mass: 0.53,
        radius: 0.5,
        bv: 1.6,
        orbitRadius: 10000,
        orbitPeriod: 400000,
      },
    ],
    planets: [],
    description:
      'Четворна звездна система в съзвездие Колар. Основната двойка са два жълти гиганта, орбитиращи на само 0,74 AU един от друг на всеки 104 дни. Далечна двойка червени джуджета допълва системата.',
  },

  procyon: {
    id: 'procyon',
    name: 'Procyon',
    nameBg: 'Процион',
    distance: 3.51,
    distanceLy: 11.46,
    stars: [
      {
        name: 'Procyon A',
        nameBg: 'Процион A',
        type: 'F5IV-V',
        temperature: 6530,
        mass: 1.499,
        radius: 2.048,
        bv: 0.42,
      },
      {
        name: 'Procyon B',
        nameBg: 'Процион B',
        type: 'DQZ',
        temperature: 7740,
        mass: 0.6,
        radius: 0.012,
        bv: 0.0,
        orbitRadius: 15.0,
        orbitPeriod: 40.84,
      },
    ],
    planets: [],
    description:
      'Осмата най-ярка звезда на небето, двойна система от бяло-жълт субгигант и бяло джудже. Процион B е сред най-слабо светещите бели джуджета, открити до момента. Системата е на едва 11,5 светлинни години.',
  },

  rigel: {
    id: 'rigel',
    name: 'Rigel',
    nameBg: 'Ригел',
    distance: 264,
    distanceLy: 860,
    stars: [
      {
        name: 'Rigel A',
        nameBg: 'Ригел A',
        type: 'B8Ia',
        temperature: 12100,
        mass: 21.0,
        radius: 78.9,
        bv: -0.06,
      },
      {
        name: 'Rigel Ba',
        nameBg: 'Ригел Ba',
        type: 'B9V',
        temperature: 10500,
        mass: 2.5,
        radius: 2.0,
        bv: -0.06,
        orbitRadius: 2200,
        orbitPeriod: 24000,
      },
      {
        name: 'Rigel Bb',
        nameBg: 'Ригел Bb',
        type: 'B9V',
        temperature: 10500,
        mass: 1.9,
        radius: 1.8,
        bv: -0.06,
        orbitRadius: 2200,
        orbitPeriod: 24000,
      },
    ],
    planets: [],
    description:
      'Син свръхгигант в Орион, една от най-ярките звезди в нашата галактика — над 100 000 пъти по-ярка от Слънцето. Системата включва поне четири звезди, като компаньонът Rigel B самият е спектроскопска двойка.',
  },

  achernar: {
    id: 'achernar',
    name: 'Achernar',
    nameBg: 'Ахернар',
    distance: 44.1,
    distanceLy: 143.8,
    stars: [
      {
        name: 'Achernar A',
        nameBg: 'Ахернар A',
        type: 'B6Vep',
        temperature: 15000,
        mass: 6.7,
        radius: 9.16,
        bv: -0.16,
      },
      {
        name: 'Achernar B',
        nameBg: 'Ахернар B',
        type: 'A1V',
        temperature: 9000,
        mass: 2.0,
        radius: 1.7,
        bv: 0.0,
        orbitRadius: 7.35,
        orbitPeriod: 7.0,
      },
    ],
    planets: [],
    description:
      'Най-яркият обект в съзвездие Еридан и деветата най-ярка звезда на небето. Силно сплескана поради бързо въртене — екваторът е 50% по-широк от полюсите. Има звезден компаньон от клас A на 7 AU.',
  },

  betelgeuse: {
    id: 'betelgeuse',
    name: 'Betelgeuse',
    nameBg: 'Бетелгейзе',
    distance: 168,
    distanceLy: 548,
    stars: [
      {
        name: 'Betelgeuse',
        nameBg: 'Бетелгейзе',
        type: 'M2Ib',
        temperature: 3600,
        mass: 16.5,
        radius: 764,
        bv: 1.85,
      },
    ],
    planets: [],
    description:
      'Червен свръхгигант в Орион, една от най-големите звезди, видими с просто око. Радиусът ѝ е ~764 пъти слънчевия — ако заместеше Слънцето, би погълнала орбитата на Юпитер. Кандидат за свръхнова в следващите 100 000 години.',
  },

  hadar: {
    id: 'hadar',
    name: 'Hadar',
    nameBg: 'Хадар',
    distance: 110.6,
    distanceLy: 360.9,
    stars: [
      {
        name: 'Hadar Aa',
        nameBg: 'Хадар Aa',
        type: 'B1III',
        temperature: 25000,
        mass: 12.02,
        radius: 9.2,
        bv: -0.23,
      },
      {
        name: 'Hadar Ab',
        nameBg: 'Хадар Ab',
        type: 'B1III',
        temperature: 25000,
        mass: 10.58,
        radius: 8.6,
        bv: -0.23,
        orbitRadius: 3.6,
        orbitPeriod: 0.977,
      },
      {
        name: 'Hadar B',
        nameBg: 'Хадар B',
        type: 'B1V',
        temperature: 25000,
        mass: 4.61,
        radius: 3.5,
        bv: -0.23,
        orbitRadius: 210,
        orbitPeriod: 1500,
      },
    ],
    planets: [],
    description:
      'Тройна система от горещи сини звезди в Центавър, втората най-ярка в съзвездието. Основната двойка (Aa и Ab) обикаля на всеки 357 дни с голям ексцентрицитет. И трите звезди са кандидати за свръхнова.',
  },

  acrux: {
    id: 'acrux',
    name: 'Acrux',
    nameBg: 'Акрукс',
    distance: 98.3,
    distanceLy: 321,
    stars: [
      {
        name: 'Acrux Aa',
        nameBg: 'Акрукс Aa',
        type: 'B0.5IV',
        temperature: 28000,
        mass: 17.8,
        radius: 7.8,
        bv: -0.24,
      },
      {
        name: 'Acrux Ab',
        nameBg: 'Акрукс Ab',
        type: 'B1V',
        temperature: 26000,
        mass: 6.05,
        radius: 3.5,
        bv: -0.24,
        orbitRadius: 1.0,
        orbitPeriod: 0.208,
      },
      {
        name: 'Acrux B',
        nameBg: 'Акрукс B',
        type: 'B1V',
        temperature: 26000,
        mass: 15.52,
        radius: 5.4,
        bv: -0.24,
        orbitRadius: 430,
        orbitPeriod: 1300,
      },
    ],
    planets: [],
    description:
      'Най-яркият обект в Южния кръст — множествена система от горещи сини звезди. Акрукс Aa сам по себе си е спектроскопска двойка с период 76 дни. Системата е ключов навигационен ориентир в южното полукълбо.',
  },

  spica: {
    id: 'spica',
    name: 'Spica',
    nameBg: 'Спика',
    distance: 80.4,
    distanceLy: 262,
    stars: [
      {
        name: 'Spica A',
        nameBg: 'Спика A',
        type: 'B1III-IV',
        temperature: 25300,
        mass: 11.43,
        radius: 7.47,
        bv: -0.23,
      },
      {
        name: 'Spica B',
        nameBg: 'Спика B',
        type: 'B2V',
        temperature: 20900,
        mass: 7.21,
        radius: 3.74,
        bv: -0.23,
        orbitRadius: 0.12,
        orbitPeriod: 0.011,
      },
    ],
    planets: [],
    description:
      'Най-яркият обект в съзвездие Дева — тясна спектроскопска двойка от горещи сини звезди. Компонентите са толкова близо (0,12 AU), че взаимно изкривяват формата си чрез приливни сили, създавайки елипсоидна променлива.',
  },

  antares: {
    id: 'antares',
    name: 'Antares',
    nameBg: 'Антарес',
    distance: 170,
    distanceLy: 550,
    stars: [
      {
        name: 'Antares A',
        nameBg: 'Антарес A',
        type: 'M1.5Iab',
        temperature: 3660,
        mass: 14.0,
        radius: 883,
        bv: 1.83,
      },
      {
        name: 'Antares B',
        nameBg: 'Антарес B',
        type: 'B2.5Vn',
        temperature: 18500,
        mass: 7.2,
        radius: 5.2,
        bv: -0.2,
        orbitRadius: 529,
        orbitPeriod: 1218,
      },
    ],
    planets: [],
    description:
      'Червеният свръхгигант „Съперник на Марс" — сърцето на Скорпион. С радиус 883 пъти слънчевия, Антарес е сред най-големите познати звезди. Придружен от горещ син компаньон на над 500 AU разстояние.',
  },

  pollux: {
    id: 'pollux',
    name: 'Pollux',
    nameBg: 'Полукс',
    distance: 10.36,
    distanceLy: 33.78,
    stars: [
      {
        name: 'Pollux',
        nameBg: 'Полукс',
        type: 'K0III',
        temperature: 4586,
        mass: 1.91,
        radius: 9.06,
        bv: 1.0,
      },
    ],
    planets: [
      {
        name: 'Pollux b',
        nameBg: 'Полукс b (Тестий)',
        mass: 731,
        radius: 12.1,
        orbitRadius: 1.64,
        orbitPeriod: 590,
        habitable: false,
        confirmed: true,
        hostStar: 'Pollux',
      },
    ],
    description:
      'Оранжев гигант в Близнаци, по-яркият от двата „близнака". Притежава потвърдена екзопланета — Тестий (Pollux b), газов гигант с маса поне 2,3 Юпитерови, открита през 2006 г. Една от най-близките звезди с потвърдена планета.',
  },

  fomalhaut: {
    id: 'fomalhaut',
    name: 'Fomalhaut',
    nameBg: 'Фомалхаут',
    distance: 7.7,
    distanceLy: 25.1,
    stars: [
      {
        name: 'Fomalhaut A',
        nameBg: 'Фомалхаут A',
        type: 'A3V',
        temperature: 8590,
        mass: 1.92,
        radius: 1.84,
        bv: 0.09,
      },
      {
        name: 'TW PsA',
        nameBg: 'TW Южна Риба (B)',
        type: 'K5Vp',
        temperature: 4594,
        mass: 0.73,
        radius: 0.63,
        bv: 1.1,
        orbitRadius: 57000,
        orbitPeriod: 20000000,
      },
      {
        name: 'LP 876-10',
        nameBg: 'LP 876-10 (C)',
        type: 'M4V',
        temperature: 3200,
        mass: 0.18,
        radius: 0.2,
        bv: 1.63,
        orbitRadius: 158000,
        orbitPeriod: 90000000,
      },
    ],
    planets: [],
    description:
      'Ярка бяла звезда с впечатляващ пръстен от прах, наподобяващ „Окото на Саурон". Тройна система: основната звезда е заобиколена от дебрисен диск, а два далечни компаньона я придружават. Фомалхаут b се оказа облак от сблъсък, а не планета.',
  },

  aldebaran: {
    id: 'aldebaran',
    name: 'Aldebaran',
    nameBg: 'Алдебаран',
    distance: 20.43,
    distanceLy: 66.6,
    stars: [
      {
        name: 'Aldebaran',
        nameBg: 'Алдебаран',
        type: 'K5III',
        temperature: 3900,
        mass: 1.16,
        radius: 45.1,
        bv: 1.54,
      },
    ],
    planets: [
      {
        name: 'Aldebaran b',
        nameBg: 'Алдебаран b',
        mass: 1845,
        radius: 12.4,
        orbitRadius: 1.46,
        orbitPeriod: 629,
        habitable: false,
        confirmed: false,
        hostStar: 'Aldebaran',
      },
    ],
    description:
      'Оранжевият гигант „Окото на Бика" в съзвездие Телец. Кандидат-екзопланета (Алдебаран b) с маса ~6 Юпитерови бе предложена, но съществуването ѝ остава спорно — радиалните вариации може да са от самата звезда.',
  },

  regulus: {
    id: 'regulus',
    name: 'Regulus',
    nameBg: 'Регул',
    distance: 24.3,
    distanceLy: 79.3,
    stars: [
      {
        name: 'Regulus A',
        nameBg: 'Регул A',
        type: 'B7V',
        temperature: 12460,
        mass: 3.8,
        radius: 4.35,
        bv: -0.11,
      },
      {
        name: 'Regulus Ab',
        nameBg: 'Регул Ab',
        type: 'WD',
        temperature: 14000,
        mass: 0.31,
        radius: 0.061,
        bv: -0.1,
        orbitRadius: 0.35,
        orbitPeriod: 0.11,
      },
      {
        name: 'Regulus B',
        nameBg: 'Регул B',
        type: 'K2V',
        temperature: 4885,
        mass: 0.8,
        radius: 0.83,
        bv: 1.0,
        orbitRadius: 4200,
        orbitPeriod: 130000,
      },
      {
        name: 'Regulus C',
        nameBg: 'Регул C',
        type: 'M4V',
        temperature: 3242,
        mass: 0.3,
        radius: 0.31,
        bv: 1.65,
        orbitRadius: 4200,
        orbitPeriod: 130000,
      },
    ],
    planets: [],
    description:
      'Четворна система „Малкият цар" — сърцето на Лъв. Основната звезда се върти толкова бързо (на всеки 16 часа), че е 32% по-широка на екватора. Близкият компаньон е бяло джудже, а далечна двойка от K и M звезди допълва системата.',
  },

  mimosa: {
    id: 'mimosa',
    name: 'Mimosa',
    nameBg: 'Мимоза',
    distance: 108.1,
    distanceLy: 352,
    stars: [
      {
        name: 'Mimosa A',
        nameBg: 'Мимоза A',
        type: 'B0.5III',
        temperature: 27000,
        mass: 15.0,
        radius: 8.4,
        bv: -0.24,
      },
      {
        name: 'Mimosa B',
        nameBg: 'Мимоза B',
        type: 'B2V',
        temperature: 22000,
        mass: 1.9,
        radius: 1.7,
        bv: -0.2,
        orbitRadius: 8.7,
        orbitPeriod: 5.0,
      },
    ],
    planets: [],
    description:
      'Втората по яркост звезда в Южния кръст — горещ син гигант с компаньон. Основната звезда пулсира като бета Цефеид и е една от най-горещите ярки звезди, видими с просто око. Спектроскопска двойка с 5-годишен орбитален период.',
  },

  // ===== Single stars with no known companions/planets but included for completeness =====

  canopus: {
    id: 'canopus',
    name: 'Canopus',
    nameBg: 'Канопус',
    distance: 95,
    distanceLy: 310,
    stars: [
      {
        name: 'Canopus',
        nameBg: 'Канопус',
        type: 'A9II',
        temperature: 7400,
        mass: 8.0,
        radius: 73.2,
        bv: 0.15,
      },
    ],
    planets: [],
    description:
      'Вторият по яркост обект на нощното небе след Сириус. Ярък гигант с бяло-жълт цвят, използван за навигация от космически апарати. Въпреки огромния си размер (73 слънчеви радиуса), не е известно да има звезди спътници.',
  },

  arcturus: {
    id: 'arcturus',
    name: 'Arcturus',
    nameBg: 'Арктур',
    distance: 11.26,
    distanceLy: 36.7,
    stars: [
      {
        name: 'Arcturus',
        nameBg: 'Арктур',
        type: 'K1.5III',
        temperature: 4286,
        mass: 1.08,
        radius: 25.4,
        bv: 1.23,
      },
    ],
    planets: [],
    description:
      'Най-яркият обект в северното полукълбо и четвъртата най-ярка звезда общо. Оранжев гигант, който вероятно е мигрирал от друга част на Галактиката — движи се по необичайна орбита спрямо повечето съседни звезди.',
  },

  vega: {
    id: 'vega',
    name: 'Vega',
    nameBg: 'Вега',
    distance: 7.68,
    distanceLy: 25.04,
    stars: [
      {
        name: 'Vega',
        nameBg: 'Вега',
        type: 'A0V',
        temperature: 9602,
        mass: 2.135,
        radius: 2.362,
        bv: 0.0,
      },
    ],
    planets: [],
    description:
      'Еталонната звезда за фотометрия — B-V=0,00 по дефиниция. Бързо въртяща се бяла звезда, заобиколена от прахов диск. Преди 14 000 години е била Полярна звезда и ще бъде отново.',
  },

  altair: {
    id: 'altair',
    name: 'Altair',
    nameBg: 'Алтаир',
    distance: 5.13,
    distanceLy: 16.73,
    stars: [
      {
        name: 'Altair',
        nameBg: 'Алтаир',
        type: 'A7V',
        temperature: 7550,
        mass: 1.79,
        radius: 2.03,
        bv: 0.22,
      },
    ],
    planets: [],
    description:
      'Бяла звезда от Лятната триъгълник заедно с Вега и Денеб. Една от първите звезди, чиято повърхност е директно картографирана — силно сплескана поради въртене на всеки 9 часа.',
  },

  deneb: {
    id: 'deneb',
    name: 'Deneb',
    nameBg: 'Денеб',
    distance: 802,
    distanceLy: 2615,
    stars: [
      {
        name: 'Deneb',
        nameBg: 'Денеб',
        type: 'A2Ia',
        temperature: 8525,
        mass: 19.0,
        radius: 203,
        bv: 0.09,
      },
    ],
    planets: [],
    description:
      'Бяло-син свръхгигант в Лебед, една от най-ярките звезди в Млечния път (абсолютна величина ~−8,4). Прототип на алфа Лебед променливите звезди. Въпреки огромното разстояние (~2600 св. г.), е видим с просто око.',
  },
  'sagittarius-a': {
    id: 'sagittarius-a',
    name: 'Sagittarius A*',
    nameBg: 'Стрелец А*',
    distance: 8178, // ~8.2 kpc
    distanceLy: 26673,
    stars: [
      {
        name: 'Sagittarius A*',
        nameBg: 'Стрелец А*',
        type: 'Black Hole',
        temperature: 0,
        mass: 4_000_000, // 4 million solar masses
        radius: 17.7, // Schwarzschild radius in solar radii
        bv: 0,
      },
    ],
    planets: [],
    description:
      'Супермасивна черна дупка в центъра на Млечния път. ' +
      'Маса 4 милиона слънчеви маси. Радиус на Шварцшилд: 12.4 милиона км. ' +
      'Открита чрез движението на звезди в орбита около нея.',
  },
};

// Map HR numbers to star system IDs for quick lookup
export const HR_TO_SYSTEM: Record<number, string> = {
  5459: 'alpha-centauri', // Rigil Kentaurus (HR 5459)
  5460: 'alpha-centauri', // Toliman (HR 5460)
  2491: 'sirius', // Sirius (HR 2491)
  2326: 'canopus', // Canopus (HR 2326)
  5340: 'arcturus', // Arcturus (HR 5340)
  7001: 'vega', // Vega (HR 7001)
  1708: 'capella', // Capella (HR 1708)
  1713: 'rigel', // Rigel (HR 1713)
  2943: 'procyon', // Procyon (HR 2943)
  472: 'achernar', // Achernar (HR 472)
  2061: 'betelgeuse', // Betelgeuse (HR 2061)
  5267: 'hadar', // Hadar (HR 5267)
  7557: 'altair', // Altair (HR 7557)
  4730: 'acrux', // Acrux (HR 4730)
  1457: 'aldebaran', // Aldebaran (HR 1457)
  5056: 'spica', // Spica (HR 5056)
  6134: 'antares', // Antares (HR 6134)
  2990: 'pollux', // Pollux (HR 2990)
  8728: 'fomalhaut', // Fomalhaut (HR 8728)
  4853: 'mimosa', // Mimosa (HR 4853)
  7924: 'deneb', // Deneb (HR 7924)
  3982: 'regulus', // Regulus (HR 3982)
};
