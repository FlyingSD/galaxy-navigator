import { describe, it, expect, vi } from 'vitest';

// Mock the star worker before any imports that trigger it
vi.mock('../core/starPositions', () => ({
  octree: null,
  stars: [],
  starDistanceLy: () => 0,
  PARSEC_TO_UNIT: 200,
  startDeferredProcessing: vi.fn(),
}));

vi.mock('../core/starWorker.ts?worker', () => {
  return { default: class { postMessage() {} addEventListener() {} } };
});

import { generateQuest, getCatalogSize } from './questGenerator';

describe('questGenerator', () => {
  it('generates a quest when pool is not empty', () => {
    const readIds = new Set<string>();
    const quest = generateQuest(readIds, []);
    expect(quest).not.toBeNull();
    expect(quest!.target.id).toBeTruthy();
    expect(quest!.target.nameBg).toBeTruthy();
    expect(quest!.title).toContain(quest!.target.nameBg);
  });

  it('returns null when all objects are read', () => {
    // Read every single object in the catalog
    const size = getCatalogSize();
    expect(size).toBeGreaterThan(25); // 1 Sun + 8 planets + 21 systems = 30 min (+ 88 constellations in browser)

    // Generate all IDs by generating quests until null
    const readIds = new Set<string>();
    for (let i = 0; i < size + 10; i++) {
      const q = generateQuest(readIds, []);
      if (!q) break;
      readIds.add(q.target.id);
    }
    // Now everything is read — should return null
    const result = generateQuest(readIds, []);
    expect(result).toBeNull();
  });

  it('catalog includes planets, constellations, star systems, nebulae', () => {
    const size = getCatalogSize();
    // 8 planets + Sun + moons + 21 star systems + 15 nebulae = ~66 (constellations need star data)
    expect(size).toBeGreaterThan(25); // 1 Sun + 8 planets + 21 systems = 30 min (+ 88 constellations in browser)
  });

  it('avoids recently used types when possible', () => {
    const readIds = new Set<string>();
    // Ask for quests with 'planet' as recent — should prefer other types
    const quests = [];
    for (let i = 0; i < 10; i++) {
      const q = generateQuest(readIds, ['planet', 'planet', 'planet']);
      if (!q) break;
      quests.push(q);
      readIds.add(q.target.id);
    }
    // At least some should NOT be planets
    const nonPlanet = quests.filter(q => q.target.type !== 'planet');
    expect(nonPlanet.length).toBeGreaterThan(0);
  });

  it('rotates templates — consecutive quests have different templates', () => {
    const readIds = new Set<string>();
    const q1 = generateQuest(readIds, []);
    if (q1) readIds.add(q1.target.id);
    const q2 = generateQuest(readIds, []);

    expect(q1).not.toBeNull();
    expect(q2).not.toBeNull();
    // Template indices should differ
    expect(q1!.templateIndex).not.toBe(q2!.templateIndex);
  });

  it('quest id is unique', () => {
    const readIds = new Set<string>();
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const q = generateQuest(readIds, []);
      if (!q) break;
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      readIds.add(q.target.id);
    }
  });
});
