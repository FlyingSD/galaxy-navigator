/**
 * Quiz Question Generator
 *
 * Generates data-backed questions about objects the user explored.
 * Data sources: planets.ts (sync), starSystems.ts (sync),
 * system-facts.json + educational-content.json (async, preloaded at module init).
 *
 * Phase 1: planets, curated stars/systems, sun, moons
 * Phase 2: constellations (88) via educational-content intro/observation
 */

import type { QuizQuestion } from '../components/ui/EduQuiz';
import type { ViewedObject } from '../stores/useEngagementStore';
import type { EducationalEntry } from '../data/contentAccess';
import { PLANETS, SUN_DATA, type PlanetData } from '../data/planets';
import { STAR_SYSTEMS, type StarSystem, type Exoplanet } from '../data/starSystems';
import { getByType } from '../data/dataIndex';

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

// ─── Async data cache ───────────────────────────────────────────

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

let systemFactsCache: Record<string, SystemFacts> | null = null;

async function loadSystemFacts(): Promise<Record<string, SystemFacts>> {
  if (systemFactsCache) return systemFactsCache;
  try {
    const res = await fetch('/data/system-facts.json');
    const data = (await res.json()) as { systems: Record<string, SystemFacts> };
    systemFactsCache = data.systems;
    return systemFactsCache;
  } catch {
    return {};
  }
}

// ─── Educational content cache (constellations, etc.) ───────────

interface EducationalContentCache {
  constellations: Record<string, EducationalEntry>;
}

let educationalCache: EducationalContentCache | null = null;

async function loadEducationalContent(): Promise<EducationalContentCache | null> {
  if (educationalCache) return educationalCache;
  try {
    const res = await fetch('/data/educational-content.json');
    const data = (await res.json()) as { constellations: Record<string, EducationalEntry> };
    educationalCache = { constellations: data.constellations };
    return educationalCache;
  } catch {
    return null;
  }
}

// Preload on module init
void loadSystemFacts();
void loadEducationalContent();

/** @internal — for tests: await cache resolution after mock fetch setup */
export async function _preloadCaches(): Promise<void> {
  await loadSystemFacts();
  await loadEducationalContent();
}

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
    getValue: (p) => p.radiusKm,
    mode: 'max',
    explanation: (w) => `${w.nameBg} с диаметър ${fmtNum(Math.round(w.radiusKm * 2))} км.`,
  },
  {
    question: 'Коя планета е най-близо до Слънцето?',
    getValue: (p) => p.semiMajorAxisAU,
    mode: 'min',
    explanation: (w) => `${w.nameBg} на ${w.semiMajorAxisAU} AU от Слънцето.`,
  },
  {
    question: 'Коя планета има най-дълга година?',
    getValue: (p) => p.orbitalPeriodDays,
    mode: 'max',
    explanation: (w) =>
      `${w.nameBg} — ${fmtNum(Math.round(w.orbitalPeriodDays))} земни дни (${Math.round(w.orbitalPeriodDays / 365)} години).`,
  },
  {
    question: 'Коя планета има най-много луни?',
    getValue: (p) => p.info.moons,
    mode: 'max',
    explanation: (w) => `${w.nameBg} с ${w.info.moons} известни луни.`,
  },
  {
    question: 'Коя планета се върти най-бързо около оста си?',
    getValue: (p) => p.rotationPeriodHours,
    mode: 'min',
    explanation: (w) => `${w.nameBg} — ден от ${Math.round(w.rotationPeriodHours)} часа.`,
  },
  {
    question: 'Коя планета е най-далеч от Слънцето?',
    getValue: (p) => p.semiMajorAxisAU,
    mode: 'max',
    explanation: (w) => `${w.nameBg} на ${w.semiMajorAxisAU} AU.`,
  },
  {
    question: 'Коя планета има най-малък диаметър?',
    getValue: (p) => p.radiusKm,
    mode: 'min',
    explanation: (w) => `${w.nameBg} — само ${fmtNum(Math.round(w.radiusKm * 2))} км.`,
  },
  {
    question: 'Коя планета има най-кратка година?',
    getValue: (p) => p.orbitalPeriodDays,
    mode: 'min',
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
    sourceObject: correct.name,
    sourceLabel: correct.nameBg,
    sourceType: 'planet',
    context: `Изследваш ${viewed.nameBg}.`,
    question: tmpl.question,
    options: all.map((p, i) => ({ label: String.fromCharCode(65 + i), text: p.nameBg })),
    correctIndex: all.indexOf(correct),
    explanation: tmpl.explanation(correct),
  };
}

