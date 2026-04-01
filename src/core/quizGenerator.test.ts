import { describe, it, expect, vi, beforeAll } from 'vitest';

// Mock data for fetch-loaded caches
const MOCK_SYSTEM_FACTS = {
  systems: {
    'trappist-1': { facts: ['TRAPPIST-1 има 7 скалисти планети в обитаемата зона.'], tags: ['habitable'] },
    'kepler-442': { facts: ['Kepler-442 b е една от най-земеподобните екзопланети.'], tags: ['habitable'] },
    'proxima-centauri': { facts: ['Проксима Центаври е най-близката звезда до Слънцето.'], tags: ['nearby'] },
    'ross-128': { facts: ['Ross 128 b е една от най-близките земеподобни екзопланети.'], tags: ['nearby'] },
    'tau-ceti': { facts: ['Тау Кита е слънцеподобна звезда на 12 светлинни години.'], tags: ['solar-type'] },
  },
};

const MOCK_EDUCATIONAL = {
  constellations: {
    Ori: {
      id: 'Ori', lang: 'bg', description: 'Orion constellation',
      thumbnail: null,
      intro: 'Орион е името на вероятно най-известното екваториално съзвездие. Ярките звезди и близостта до небесния екватор го правят видимо на по-голямата част от планетата Земя.',
      observation: 'Месие 42 е известната мъглявина Орион, близък и масивен регион на образуване на звезди, на около 1200 светлинни години от Земята.',
      mythology: 'В гръцката митология Орион е могъщ ловец, син на Посейдон. Според легендата той се хвали, че може да убие всяко животно на Земята.',
    },
    UMa: {
      id: 'UMa', lang: 'bg', description: 'Ursa Major',
      thumbnail: null,
      intro: 'Голяма мечка е съзвездие в северното небе, едно от най-големите и разпознаваемите. Седемте най-ярки звезди образуват астеризма Голямата кола.',
    },
    Cas: {
      id: 'Cas', lang: 'bg', description: 'Cassiopeia',
      thumbnail: null,
      intro: 'Касиопея е лесно разпознаваемо съзвездие с форма на буквата W, разположено в Млечния път. Видимо е целогодишно от Северното полукълбо.',
    },
    Leo: {
      id: 'Leo', lang: 'bg', description: 'Leo',
      thumbnail: null,
      intro: 'Лъв е зодиакално съзвездие, видимо от двете полукълба. Най-ярката му звезда е Регулус, която се намира близо до еклиптиката.',
    },
    Cyg: {
      id: 'Cyg', lang: 'bg', description: 'Cygnus',
      thumbnail: null,
      intro: 'Лебед е голямо съзвездие в северното небе, чиято най-ярка звезда Денеб е част от Лятната триъгълница заедно с Вега и Алтаир.',
    },
  },
};

// Mock fetch before module import
const mockFetch = vi.fn((url: string) => {
  if (url.includes('system-facts')) {
    return Promise.resolve({ json: () => Promise.resolve(MOCK_SYSTEM_FACTS) });
  }
  if (url.includes('educational-content')) {
    return Promise.resolve({ json: () => Promise.resolve(MOCK_EDUCATIONAL) });
  }
  return Promise.reject(new Error(`Unmocked fetch: ${url}`));
});
vi.stubGlobal('fetch', mockFetch);

// Mock the star worker before any imports that trigger it
vi.mock('../core/starPositions', () => ({
  octree: null,
  starDistanceLy: () => 0,
  PARSEC_TO_UNIT: 200,
  startDeferredProcessing: vi.fn(),
}));

vi.mock('../core/starWorker.ts?worker', () => {
  return { default: class { postMessage() {} addEventListener() {} } };
});

import { generateQuestion, _preloadCaches } from './quizGenerator';
import type { ViewedObject } from '../stores/useEngagementStore';

// Ensure caches are loaded with mocked fetch
beforeAll(async () => {
  await _preloadCaches();
});

function makeViewed(id: string, type: ViewedObject['type'], nameBg: string): ViewedObject {
  return {
    id,
    type,
    nameBg,
    startedAt: 0,
    duration: 10_000,
    panelsOpened: new Set(),
    readInfo: true,
  };
}

