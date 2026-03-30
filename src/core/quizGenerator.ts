/**
 * Quiz Question Generator — Full Coverage
 *
 * Generates specific questions about the object the user explored.
 * Data sources: planets.ts (sync), starSystems.ts (sync),
 * system-facts.json (async), quiz-misconceptions.json (async)
 */

import type { QuizQuestion } from '../components/ui/EduQuiz';
import type { ViewedObject } from '../stores/useEngagementStore';
import { PLANETS, SUN_DATA, type PlanetData } from '../data/planets';
import { STAR_SYSTEMS, type StarSystem, type Exoplanet } from '../data/starSystems';

// ─── Helpers ────────────────────────────────────────────────────

function shuffled<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(arr: T[], n: number): T[] {
  return shuffled(arr).slice(0, n);
}

function fmtNum(n: number): string {
  return n.toLocaleString('bg-BG');
}

function makeOptions(
  correct: string,
  wrong: string[],
): { options: QuizQuestion['options']; correctIndex: number } {
  const all = shuffled([correct, ...wrong.slice(0, 3)]);
  return {
    options: all.map((text, i) => ({ label: String.fromCharCode(65 + i), text })),
    correctIndex: all.indexOf(correct),
  };
}

function kelvinToCelsius(k: number): string {
  return `${Math.round(k - 273)}°C`;
}

// ─── Async data caches ──────────────────────────────────────────

interface Misconception {
  type: string;
  appliesTo: string | null;
  claim: string;
  answer: boolean;
  explanation: string;
}

interface SystemFacts {
  facts: string[];
  tags: string[];
  habitability?: Array<{
    planet: string;
    type: string;
    esi: number;
    eqTemp: number;
    conservative: boolean;
  }>;
}

let misconceptionsCache: Misconception[] | null = null;
let systemFactsCache: Record<string, SystemFacts> | null = null;

async function loadMisconceptions(): Promise<Misconception[]> {
  if (misconceptionsCache) return misconceptionsCache;
  try {
    const res = await fetch('/data/quiz-misconceptions.json');
    const data = await res.json() as { misconceptions: Misconception[] };
    misconceptionsCache = data.misconceptions;
    return misconceptionsCache;
  } catch { return []; }
}

async function loadSystemFacts(): Promise<Record<string, SystemFacts>> {
  if (systemFactsCache) return systemFactsCache;
  try {
    const res = await fetch('/data/system-facts.json');
    const data = await res.json() as { systems: Record<string, SystemFacts> };
    systemFactsCache = data.systems;
    return systemFactsCache;
  } catch { return {}; }
}

// Preload on module init
void loadMisconceptions();
void loadSystemFacts();

// ─── PLANET questions (Solar System) ────────────────────────────

interface ComparisonTemplate {
  question: string;
  getValue: (p: PlanetData) => number;
  explanation: (w: PlanetData) => string;
  mode: 'max' | 'min';
}

const PLANET_COMPARISONS: ComparisonTemplate[] = [
  {
    question: 'Коя планета има най-голям диаметър?',
    getValue: (p) => p.radiusKm, mode: 'max',
    explanation: (w) => `${w.nameBg} с диаметър ${fmtNum(Math.round(w.radiusKm * 2))} км.`,
  },
  {
    question: 'Коя планета е най-близо до Слънцето?',
    getValue: (p) => p.semiMajorAxisAU, mode: 'min',
    explanation: (w) => `${w.nameBg} на ${w.semiMajorAxisAU} AU от Слънцето.`,
  },
  {
    question: 'Коя планета има най-дълга година?',
    getValue: (p) => p.orbitalPeriodDays, mode: 'max',
    explanation: (w) => `${w.nameBg} — ${fmtNum(Math.round(w.orbitalPeriodDays))} земни дни (${Math.round(w.orbitalPeriodDays / 365)} години).`,
  },
  {
    question: 'Коя планета има най-много луни?',
    getValue: (p) => p.info.moons, mode: 'max',
    explanation: (w) => `${w.nameBg} с ${w.info.moons} известни луни.`,
  },
  {
    question: 'Коя планета се върти най-бързо около оста си?',
    getValue: (p) => p.rotationPeriodHours, mode: 'min',
    explanation: (w) => `${w.nameBg} — ден от ${Math.round(w.rotationPeriodHours)} часа.`,
  },
  {
    question: 'Коя планета е най-далеч от Слънцето?',
    getValue: (p) => p.semiMajorAxisAU, mode: 'max',
    explanation: (w) => `${w.nameBg} на ${w.semiMajorAxisAU} AU.`,
  },
  {
    question: 'Коя планета има най-малък диаметър?',
    getValue: (p) => p.radiusKm, mode: 'min',
    explanation: (w) => `${w.nameBg} — само ${fmtNum(Math.round(w.radiusKm * 2))} км.`,
  },
  {
    question: 'Коя планета има най-кратка година?',
    getValue: (p) => p.orbitalPeriodDays, mode: 'min',
    explanation: (w) => `${w.nameBg} — ${fmtNum(Math.round(w.orbitalPeriodDays))} дни.`,
  },
];