function genPlanetFact(viewed: ViewedObject): QuizQuestion | null {
  const planet = PLANETS.find((p) => p.name === viewed.id || p.nameBg === viewed.nameBg);
  if (!planet || planet.info.facts.length === 0) return null;
  const fact = planet.info.facts[Math.floor(Math.random() * planet.info.facts.length)];
  const wrong = pickRandom(
    PLANETS.filter((p) => p.name !== planet.name),
    3,
  );
  const { options, correctIndex } = makeOptions(planet.nameBg, wrong.map((p) => p.nameBg));
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: 'planet',
    context: `"${fact}"`,
    question: 'За коя планета е този факт?',
    options,
    correctIndex,
    explanation: `${planet.nameBg} — ${planet.info.type}, на ${planet.info.distanceFromSun} от Слънцето.`,
  };
}

function genPlanetProperty(viewed: ViewedObject): QuizQuestion | null {
  const planet = PLANETS.find((p) => p.name === viewed.id || p.nameBg === viewed.nameBg);
  if (!planet) return null;

  const templates = [
    {
      q: `Какъв тип планета е ${planet.nameBg}?`,
      correct: planet.info.type,
      wrong: ['Газов гигант', 'Скалиста планета', 'Ледeн гигант', 'Планета джудже'].filter(
        (t) => t !== planet.info.type,
      ),
      expl: `${planet.nameBg} е ${planet.info.type}.`,
    },
    {
      q: `Колко луни има ${planet.nameBg}?`,
      correct: String(planet.info.moons),
      wrong: shuffled(
        ['0', '1', '2', '27', '83', '146'].filter((n) => n !== String(planet.info.moons)),
      ).slice(0, 3),
      expl: `${planet.nameBg} има ${planet.info.moons} известни луни.`,
    },
    {
      q: `Колко дълъг е денят на ${planet.nameBg}?`,
      correct: planet.info.dayLength,
      wrong: pickRandom(
        PLANETS.filter((p) => p.name !== planet.name).map((p) => p.info.dayLength),
        3,
      ),
      expl: `Денят на ${planet.nameBg} е ${planet.info.dayLength}.`,
    },
    {
      q: `Каква е температурата на ${planet.nameBg}?`,
      correct: planet.info.temperature,
      wrong: pickRandom(
        PLANETS.filter((p) => p.name !== planet.name).map((p) => p.info.temperature),
        3,
      ),
      expl: `Температурата на ${planet.nameBg} е ${planet.info.temperature}.`,
    },
  ];

  const tmpl = templates[Math.floor(Math.random() * templates.length)];
  const { options, correctIndex } = makeOptions(tmpl.correct, tmpl.wrong);
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: 'planet',
    context: `Изследваш ${planet.nameBg}.`,
    question: tmpl.q,
    options,
    correctIndex,
    explanation: tmpl.expl,
  };
}

// ─── STAR SYSTEM questions (from starSystems.ts) ────────────────

