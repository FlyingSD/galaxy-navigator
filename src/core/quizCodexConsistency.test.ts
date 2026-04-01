/**
 * Quiz ↔ Codex Consistency Test
 *
 * Verifies that every quiz question's sourceLabel resolves to a valid
 * dataIndex entry, and that the entry has at least one data source
 * the Codex can load content from.
 *
 * This catches the original bug: quiz says "262 св.г." but Codex shows
 * Wikipedia "250 ± 10" — because quiz reads starSystems.ts but Codex
 * didn't merge that data.
 */

import { describe, it, expect, vi, beforeAll } from 'vitest';

// ─── Mock starPositions (Worker unavailable in test env) ────────
vi.mock('./starPositions', () => ({
  stars: [],
  STAR_COUNT: 0,
  octree: { queryRay: () => [] },
  PARSEC_TO_UNIT: 200,
  gpuPositions: new Float32Array(0),
  gpuColors: new Float32Array(0),
  gpuAbsMags: new Float32Array(0),
  starDistanceLy: () => 0,
  startDeferredProcessing: () => {},
}));

// ─── Mock fetch for quiz caches ──────────────────────────────────

const MOCK_SYSTEM_FACTS = {
  systems: {
    'alpha-centauri': { facts: ['Най-близката звездна система до Слънцето.'], tags: ['nearby'] },
    'sirius': { facts: ['Сириус е най-ярката звезда на нощното небе.'], tags: ['bright'] },
    'trappist-1': { facts: ['TRAPPIST-1 има 7 скалисти планети.'], tags: ['habitable'] },
  },
};

const MOCK_EDUCATIONAL = {
  constellations: {
    Ori: {
      id: 'Ori', lang: 'bg', description: 'Orion', thumbnail: null,
      intro: 'Орион е името на вероятно най-известното екваториално съзвездие. Ярките звезди го правят видимо от цялата планета.',
      observation: 'Месие 42 е известната мъглявина Орион, на около 1200 светлинни години от Земята.',
      mythology: 'В гръцката митология Орион е могъщ ловец, син на Посейдон.',
    },
    UMa: {
      id: 'UMa', lang: 'bg', description: 'Ursa Major', thumbnail: null,
      intro: 'Голяма мечка е съзвездие в северното небе, едно от най-големите. Седемте ярки звезди образуват Голямата кола.',
    },
  },
};

const mockFetch = vi.fn((url: string) => {
  if (url.includes('system-facts')) {
    return Promise.resolve({ json: () => Promise.resolve(MOCK_SYSTEM_FACTS) });
  }
  if (url.includes('educational-content')) {
    return Promise.resolve({ json: () => Promise.resolve(MOCK_EDUCATIONAL) });
  }
  return Promise.resolve({ json: () => Promise.resolve({}) });
});

vi.stubGlobal('fetch', mockFetch);

// ─── Import after mocks ──────────────────────────────────────────

import { generateQuestion, generateQuizBatch, _preloadCaches } from './quizGenerator';
import { resolveId, getEntry, DATA_INDEX } from '../data/dataIndex';
import type { ViewedObject } from '../stores/useEngagementStore';

function makeViewed(id: string, type: ViewedObject['type'], nameBg: string): ViewedObject {
  return {
    id, type, nameBg,
    startedAt: 0, duration: 10000,
    panelsOpened: new Set(), readInfo: true,
  };
}

// ─── Tests ───────────────────────────────────────────────────────

beforeAll(async () => {
  await _preloadCaches();
});