function genPlanetComparison(viewed: ViewedObject): QuizQuestion {
  const tmpl = PLANET_COMPARISONS[Math.floor(Math.random() * PLANET_COMPARISONS.length)];
  const sorted = [...PLANETS].sort((a, b) =>
    tmpl.mode === 'max' ? tmpl.getValue(b) - tmpl.getValue(a) : tmpl.getValue(a) - tmpl.getValue(b),
  );
  const correct = sorted[0];
  const wrong = pickRandom(sorted.slice(1), 3);
  const all = shuffled([correct, ...wrong]);
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: `Изследваш ${viewed.nameBg}.`,
    question: tmpl.question,
    options: all.map((p, i) => ({ label: String.fromCharCode(65 + i), text: p.nameBg })),
    correctIndex: all.indexOf(correct),
    explanation: tmpl.explanation(correct),
  };
}

function genPlanetFact(viewed: ViewedObject): QuizQuestion | null {
  const planet = PLANETS.find(p => p.name === viewed.id || p.nameBg === viewed.nameBg);
  if (!planet || planet.info.facts.length === 0) return null;
  const fact = planet.info.facts[Math.floor(Math.random() * planet.info.facts.length)];
  const wrong = pickRandom(PLANETS.filter(p => p.name !== planet.name), 3);
  const { options, correctIndex } = makeOptions(planet.nameBg, wrong.map(p => p.nameBg));
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: 'planet',
    context: `"${fact}"`,
    question: 'За коя планета е този факт?',
    options, correctIndex,
    explanation: `${planet.nameBg} — ${planet.info.type}, на ${planet.info.distanceFromSun} от Слънцето.`,
  };
}

function genPlanetProperty(viewed: ViewedObject): QuizQuestion | null {
  const planet = PLANETS.find(p => p.name === viewed.id || p.nameBg === viewed.nameBg);
  if (!planet) return null;

  const templates = [
    {
      q: `Какъв тип планета е ${planet.nameBg}?`,
      correct: planet.info.type,
      wrong: ['Газов гигант', 'Скалиста планета', 'Ледeн гигант', 'Планета джудже']
        .filter(t => t !== planet.info.type),
      expl: `${planet.nameBg} е ${planet.info.type}.`,
    },
    {
      q: `Колко луни има ${planet.nameBg}?`,
      correct: String(planet.info.moons),
      wrong: shuffled(['0', '1', '2', '27', '83', '146'].filter(n => n !== String(planet.info.moons))).slice(0, 3),
      expl: `${planet.nameBg} има ${planet.info.moons} известни луни.`,
    },
    {
      q: `Колко дълъг е денят на ${planet.nameBg}?`,
      correct: planet.info.dayLength,
      wrong: pickRandom(PLANETS.filter(p => p.name !== planet.name).map(p => p.info.dayLength), 3),
      expl: `Денят на ${planet.nameBg} е ${planet.info.dayLength}.`,
    },
    {
      q: `Каква е температурата на ${planet.nameBg}?`,
      correct: planet.info.temperature,
      wrong: pickRandom(PLANETS.filter(p => p.name !== planet.name).map(p => p.info.temperature), 3),
      expl: `Температурата на ${planet.nameBg} е ${planet.info.temperature}.`,
    },
  ];

  const tmpl = templates[Math.floor(Math.random() * templates.length)];
  const { options, correctIndex } = makeOptions(tmpl.correct, tmpl.wrong);
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: 'planet',
    context: `Изследваш ${planet.nameBg}.`,
    question: tmpl.q, options, correctIndex, explanation: tmpl.expl,
  };
}