function findSystem(viewed: ViewedObject): StarSystem | null {
  if (STAR_SYSTEMS[viewed.id]) return STAR_SYSTEMS[viewed.id];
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
      [
        `${(sys.distanceLy * 2.3).toFixed(1)} св.г.`,
        `${(sys.distanceLy * 0.3).toFixed(1)} св.г.`,
        `${(sys.distanceLy * 5.1).toFixed(1)} св.г.`,
      ],
    );
    return {
      sourceObject: viewed.id,
      sourceLabel: viewed.nameBg,
      sourceType: viewed.type,
      context: `Посещаваш системата ${sys.nameBg}.`,
      question: `На колко светлинни години от нас е ${sys.nameBg}?`,
      options,
      correctIndex,
      explanation: `${sys.nameBg} е на ${sys.distanceLy.toFixed(1)} светлинни години от Слънчевата система.`,
    };
  });

  // Number of planets
  if (sys.planets.length > 0) {
    templates.push(() => {
      const { options, correctIndex } = makeOptions(
        String(sys.planets.length),
        shuffled(
          ['1', '2', '3', '4', '5', '7', '8'].filter((n) => n !== String(sys.planets.length)),
        ).slice(0, 3),
      );
      return {
        sourceObject: viewed.id,
        sourceLabel: viewed.nameBg,
        sourceType: viewed.type,
        context: `Разглеждаш ${sys.nameBg}.`,
        question: `Колко известни планети има системата ${sys.nameBg}?`,
        options,
        correctIndex,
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
        shuffled(
          ['G2V', 'M5.5V', 'K1V', 'A1V', 'B8Ia', 'F5III', 'M8V'].filter(
            (t) => t !== star.type,
          ),
        ).slice(0, 3),
      );
      return {
        sourceObject: viewed.id,
        sourceLabel: viewed.nameBg,
        sourceType: viewed.type,
        context: `Звездата ${star.nameBg} е главната звезда в ${sys.nameBg}.`,
        question: `Какъв е спектралният клас на ${star.nameBg}?`,
        options,
        correctIndex,
        explanation: `${star.nameBg} е от клас ${star.type} с температура ${fmtNum(star.temperature)} K.`,
      };
    });

    // Star temperature
    templates.push(() => {
      const { options, correctIndex } = makeOptions(
        `${fmtNum(star.temperature)} K`,
        [
          `${fmtNum(Math.round(star.temperature * 1.5))} K`,
          `${fmtNum(Math.round(star.temperature * 0.5))} K`,
          `${fmtNum(Math.round(star.temperature * 2.2))} K`,
        ],
      );
      return {
        sourceObject: viewed.id,
        sourceLabel: viewed.nameBg,
        sourceType: viewed.type,
        context: `${star.nameBg} е главната звезда в ${sys.nameBg}.`,
        question: `Каква е температурата на ${star.nameBg}?`,
        options,
        correctIndex,
        explanation: `${star.nameBg} има повърхностна температура ${fmtNum(star.temperature)} K (${kelvinToCelsius(star.temperature)}).`,
      };
    });

    // Number of stars in system
    if (sys.stars.length > 1) {
      templates.push(() => {
        const { options, correctIndex } = makeOptions(
          String(sys.stars.length),
          shuffled(
            ['1', '2', '3', '4', '5'].filter((n) => n !== String(sys.stars.length)),
          ).slice(0, 3),
        );
        return {
          sourceObject: viewed.id,
          sourceLabel: viewed.nameBg,
          sourceType: viewed.type,
          context: `${sys.nameBg} не е като нашата Слънчева система.`,
          question: `Колко звезди има в системата ${sys.nameBg}?`,
          options,
          correctIndex,
          explanation: `${sys.nameBg} е система с ${sys.stars.length} звезди: ${sys.stars.map((s) => s.nameBg).join(', ')}.`,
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

function genExoplanetMass(
  viewed: ViewedObject,
  exo: Exoplanet,
  sys: StarSystem,
): QuizQuestion {
  const massStr =
    exo.mass < 10 ? `${exo.mass.toFixed(1)} × Земята` : `${Math.round(exo.mass)} × Земята`;
  const type = exo.mass < 2 ? 'земеподобна' : exo.mass < 10 ? 'суперземя' : 'газов гигант';
  const { options, correctIndex } = makeOptions(
    type,
    shuffled(['земеподобна', 'суперземя', 'газов гигант', 'мини-Нептун'].filter((t) => t !== type)).slice(0, 3),
  );
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: viewed.type,
    context: `${exo.nameBg} в ${sys.nameBg} има маса ${massStr}.`,
    question: `Какъв тип планета е ${exo.nameBg}?`,
    options,
    correctIndex,
    explanation: `С маса ${massStr}, ${exo.nameBg} е класифицирана като ${type}.`,
  };
}

function genExoplanetOrbit(
  viewed: ViewedObject,
  exo: Exoplanet,
  sys: StarSystem,
): QuizQuestion {
  const periodStr =
    exo.orbitPeriod < 1
      ? `${Math.round(exo.orbitPeriod * 24)} часа`
      : exo.orbitPeriod < 365
        ? `${exo.orbitPeriod.toFixed(1)} дни`
        : `${(exo.orbitPeriod / 365).toFixed(1)} години`;
  const { options, correctIndex } = makeOptions(periodStr, [
    `${(exo.orbitPeriod * 3.2).toFixed(1)} дни`,
    `${(exo.orbitPeriod * 0.2).toFixed(1)} дни`,
    `${(exo.orbitPeriod * 7).toFixed(1)} дни`,
  ]);
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: viewed.type,
    context: `${exo.nameBg} обикаля на ${exo.orbitRadius.toFixed(3)} AU от звездата в ${sys.nameBg}.`,
    question: `Колко е дълга годината на ${exo.nameBg}?`,
    options,
    correctIndex,
    explanation: `${exo.nameBg} завършва една орбита за ${periodStr}, на ${exo.orbitRadius.toFixed(3)} AU от звездата си.`,
  };
}

function genExoplanetHabitable(
  viewed: ViewedObject,
  exo: Exoplanet,
  sys: StarSystem,
): QuizQuestion {
  const { options, correctIndex } = makeOptions('Да, в обитаемата зона е', [
    'Не, твърде близо до звездата',
    'Не, твърде далеч',
    'Няма достатъчно данни',
  ]);
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: viewed.type,
    context: `${exo.nameBg} обикаля на ${exo.orbitRadius.toFixed(3)} AU от ${sys.stars[0]?.nameBg ?? sys.nameBg}.`,
    question: `${exo.nameBg} в обитаемата зона ли е?`,
    options,
    correctIndex,
    explanation: `Да. ${exo.nameBg} е в зоната където температурата позволява течна вода. Това не означава, че има живот, но условията го допускат.`,
  };
}

// ─── CONSTELLATION questions (from educational-content.json) ────

/** Extract first sentence (up to ~120 chars) from an intro for quiz context */
function extractExcerpt(text: string, maxLen = 120): string {
  // Take first sentence or first maxLen chars
  const sentenceEnd = text.indexOf('. ');
  if (sentenceEnd > 0 && sentenceEnd < maxLen) {
    return text.slice(0, sentenceEnd + 1);
  }
  if (text.length <= maxLen) return text;
  // Cut at last space before maxLen
  const cut = text.lastIndexOf(' ', maxLen);
  return `${text.slice(0, cut > 0 ? cut : maxLen)}…`;
}

/** Get 3 random constellation BG names as distractors (excluding one) */
function constellationDistractors(excludeId: string): string[] {
  const all = getByType('constellation');
  const others = all.filter((e) => e.id !== excludeId && e.bg.length > 0);
  return pickRandom(others, 3).map((e) => e.bg);
}

function genConstellationIntro(viewed: ViewedObject): QuizQuestion | null {
  if (!educationalCache) return null;
  const entry = educationalCache.constellations[viewed.id];
  if (!entry?.intro || entry.intro.length < 50) return null;

  const excerpt = extractExcerpt(entry.intro);
  const wrong = constellationDistractors(viewed.id);
  const { options, correctIndex } = makeOptions(viewed.nameBg, wrong);

  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: 'constellation',
    context: `„${excerpt}"`,
    question: 'За кое съзвездие е тази информация?',
    options,
    correctIndex,
    explanation: `Това описва съзвездие ${viewed.nameBg}.`,
  };
}

function genConstellationObservation(viewed: ViewedObject): QuizQuestion | null {
  if (!educationalCache) return null;
  const entry = educationalCache.constellations[viewed.id];
  if (!entry?.observation || entry.observation.length < 50) return null;

  const excerpt = extractExcerpt(entry.observation, 150);
  const wrong = constellationDistractors(viewed.id);
  const { options, correctIndex } = makeOptions(viewed.nameBg, wrong);

  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: 'constellation',
    context: `„${excerpt}"`,
    question: 'В кое съзвездие може да се наблюдава това?',
    options,
    correctIndex,
    explanation: `Тези обекти се намират в съзвездие ${viewed.nameBg}.`,
  };
}