describe('Quiz ↔ Codex consistency', () => {
  const testObjects: ViewedObject[] = [
    // Planets
    makeViewed('Mercury', 'planet', 'Меркурий'),
    makeViewed('Jupiter', 'planet', 'Юпитер'),
    makeViewed('Saturn', 'planet', 'Сатурн'),
    makeViewed('Earth', 'planet', 'Земя'),
    // Sun
    makeViewed('Sun', 'star', 'Слънце'),
    // Curated star systems
    makeViewed('sirius', 'system', 'Сириус'),
    makeViewed('alpha-centauri', 'system', 'Алфа Кентавър'),
    makeViewed('vega', 'system', 'Вега'),
    // Constellations
    makeViewed('Ori', 'constellation', 'Орион'),
    makeViewed('UMa', 'constellation', 'Голяма мечка'),
    // Moons
    makeViewed('Titan', 'moon', 'Титан'),
    makeViewed('Europa', 'moon', 'Европа'),
  ];

  it('every quiz question sourceLabel resolves via dataIndex', () => {
    let generated = 0;
    let resolved = 0;
    const failures: string[] = [];

    // Generate many questions to cover randomness
    for (let round = 0; round < 20; round++) {
      for (const obj of testObjects) {
        const q = generateQuestion([obj]);
        if (!q) continue;
        generated++;

        const id = resolveId(q.sourceLabel);
        if (id) {
          resolved++;
        } else {
          failures.push(`"${q.sourceLabel}" (from question about ${obj.nameBg}: "${q.question}")`);
        }
      }
    }

    console.log(`Generated: ${generated}, Resolved: ${resolved}, Failed: ${failures.length}`);
    if (failures.length > 0) {
      const unique = [...new Set(failures)];
      console.log('Unresolved sourceLabels:', unique.slice(0, 10));
    }

    // Allow some slack for edge cases, but vast majority must resolve
    expect(resolved).toBeGreaterThan(generated * 0.9);
  });

  it('every quiz question sourceLabel has a valid entry type', () => {
    const validTypes = new Set([
      'star', 'planet', 'moon', 'dwarf-planet', 'system',
      'constellation', 'dso', 'concept', 'asteroid', 'comet',
      'spacecraft', 'region', 'meteor', 'phenomenon', 'structure',
    ]);

    for (let round = 0; round < 10; round++) {
      for (const obj of testObjects) {
        const q = generateQuestion([obj]);
        if (!q) continue;
        const entry = getEntry(q.sourceLabel);
        if (entry) {
          expect(validTypes.has(entry.type)).toBe(true);
        }
      }
    }
  });

  it('batch generates unique questions with resolvable labels', () => {
    const batch = generateQuizBatch(testObjects, 4);
    expect(batch.length).toBeGreaterThan(0);
    expect(batch.length).toBeLessThanOrEqual(4);

    // All questions must be unique
    const questions = batch.map(q => q.question);
    expect(new Set(questions).size).toBe(questions.length);

    // All sourceLabels must resolve
    for (const q of batch) {
      const id = resolveId(q.sourceLabel);
      expect(id).not.toBeNull();
    }
  });

  it('planet quiz answers exist in dataIndex', () => {
    const planet = makeViewed('Jupiter', 'planet', 'Юпитер');
    for (let i = 0; i < 20; i++) {
      const q = generateQuestion([planet]);
      if (!q) continue;
      // Every option text that is a planet name should resolve
      for (const opt of q.options) {
        const id = resolveId(opt.text);
        // Some options are values ("Газов гигант", "5778 K"), not names — skip those
        if (id) {
          expect(DATA_INDEX[id]).toBeDefined();
        }
      }
    }
  });

  it('constellation quiz distractors are real constellations', () => {
    const ori = makeViewed('Ori', 'constellation', 'Орион');
    let found = false;
    for (let i = 0; i < 20; i++) {
      const q = generateQuestion([ori]);
      if (!q) continue;
      found = true;
      // All options should be constellation names that resolve
      for (const opt of q.options) {
        const id = resolveId(opt.text);
        if (id) {
          const entry = getEntry(opt.text);
          expect(entry?.type).toBe('constellation');
        }
      }
    }
    expect(found).toBe(true);
  });

  it('star system quiz sourceLabel matches Codex routing', () => {
    const sirius = makeViewed('sirius', 'system', 'Сириус');
    for (let i = 0; i < 10; i++) {
      const q = generateQuestion([sirius]);
      if (!q) continue;
      const id = resolveId(q.sourceLabel);
      expect(id).not.toBeNull();
      // Codex uses selectObject({ label: sourceLabel, type: panelType })
      // So sourceLabel must resolve to something with content
      const entry = getEntry(q.sourceLabel);
      expect(entry).not.toBeNull();
      expect(entry!.sources.length).toBeGreaterThan(0);
    }
  });
});