// ─── STAR SYSTEM questions (from starSystems.ts) ────────────────

function findSystem(viewed: ViewedObject): StarSystem | null {
  // Direct match by id
  if (STAR_SYSTEMS[viewed.id]) return STAR_SYSTEMS[viewed.id];
  // Match by name
  for (const sys of Object.values(STAR_SYSTEMS)) {
    if (sys.name === viewed.id || sys.nameBg === viewed.nameBg) return sys;
  }
  return null;
}

function genStarSystemSpecific(viewed: ViewedObject): QuizQuestion | null {
  const sys = findSystem(viewed);
  if (!sys) return null;

  const templates: (() => QuizQuestion | null)[] = [];

  // Distance question
  templates.push(() => {
    const { options, correctIndex } = makeOptions(
      `${sys.distanceLy.toFixed(1)} св.г.`,
      [`${(sys.distanceLy * 2.3).toFixed(1)} св.г.`, `${(sys.distanceLy * 0.3).toFixed(1)} св.г.`, `${(sys.distanceLy * 5.1).toFixed(1)} св.г.`],
    );
    return {
      sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
      context: `Посещаваш системата ${sys.nameBg}.`,
      question: `На колко светлинни години от нас е ${sys.nameBg}?`,
      options, correctIndex,
      explanation: `${sys.nameBg} е на ${sys.distanceLy.toFixed(1)} светлинни години от Слънчевата система.`,
    };
  });

  // Number of planets
  if (sys.planets.length > 0) {
    templates.push(() => {
      const { options, correctIndex } = makeOptions(
        String(sys.planets.length),
        shuffled(['1', '2', '3', '4', '5', '7', '8'].filter(n => n !== String(sys.planets.length))).slice(0, 3),
      );
      return {
        sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
        context: `Разглеждаш ${sys.nameBg}.`,
        question: `Колко известни планети има системата ${sys.nameBg}?`,
        options, correctIndex,
        explanation: `${sys.nameBg} има ${sys.planets.length} известни планети.`,
      };
    });
  }

  // Star type question
  if (sys.stars.length > 0) {
    const star = sys.stars[0];
    templates.push(() => {
      const { options, correctIndex } = makeOptions(
        star.type,
        shuffled(['G2V', 'M5.5V', 'K1V', 'A1V', 'B8Ia', 'F5III', 'M8V'].filter(t => t !== star.type)).slice(0, 3),
      );
      return {
        sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
        context: `Звездата ${star.nameBg} е главната звезда в ${sys.nameBg}.`,
        question: `Какъв е спектралният клас на ${star.nameBg}?`,
        options, correctIndex,
        explanation: `${star.nameBg} е от клас ${star.type} с температура ${fmtNum(star.temperature)} K.`,
      };
    });

    // Star temperature
    templates.push(() => {
      const { options, correctIndex } = makeOptions(
        `${fmtNum(star.temperature)} K`,
        [`${fmtNum(Math.round(star.temperature * 1.5))} K`, `${fmtNum(Math.round(star.temperature * 0.5))} K`, `${fmtNum(Math.round(star.temperature * 2.2))} K`],
      );
      return {
        sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
        context: `${star.nameBg} е главната звезда в ${sys.nameBg}.`,
        question: `Каква е температурата на ${star.nameBg}?`,
        options, correctIndex,
        explanation: `${star.nameBg} има повърхностна температура ${fmtNum(star.temperature)} K (${kelvinToCelsius(star.temperature)}).`,
      };
    });

    // Number of stars in system
    if (sys.stars.length > 1) {
      templates.push(() => {
        const { options, correctIndex } = makeOptions(
          String(sys.stars.length),
          shuffled(['1', '2', '3', '4', '5'].filter(n => n !== String(sys.stars.length))).slice(0, 3),
        );
        return {
          sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
          context: `${sys.nameBg} не е като нашата Слънчева система.`,
          question: `Колко звезди има в системата ${sys.nameBg}?`,
          options, correctIndex,
          explanation: `${sys.nameBg} е система с ${sys.stars.length} звезди: ${sys.stars.map(s => s.nameBg).join(', ')}.`,
        };
      });
    }
  }

  // Specific exoplanet question
  if (sys.planets.length > 0) {
    const exo = sys.planets[Math.floor(Math.random() * sys.planets.length)];
    if (exo.mass > 0) {
      templates.push(() => genExoplanetMass(viewed, exo, sys));
    }
    if (exo.orbitPeriod > 0) {
      templates.push(() => genExoplanetOrbit(viewed, exo, sys));
    }
    if (exo.habitable) {
      templates.push(() => genExoplanetHabitable(viewed, exo, sys));
    }
  }

  const gen = templates[Math.floor(Math.random() * templates.length)];
  return gen();
}