function genConstellationMythology(viewed: ViewedObject): QuizQuestion | null {
  if (!educationalCache) return null;
  const entry = educationalCache.constellations[viewed.id];
  if (!entry?.mythology || entry.mythology.length < 50) return null;

  const excerpt = extractExcerpt(entry.mythology, 150);
  const wrong = constellationDistractors(viewed.id);
  const { options, correctIndex } = makeOptions(viewed.nameBg, wrong);

  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: 'constellation',
    context: `„${excerpt}"`,
    question: 'За кое съзвездие е тази легенда?',
    options,
    correctIndex,
    explanation: `Този мит е свързан със съзвездие ${viewed.nameBg}.`,
  };
}

// ─── SYSTEM FACTS questions (from system-facts.json) ────────────

function genSystemFact(viewed: ViewedObject): QuizQuestion | null {
  if (!systemFactsCache) return null;
  const facts = systemFactsCache[viewed.id];
  if (!facts?.facts?.length) return null;

  const fact = facts.facts[Math.floor(Math.random() * facts.facts.length)];
  const otherIds = Object.keys(systemFactsCache).filter((id) => id !== viewed.id);
  const wrongNames = pickRandom(otherIds, 3).map((id) => {
    const sys = STAR_SYSTEMS[id];
    return sys?.nameBg ?? id;
  });
  const { options, correctIndex } = makeOptions(viewed.nameBg, wrongNames);
  return {
    sourceObject: viewed.id,
    sourceLabel: viewed.nameBg,
    sourceType: viewed.type,
    context: `"${fact}"`,
    question: 'За коя звездна система е този факт?',
    options,
    correctIndex,
    explanation: `Този факт описва ${viewed.nameBg}.`,
  };
}

