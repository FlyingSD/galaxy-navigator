import { describe, it, expect, vi } from 'vitest';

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

import { generateQuestion } from './quizGenerator';
import type { ViewedObject } from '../stores/useEngagementStore';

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

  it('generates questions for stars', () => {
    for (const s of stars) {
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

  // ─── Constellations ───────────────────────────────────────────

  const constellations = [
    makeViewed('Ori', 'constellation', 'Орион'),
    makeViewed('UMa', 'constellation', 'Голяма мечка'),
    makeViewed('Cas', 'constellation', 'Касиопея'),
  ];

  it('generates questions for constellations', () => {
    for (const c of constellations) {
      const results: string[] = [];
      for (let i = 0; i < 10; i++) {
        const q = generateQuestion([c]);
        expect(q).not.toBeNull();
        if (q) results.push(`[${q.sourceObject}] ${q.context.slice(0, 50)}... → ${q.question}`);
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
    makeViewed('trappist-1', 'system', 'TRAPPIST-1'),
    makeViewed('kepler-442', 'system', 'Kepler-442'),
  ];

  it('generates questions for star systems', () => {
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