function genExoplanetMass(viewed: ViewedObject, exo: Exoplanet, sys: StarSystem): QuizQuestion {
  const massStr = exo.mass < 10
    ? `${exo.mass.toFixed(1)} × Земята`
    : `${Math.round(exo.mass)} × Земята`;
  const type = exo.mass < 2 ? 'земеподобна' : exo.mass < 10 ? 'суперземя' : 'газов гигант';
  const { options, correctIndex } = makeOptions(type, shuffled(['земеподобна', 'суперземя', 'газов гигант', 'мини-Нептун'].filter(t => t !== type)).slice(0, 3));
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: `${exo.nameBg} в ${sys.nameBg} има маса ${massStr}.`,
    question: `Какъв тип планета е ${exo.nameBg}?`,
    options, correctIndex,
    explanation: `С маса ${massStr}, ${exo.nameBg} е класифицирана като ${type}.`,
  };
}

function genExoplanetOrbit(viewed: ViewedObject, exo: Exoplanet, sys: StarSystem): QuizQuestion {
  const periodStr = exo.orbitPeriod < 1
    ? `${Math.round(exo.orbitPeriod * 24)} часа`
    : exo.orbitPeriod < 365
      ? `${exo.orbitPeriod.toFixed(1)} дни`
      : `${(exo.orbitPeriod / 365).toFixed(1)} години`;
  const { options, correctIndex } = makeOptions(
    periodStr,
    [`${(exo.orbitPeriod * 3.2).toFixed(1)} дни`, `${(exo.orbitPeriod * 0.2).toFixed(1)} дни`, `${(exo.orbitPeriod * 7).toFixed(1)} дни`],
  );
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: `${exo.nameBg} обикаля на ${exo.orbitRadius.toFixed(3)} AU от звездата в ${sys.nameBg}.`,
    question: `Колко е дълга годината на ${exo.nameBg}?`,
    options, correctIndex,
    explanation: `${exo.nameBg} завършва една орбита за ${periodStr}, на ${exo.orbitRadius.toFixed(3)} AU от звездата си.`,
  };
}

function genExoplanetHabitable(viewed: ViewedObject, exo: Exoplanet, sys: StarSystem): QuizQuestion {
  const { options, correctIndex } = makeOptions(
    'Да, в обитаемата зона е',
    ['Не, твърде близо до звездата', 'Не, твърде далеч', 'Няма достатъчно данни'],
  );
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: `${exo.nameBg} обикаля на ${exo.orbitRadius.toFixed(3)} AU от ${sys.stars[0]?.nameBg ?? sys.nameBg}.`,
    question: `${exo.nameBg} в обитаемата зона ли е?`,
    options, correctIndex,
    explanation: `Да. ${exo.nameBg} е в зоната където температурата позволява течна вода. Това не означава, че има живот, но условията го допускат.`,
  };
}

// ─── SYSTEM FACTS questions (from system-facts.json) ─────────────

function genSystemFact(viewed: ViewedObject): QuizQuestion | null {
  if (!systemFactsCache) return null;
  const facts = systemFactsCache[viewed.id];
  if (!facts?.facts?.length) return null;

  const fact = facts.facts[Math.floor(Math.random() * facts.facts.length)];
  // "For which system is this fact?"
  const otherIds = Object.keys(systemFactsCache).filter(id => id !== viewed.id);
  const wrongNames = pickRandom(otherIds, 3).map(id => {
    const sys = STAR_SYSTEMS[id];
    return sys?.nameBg ?? id;
  });
  const { options, correctIndex } = makeOptions(viewed.nameBg, wrongNames);
  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: `"${fact}"`,
    question: 'За коя звездна система е този факт?',
    options, correctIndex,
    explanation: `Този факт описва ${viewed.nameBg}.`,
  };
}