describe('quizGenerator', () => {
  // ─── Planets ──────────────────────────────────────────────────

  const planets = [
    makeViewed('Mercury', 'planet', 'Меркурий'),
    makeViewed('Venus', 'planet', 'Венера'),
    makeViewed('Mars', 'planet', 'Марс'),
    makeViewed('Jupiter', 'planet', 'Юпитер'),
    makeViewed('Saturn', 'planet', 'Сатурн'),
    makeViewed('Neptune', 'planet', 'Нептун'),
  ];

  it('generates questions for each planet', () => {
    for (const p of planets) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([p]);
        expect(q).not.toBeNull();
        if (q) results.push(`[${q.sourceObject}] ${q.question}`);
      }
      console.log(`\n─── ${p.nameBg} (${p.id}) ───`);
      // Deduplicate for readability
      const unique = [...new Set(results)];
      unique.forEach(r => console.log(`  ${r}`));
      console.log(`  (${unique.length} unique from 10 attempts)`);
    }
  });

  // ─── Stars ────────────────────────────────────────────────────

  const stars = [
    makeViewed('Sun', 'star', 'Слънце'),
    makeViewed('Sirius', 'star', 'Сириус'),
    makeViewed('Betelgeuse', 'star', 'Бетелгейзе'),
    makeViewed('Vega', 'star', 'Вега'),
    makeViewed('Polaris', 'star', 'Полярна звезда'),
  ];

  // Stars in curated STAR_SYSTEMS generate questions; others return null
  const curatedStars = stars.filter(s => s.id === 'Sun' || ['Sirius', 'Betelgeuse', 'Vega'].includes(s.id));
  const uncuratedStars = stars.filter(s => !curatedStars.includes(s));

  it('generates questions for curated stars', () => {
    for (const s of curatedStars) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([s]);
        expect(q).not.toBeNull();
        if (q) results.push(`[${q.sourceObject}] ${q.context.slice(0, 50)}... → ${q.question}`);
      }
      console.log(`\n─── ${s.nameBg} (${s.id}) ───`);
      const unique = [...new Set(results)];
      unique.forEach(r => console.log(`  ${r}`));
      console.log(`  (${unique.length} unique from 10 attempts)`);
    }
  });

  it('returns null for uncurated stars (Phase 2 will add dataIndex coverage)', () => {
    for (const s of uncuratedStars) {
      const q = generateQuestion([s]);
      expect(q).toBeNull();
    }
  });

  // ─── Constellations ───────────────────────────────────────────

  const constellations = [
    makeViewed('Ori', 'constellation', 'Орион'),
    makeViewed('UMa', 'constellation', 'Голяма мечка'),
    makeViewed('Cas', 'constellation', 'Касиопея'),
  ];

  it('generates questions for constellations (from educational-content intro)', () => {
    for (const c of constellations) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([c]);
        expect(q).not.toBeNull();
        if (q) results.push(`[${q.sourceObject}] ${q.question}`);
      }
      console.log(`\n─── ${c.nameBg} (${c.id}) ───`);
      const unique = [...new Set(results)];
      unique.forEach(r => console.log(`  ${r}`));
      console.log(`  (${unique.length} unique from 10 attempts)`);
    }
  });

  // ─── Star Systems (exoplanets) ────────────────────────────────

  const systems = [
    makeViewed('alpha-centauri', 'system', 'Алфа Центаври'),
    makeViewed('sirius', 'system', 'Сириус'),
    makeViewed('trappist-1', 'system', 'TRAPPIST-1'),
    makeViewed('kepler-442', 'system', 'Kepler-442'),
  ];

  it('generates questions for star systems (curated + uncurated via system-facts)', () => {
    for (const s of systems) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([s]);
        expect(q).not.toBeNull();
        if (q) results.push(`[${q.sourceObject}] ${q.context.slice(0, 50)}... → ${q.question}`);
      }
      console.log(`\n─── ${s.nameBg} (${s.id}) ───`);
      const unique = [...new Set(results)];
      unique.forEach(r => console.log(`  ${r}`));
      console.log(`  (${unique.length} unique from 10 attempts)`);
    }
  });

  // ─── Mixed pool (realistic scenario) ─────────────────────────

  it('generates diverse questions from mixed pool', () => {
    const mixed = [
      makeViewed('Jupiter', 'planet', 'Юпитер'),
      makeViewed('Saturn', 'planet', 'Сатурн'),
      makeViewed('Sirius', 'star', 'Сириус'),
      makeViewed('Ori', 'constellation', 'Орион'),
      makeViewed('trappist-1', 'system', 'TRAPPIST-1'),
    ];

    console.log('\n═══ MIXED POOL (5 objects, 20 questions) ═══');
    const typeCount: Record<string, number> = {};
    for (let i = 0; i < 20; i++) {
      const q = generateQuestion(mixed);
      expect(q).not.toBeNull();
      if (q) {
        typeCount[q.sourceType] = (typeCount[q.sourceType] ?? 0) + 1;
        const isTricky = q.question === 'Вярно ли е?';
        const tag = isTricky ? ' [MISCONCEPTION]' : '';
        console.log(`  ${i + 1}. [${q.sourceType}/${q.sourceObject}] ${q.question}${tag}`);
        console.log(`     Context: ${q.context.slice(0, 80)}`);
        console.log(`     Answer: ${q.options[q.correctIndex].text}`);
      }
    }
    console.log(`\n  Type distribution: ${JSON.stringify(typeCount)}`);
  });

  // ─── Exoplanets ────────────────────────────────────────────────

  const exoplanets = [
    makeViewed('Proxima Centauri b', 'planet', 'Proxima Centauri b'),
    makeViewed('TRAPPIST-1 d', 'planet', 'TRAPPIST-1 d'),
    makeViewed('Kepler-442 b', 'planet', 'Kepler-442 b'),
    makeViewed('51 Pegasi b', 'planet', '51 Pegasi b'),
    makeViewed('HD 209458 b', 'planet', 'HD 209458 b'),
  ];

  it('generates questions for exoplanets', () => {
    for (const e of exoplanets) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([e]);
        expect(q).not.toBeNull();
        if (q) {
          const isTricky = q.question === 'Вярно ли е?';
          const tag = isTricky ? ' [MISCONCEPTION]' : '';
          results.push(`[${q.sourceType}/${q.sourceObject}] ${q.question}${tag} | ctx: ${q.context.slice(0, 60)}`);
        }
      }
      console.log(`\n─── ${e.nameBg} (${e.id}) ───`);
      const unique = [...new Set(results)];
      unique.forEach(r => console.log(`  ${r}`));
      console.log(`  (${unique.length} unique from 10 attempts)`);
    }
  });

  // ─── Mixed with exoplanets ────────────────────────────────────

  it('generates from mixed pool including exoplanets', () => {
    const mixed = [
      makeViewed('Jupiter', 'planet', 'Юпитер'),
      makeViewed('Proxima Centauri b', 'planet', 'Proxima Centauri b'),
      makeViewed('TRAPPIST-1 d', 'planet', 'TRAPPIST-1 d'),
      makeViewed('Ori', 'constellation', 'Орион'),
      makeViewed('alpha-centauri', 'system', 'Алфа Центаври'),
    ];

    console.log('\n═══ MIXED WITH EXOPLANETS (20 questions) ═══');
    for (let i = 0; i < 20; i++) {
      const q = generateQuestion(mixed);
      expect(q).not.toBeNull();
      if (q) {
        const isTricky = q.question === 'Вярно ли е?';
        const tag = isTricky ? ' [MISCONCEPTION]' : '';
        console.log(`  ${i + 1}. [${q.sourceType}/${q.sourceObject}] ${q.question}${tag}`);
        console.log(`     Correct: ${q.options[q.correctIndex].text}`);
      }
    }
  });

  // ─── Verify answer correctness ────────────────────────────────

  it('all generated answers have valid correctIndex', () => {
    const all = [...planets, ...stars, ...constellations, ...systems];
    for (let i = 0; i < 50; i++) {
      const q = generateQuestion(all);
      expect(q).not.toBeNull();
      if (q) {
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(q.options.length);
        expect(q.options.length).toBe(4);
        expect(q.explanation.length).toBeGreaterThan(0);
      }
    }
  });
});