// ─── SUN questions ──────────────────────────────────────────────

function genSunPropertyQ(viewed: ViewedObject): QuizQuestion | null {
  if (viewed.id !== 'Sun') return null;

  const templates: (() => QuizQuestion)[] = [
    () => {
      const { options, correctIndex } = makeOptions(
        SUN_DATA.info.type,
        ['Червен гигант', 'Бял джудже', 'Неутронна звезда', 'Червено джудже'].filter(
          (t) => t !== SUN_DATA.info.type,
        ),
      );
      return {
        sourceObject: 'Sun',
        sourceLabel: 'Слънце',
        sourceType: 'star' as const,
        context: 'Слънцето е звездата в центъра на нашата система.',
        question: 'Какъв тип звезда е Слънцето?',
        options,
        correctIndex,
        explanation: `Слънцето е ${SUN_DATA.info.type}.`,
      };
    },
    () => {
      const { options, correctIndex } = makeOptions(
        SUN_DATA.info.temperature,
        pickRandom(
          PLANETS.map((p) => p.info.temperature),
          3,
        ),
      );
      return {
        sourceObject: 'Sun',
        sourceLabel: 'Слънце',
        sourceType: 'star' as const,
        context: `Слънцето е ${SUN_DATA.info.type}.`,
        question: 'Каква е температурата на повърхността на Слънцето?',
        options,
        correctIndex,
        explanation: `Повърхностната температура на Слънцето е ${SUN_DATA.info.temperature}.`,
      };
    },
  ];

  // Fact-based questions from SUN_DATA.info.facts
  for (const fact of SUN_DATA.info.facts) {
    templates.push(() => {
      const wrong = pickRandom(
        PLANETS.filter((p) => p.info.facts.length > 0).map((p) => p.nameBg),
        3,
      );
      const { options, correctIndex } = makeOptions('Слънце', wrong);
      return {
        sourceObject: 'Sun',
        sourceLabel: 'Слънце',
        sourceType: 'star' as const,
        context: `"${fact}"`,
        question: 'За кой обект е този факт?',
        options,
        correctIndex,
        explanation: 'Този факт описва Слънцето.',
      };
    });
  }

  const gen = templates[Math.floor(Math.random() * templates.length)];
  return gen();
}

// ─── Main generator ─────────────────────────────────────────────

export function generateQuestion(quizzableObjects: ViewedObject[]): QuizQuestion | null {
  if (quizzableObjects.length === 0) return null;

  const candidates = shuffled(quizzableObjects);

  for (const viewed of candidates) {
    const q = generateQuestionForObject(viewed);
    if (q) return q;
  }
  return null;
}

/** Generate a batch of unique questions (different question text per entry) */
export function generateQuizBatch(
  quizzableObjects: ViewedObject[],
  count: number,
): QuizQuestion[] {
  if (quizzableObjects.length === 0) return [];

  const batch: QuizQuestion[] = [];
  const usedQuestions = new Set<string>();
  const candidates = shuffled(quizzableObjects);

  // Try each object, generate unique questions
  for (const viewed of candidates) {
    if (batch.length >= count) break;
    // Try multiple times per object to get a unique question
    for (let attempt = 0; attempt < 5; attempt++) {
      const q = generateQuestionForObject(viewed);
      if (q && !usedQuestions.has(q.question)) {
        usedQuestions.add(q.question);
        batch.push(q);
        break;
      }
    }
  }

  return batch;
}

function generateQuestionForObject(viewed: ViewedObject): QuizQuestion | null {
  const generators: (() => QuizQuestion | null)[] = [];

  switch (viewed.type) {
    case 'planet':
      generators.push(
        () => genPlanetComparison(viewed),
        () => genPlanetFact(viewed),
        () => genPlanetProperty(viewed),
      );
      break;

    case 'star':
      if (viewed.id === 'Sun') {
        generators.push(() => genSunPropertyQ(viewed));
      } else {
        generators.push(() => genStarSystemSpecific(viewed));
      }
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

    case 'constellation':
      generators.push(
        () => genConstellationIntro(viewed),
        () => genConstellationObservation(viewed),
        () => genConstellationMythology(viewed),
      );
      break;

    default:
      break;
  }

  const order = shuffled(generators);
  for (const gen of order) {
    const q = gen();
    if (q) return q;
  }

  return null;
}