// ─── SUN questions ──────────────────────────────────────────────

const SUN_QUESTIONS: Omit<QuizQuestion, 'sourceObject' | 'sourceLabel' | 'sourceType'>[] = [
  {
    context: 'Слънцето е звездата в центъра на нашата система.',
    question: 'Какъв тип звезда е Слънцето?',
    options: [
      { label: 'A', text: 'Червен гигант' }, { label: 'B', text: 'Жълто джудже (G2V)' },
      { label: 'C', text: 'Бял джудже' }, { label: 'D', text: 'Неутронна звезда' },
    ],
    correctIndex: 1, explanation: SUN_DATA.info.type,
  },
  {
    context: 'Светлината пътува с 300 000 км/с.',
    question: 'Колко време пътува светлината от Слънцето до Земята?',
    options: [
      { label: 'A', text: '1 секунда' }, { label: 'B', text: '1 минута' },
      { label: 'C', text: '8 минути' }, { label: 'D', text: '1 час' },
    ],
    correctIndex: 2,
    explanation: 'Светлината изминава 150 милиона километра за около 8 минути и 20 секунди.',
  },
  {
    context: 'Слънцето съдържа 99.86% от масата на Слънчевата система.',
    question: 'От какво е съставено основно Слънцето?',
    options: [
      { label: 'A', text: 'Желязо и никел' }, { label: 'B', text: 'Водород и хелий' },
      { label: 'C', text: 'Кислород и азот' }, { label: 'D', text: 'Въглерод и силиций' },
    ],
    correctIndex: 1,
    explanation: '73% водород и 25% хелий. В ядрото водородът се слива в хелий чрез термоядрен синтез.',
  },
  {
    context: 'Слънцето е на 4.6 милиарда години.',
    question: 'Колко още ще свети Слънцето?',
    options: [
      { label: 'A', text: '100 милиона години' }, { label: 'B', text: '1 милиард години' },
      { label: 'C', text: '5 милиарда години' }, { label: 'D', text: '20 милиарда години' },
    ],
    correctIndex: 2,
    explanation: 'Слънцето е наполовина от живота си. След ~5 милиарда години ще стане червен гигант.',
  },
];

// ─── CONSTELLATION questions ────────────────────────────────────

function genConstellationQ(viewed: ViewedObject): QuizQuestion {
  const pool: Omit<QuizQuestion, 'sourceObject' | 'sourceLabel' | 'sourceType'>[] = [
    {
      context: `Разглеждаш съзвездието ${viewed.nameBg}.`,
      question: 'Колко официални съзвездия има на небето?',
      options: [
        { label: 'A', text: '48' }, { label: 'B', text: '66' },
        { label: 'C', text: '88' }, { label: 'D', text: '120' },
      ],
      correctIndex: 2,
      explanation: 'IAU признава 88 официални съзвездия.',
    },
    {
      context: `Звездите в ${viewed.nameBg} изглеждат близо на небето.`,
      question: 'Звездите в едно съзвездие наистина ли са близо в пространството?',
      options: [
        { label: 'A', text: 'Да, те са звездно ято' },
        { label: 'B', text: 'Не, на различни разстояния от нас' },
        { label: 'C', text: 'Да, обикалят обща точка' },
        { label: 'D', text: 'Зависи от съзвездието' },
      ],
      correctIndex: 1,
      explanation: 'Звездите в съзвездие са на различни разстояния. Фигурата е проекция от Земята.',
    },
    {
      context: `Навигаторът показва линии между звездите в ${viewed.nameBg}.`,
      question: 'Реални ли са линиите между звездите?',
      options: [
        { label: 'A', text: 'Да, гравитационна връзка' },
        { label: 'B', text: 'Да, плазмени мостове' },
        { label: 'C', text: 'Не, въображаеми фигури' },
        { label: 'D', text: 'Не, но тъмна материя' },
      ],
      correctIndex: 2,
      explanation: 'Линиите са въображаеми. Хората виждат фигури на небето от хиляди години.',
    },
    {
      context: 'Древните гърци описали фигури на нощното небе.',
      question: 'Кой пръв описал 48 от съзвездията?',
      options: [
        { label: 'A', text: 'Нютон' }, { label: 'B', text: 'Галилей' },
        { label: 'C', text: 'Птолемей' }, { label: 'D', text: 'Коперник' },
      ],
      correctIndex: 2,
      explanation: 'Птолемей описал 48 съзвездия в Алмагест (150 г. сл. Хр.). Останалите 40 добавени по-късно.',
    },
  ];
  const q = pool[Math.floor(Math.random() * pool.length)];
  return { ...q, sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: 'constellation' as const };
}

// ─── STAR questions (bright named stars) ────────────────────────

function genStarGenericQ(viewed: ViewedObject): QuizQuestion {
  const pool: Omit<QuizQuestion, 'sourceObject' | 'sourceLabel' | 'sourceType'>[] = [
    {
      context: `Наблюдаваш звездата ${viewed.nameBg}.`,
      question: 'Какво определя цвета на една звезда?',
      options: [
        { label: 'A', text: 'Разстоянието до нас' },
        { label: 'B', text: 'Повърхностната температура' },
        { label: 'C', text: 'Размерът' },
        { label: 'D', text: 'Възрастта' },
      ],
      correctIndex: 1,
      explanation: 'Сините звезди са горещи (>10 000°C), жълтите средни (~5500°C), червените хладни (~3000°C).',
    },
    {
      context: `${viewed.nameBg} е видима с просто око от Земята.`,
      question: 'Какво означава "видима звездна величина"?',
      options: [
        { label: 'A', text: 'Реалният размер на звездата' },
        { label: 'B', text: 'Колко ярка изглежда от Земята' },
        { label: 'C', text: 'Разстоянието до нас' },
        { label: 'D', text: 'Температурата' },
      ],
      correctIndex: 1,
      explanation: 'Видимата величина показва колко ярка изглежда звездата от Земята. По-малко число = по-ярка. Сириус е -1.46.',
    },
    {
      context: 'Звездите раждат се, живеят и умират.',
      question: 'Къде се раждат звездите?',
      options: [
        { label: 'A', text: 'В центъра на галактиките' },
        { label: 'B', text: 'В мъглявини от газ и прах' },
        { label: 'C', text: 'В черни дупки' },
        { label: 'D', text: 'Между галактиките' },
      ],
      correctIndex: 1,
      explanation: 'Звездите се раждат в мъглявини (nebulae) — облаци от водород, които колабират под собствената си гравитация.',
    },
    {
      context: `Наблюдаваш ${viewed.nameBg} в навигатора.`,
      question: 'Кои звезди живеят по-дълго — масивните или малките?',
      options: [
        { label: 'A', text: 'Масивните, защото имат повече гориво' },
        { label: 'B', text: 'Малките, защото горят горивото по-бавно' },
        { label: 'C', text: 'Еднакво' },
        { label: 'D', text: 'Зависи от местоположението' },
      ],
      correctIndex: 1,
      explanation: 'Червените джуджета горят водорода бавно и живеят трилиони години. Масивните сини звезди изчерпват горивото за милиони.',
    },
  ];
  const q = pool[Math.floor(Math.random() * pool.length)];
  return { ...q, sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type };
}

// ─── GENERAL fallback ───────────────────────────────────────────

const GENERAL_POOL: Omit<QuizQuestion, 'sourceObject' | 'sourceLabel' | 'sourceType'>[] = [
  {
    context: 'В навигатора виждаш 120 000 реални звезди.',
    question: 'Какво е светлинна година?',
    options: [
      { label: 'A', text: 'Период от време' }, { label: 'B', text: 'Разстояние' },
      { label: 'C', text: 'Година на откритие' }, { label: 'D', text: 'Скорост' },
    ],
    correctIndex: 1,
    explanation: 'Светлинна година е разстояние — 9.46 трилиона километра.',
  },
  {
    context: 'Млечният път е нашата галактика.',
    question: 'Колко звезди има приблизително в Млечния път?',
    options: [
      { label: 'A', text: '1 милион' }, { label: 'B', text: '100 милиона' },
      { label: 'C', text: '200 милиарда' }, { label: 'D', text: '1 трилион' },
    ],
    correctIndex: 2,
    explanation: 'Млечният път съдържа между 100 и 400 милиарда звезди.',
  },
  {
    context: 'Навигаторът показва реални орбити от JPL Horizons.',
    question: 'Какво е орбита?',
    options: [
      { label: 'A', text: 'Пътят на тяло около друго тяло' }, { label: 'B', text: 'Скорост на въртене' },
      { label: 'C', text: 'Разстояние между планети' }, { label: 'D', text: 'Тип звезда' },
    ],
    correctIndex: 0,
    explanation: 'Орбитата е пътят под влиянието на гравитацията. Планетите обикалят Слънцето по елипси.',
  },
  {
    context: 'Слънчевата система има 8 планети.',
    question: 'Защо Плутон вече не е планета?',
    options: [
      { label: 'A', text: 'Твърде далеч' }, { label: 'B', text: 'Твърде малък' },
      { label: 'C', text: 'Не е изчистил орбитата си' }, { label: 'D', text: 'Няма атмосфера' },
    ],
    correctIndex: 2,
    explanation: 'IAU (2006): планета трябва да е изчистила околността на орбитата си. Плутон споделя с хиляди обекти от Кайпер.',
  },
];

// ─── MISCONCEPTION questions ────────────────────────────────────

function genMisconception(viewed: ViewedObject, pool: Misconception[]): QuizQuestion | null {
  const matching = pool.filter(m => {
    if (m.type !== viewed.type) return false;
    if (m.appliesTo && m.appliesTo !== viewed.id) return false;
    return true;
  });
  if (matching.length === 0) return null;

  const m = matching[Math.floor(Math.random() * matching.length)];
  const correctText = m.answer ? 'Да, вярно е' : 'Не, не е вярно';
  const wrongText = m.answer ? 'Не, не е вярно' : 'Да, вярно е';
  const { options, correctIndex } = makeOptions(correctText, [wrongText, 'Зависи от условията', 'Учените не са сигурни']);

  return {
    sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type,
    context: m.claim,
    question: 'Вярно ли е?',
    options, correctIndex,
    explanation: m.explanation,
  };
}

// ─── Main generator ─────────────────────────────────────────────

export function generateQuestion(quizzableObjects: ViewedObject[]): QuizQuestion | null {
  if (quizzableObjects.length === 0) return null;

  const viewed = quizzableObjects[Math.floor(Math.random() * quizzableObjects.length)];
  const misconceptions = misconceptionsCache ?? [];
  const generators: (() => QuizQuestion | null)[] = [];

  // Always try misconceptions first (highest educational value)
  generators.push(() => genMisconception(viewed, misconceptions));

  switch (viewed.type) {
    case 'planet':
      generators.push(
        () => genPlanetComparison(viewed),
        () => genPlanetFact(viewed),
        () => genPlanetProperty(viewed),
      );
      break;

    case 'star':
      // Try star system data first (if star is a known system)
      generators.push(() => genStarSystemSpecific(viewed));
      generators.push(() => genStarGenericQ(viewed));
      generators.push(() => {
        const q = SUN_QUESTIONS[Math.floor(Math.random() * SUN_QUESTIONS.length)];
        return { ...q, sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type };
      });
      break;

    case 'constellation':
      generators.push(() => genConstellationQ(viewed));
      break;

    case 'system':
      generators.push(
        () => genStarSystemSpecific(viewed),
        () => genSystemFact(viewed),
      );
      break;

    case 'moon':
      generators.push(() => genPlanetComparison(viewed));
      break;

    default:
      break;
  }

  // General fallback
  generators.push(() => {
    const q = GENERAL_POOL[Math.floor(Math.random() * GENERAL_POOL.length)];
    return { ...q, sourceObject: viewed.id, sourceLabel: viewed.nameBg, sourceType: viewed.type };
  });

  const order = shuffled(generators);
  for (const gen of order) {
    const q = gen();
    if (q) return q;
  }

  return null;
}
