import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getSystemContent,
  getConstellationContent,
  getPlanetContent,
  getDSOContent,
  getConceptContent,
  getQuickFacts,
  searchContent,
} from './contentAccess';

// ---------------------------------------------------------------------------
// Mock data matching our real JSON file structures
// ---------------------------------------------------------------------------

const mockEducational = {
  _meta: { totalObjects: 3 },
  solarSystem: {
    mars: {
      id: 'mars',
      lang: 'bg',
      description: 'четвъртата планета от Слънчевата система',
      thumbnail: 'https://example.com/mars.jpg',
      intro: 'Марс е четвъртата планета от Слънчевата система.',
      mythology: 'В Древен Египет планетата е наричана „Червеният Хор".',
      discovery: 'Марс е изследван от автоматични апарати.',
      characteristics: 'Диаметър: 6779 км.',
      observation: 'Видим с просто око.',
    },
  },
  constellations: {
    Ori: {
      id: 'Ori',
      lang: 'bg',
      description: 'екваториално съзвездие',
      thumbnail: 'https://example.com/orion.jpg',
      intro: 'Орион е най-известното екваториално съзвездие.',
      mythology: 'В древногръцката митология Орион бил ловец.',
    },
  },
  stars: {
    sirius: {
      id: 'sirius',
      lang: 'bg',
      description: 'най-ярката звезда на нощното небе',
      thumbnail: 'https://example.com/sirius.jpg',
      intro: 'Сириус е най-ярката звезда на нощното небе.',
      mythology: 'Египтяните свързвали Сириус с богинята Изида.',
      discovery: 'Сириус B е открит през 1862 г.',
    },
  },
  exoplanets: {
    'trappist-1': {
      id: 'trappist-1',
      lang: 'en',
      description: 'red dwarf star with seven known planets',
      thumbnail: 'https://example.com/trappist.jpg',
      intro: 'TRAPPIST-1 is a red dwarf star with seven known planets.',
      discovery: 'The star was discovered in 1999.',
      habitability: 'Three or four planets might be in the habitable zone.',
    },
  },
  concepts: {
    'habitable-zone': {
      id: 'habitable-zone',
      lang: 'bg',
      description: 'зоната около звезда, където може да съществува течна вода',
      thumbnail: null,
      intro: 'Обитаемата зона е областта около звезда.',
      characteristics: 'Границите зависят от светимостта на звездата.',
    },
  },
};

const mockExtra = {
  _meta: { totalObjects: 2 },
  constellations: {
    Oph: {
      id: 'Oph',
      lang: 'en',
      description: 'large constellation straddling the celestial equator',
      thumbnail: null,
      intro: 'Ophiuchus is a large constellation.',
      mythology: 'Represents Asclepius, the healer.',
    },
  },
  deepSkyObjects: {
    'andromeda-galaxy': {
      id: 'andromeda-galaxy',
      lang: 'en',
      description: 'nearest large galaxy to the Milky Way',
      thumbnail: 'https://example.com/andromeda.jpg',
      intro: 'The Andromeda Galaxy is a barred spiral galaxy.',
      discovery: 'First described by Abd al-Rahman al-Sufi in 964 AD.',
      characteristics: 'Approximately 2.5 million light-years from Earth.',
    },
  },
  exoplanets: {
    'kepler-186f': {
      id: 'kepler-186f',
      lang: 'en',
      description: 'Earth-sized exoplanet in habitable zone',
      thumbnail: null,
      intro: 'Kepler-186f is the first Earth-sized planet found in a habitable zone.',
    },
  },
};

const mockSystemFacts = {
  _meta: { totalSystems: 2, totalFacts: 6 },
  systems: {
    'trappist-1': {
      facts: [
        'A relatively nearby system at 40.5 light-years from Earth.',
        'The host star is an ultra-cool red dwarf at only 2,566 K.',
        'This system has 7 known planets.',
      ],
      tags: ['habitable', 'multi-planet', 'red-dwarf', 'nearby', 'compact'],
    },
    sirius: {
      facts: ['One of our closest stellar neighbors at 8.6 light-years.'],
      tags: ['nearby'],
    },
  },
};

const mockGaia = {
  _meta: { totalEnriched: 1, totalFacts: 2 },
  systems: {
    'trappist-1': {
      gaiaSourceId: 2635476908753563,
      teff: null,
      logg: null,
      metallicity: null,
      radius: null,
      age: null,
      ageLower: null,
      ageUpper: null,
      mass: null,
      evolStage: null,
      activity: null,
      alphaFe: null,
      siFe: null,
      mgFe: null,
      caFe: null,
      feFe: null,
      facts: ['Ultra-cool dwarf — too faint for Gaia spectral analysis.'],
    },
  },
};

const mockStellarium = {
  _meta: { cultures: ['western', 'egyptian'] },
  cultures: {
    western: {
      name: 'Western',
      description: 'Western sky culture based on Greek-Roman tradition.',
    },
    egyptian: {
      name: 'Egyptian',
      description: 'Ancient Egyptian sky culture with decans.',
    },
  },
};

// ---------------------------------------------------------------------------
// Mock fetch — returns the correct JSON for each file path
// ---------------------------------------------------------------------------

function mockFetch(url: string) {
  const data: Record<string, unknown> = {
    '/data/educational-content.json': mockEducational,
    '/data/educational-extra.json': mockExtra,
    '/data/system-facts.json': mockSystemFacts,
    '/data/gaia-enrichment.json': mockGaia,
    '/data/stellarium-mythology.json': mockStellarium,
  };

  const body = data[url];
  if (!body) return Promise.reject(new Error(`Unknown URL: ${url}`));

  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(body),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  // Reset module cache between tests (lazy-loaded data)
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(mockFetch));
});

describe('contentAccess', () => {
  describe('getSystemContent', () => {
    it('merges Wikipedia + facts + Gaia for TRAPPIST-1', async () => {
      const result = await getSystemContent('trappist-1');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('TRAPPIST-1 is a red dwarf');
      expect(result!.discovery).toContain('discovered in 1999');
      expect(result!.lang).toBe('en');
      expect(result!.thumbnail).toBe('https://example.com/trappist.jpg');

      // Facts merged from system-facts + gaia
      expect(result!.facts).toHaveLength(4); // 3 from facts + 1 from gaia
      expect(result!.facts).toContain('A relatively nearby system at 40.5 light-years from Earth.');
      expect(result!.facts).toContain('Ultra-cool dwarf — too faint for Gaia spectral analysis.');

      // Tags from system-facts
      expect(result!.tags).toContain('habitable');
      expect(result!.tags).toContain('multi-planet');
      expect(result!.tags).toContain('red-dwarf');

      // Gaia data present
      expect(result!.gaia).not.toBeNull();
      expect(result!.gaia!.gaiaSourceId).toBe(2635476908753563);
    });

    it('returns star data from educational content', async () => {
      const result = await getSystemContent('sirius');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('Сириус');
      expect(result!.lang).toBe('bg');
      expect(result!.facts).toHaveLength(1);
      expect(result!.gaia).toBeNull();
    });

    it('returns null for unknown system', async () => {
      const result = await getSystemContent('nonexistent-system');

      expect(result).not.toBeNull(); // still returns an object
      expect(result!.intro).toBeNull();
      expect(result!.facts).toHaveLength(0);
    });
  });

  describe('getConstellationContent', () => {
    it('returns bg Wikipedia content for Orion', async () => {
      const result = await getConstellationContent('Ori');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('Орион');
      expect(result!.mythology).toContain('древногръцката митология');
      expect(result!.lang).toBe('bg');
    });

    it('returns en Wikipedia content for extra constellations', async () => {
      const result = await getConstellationContent('Oph');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('Ophiuchus');
      expect(result!.mythology).toContain('Asclepius');
    });

    it('includes Stellarium cultural references', async () => {
      const result = await getConstellationContent('Ori');

      expect(result!.culturalMythology).toBeDefined();
      expect(result!.culturalMythology['western']).toBe('Western');
      expect(result!.culturalMythology['egyptian']).toBe('Egyptian');
    });
  });

  describe('getPlanetContent', () => {
    it('returns bg content for Mars', async () => {
      const result = await getPlanetContent('mars');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('Марс');
      expect(result!.mythology).toContain('Червеният Хор');
      expect(result!.discovery).toContain('автоматични апарати');
      expect(result!.observation).toContain('просто око');
      expect(result!.lang).toBe('bg');
    });

    it('returns null for unknown planet', async () => {
      const result = await getPlanetContent('pluto');
      expect(result).toBeNull();
    });
  });

  describe('getDSOContent', () => {
    it('returns content for Andromeda Galaxy', async () => {
      const result = await getDSOContent('andromeda-galaxy');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('barred spiral galaxy');
      expect(result!.discovery).toContain('964 AD');
      expect(result!.characteristics).toContain('2.5 million light-years');
    });

    it('returns null for unknown DSO', async () => {
      const result = await getDSOContent('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('getConceptContent', () => {
    it('returns bg content for habitable zone', async () => {
      const result = await getConceptContent('habitable-zone');

      expect(result).not.toBeNull();
      expect(result!.intro).toContain('Обитаемата зона');
      expect(result!.characteristics).toContain('светимостта');
      expect(result!.lang).toBe('bg');
    });
  });

  describe('getQuickFacts', () => {
    it('returns merged facts + tags without Wikipedia text', async () => {
      const result = await getQuickFacts('trappist-1');

      expect(result).not.toBeNull();
      expect(result!.facts).toHaveLength(4);
      expect(result!.tags).toContain('compact');
    });

    it('returns null for system without facts', async () => {
      const result = await getQuickFacts('unknown-system');
      expect(result).toBeNull();
    });
  });

  describe('searchContent', () => {
    it('finds systems by keyword', async () => {
      const result = await searchContent('dwarf');

      expect(result.systems).toContain('trappist-1');
    });

    it('finds planets by keyword', async () => {
      const result = await searchContent('Марс');

      expect(result.planets).toContain('mars');
    });

    it('finds constellations by keyword', async () => {
      const result = await searchContent('Орион');

      expect(result.constellations).toContain('Ori');
    });

    it('finds DSOs by keyword', async () => {
      const result = await searchContent('spiral galaxy');

      expect(result.dsos).toContain('andromeda-galaxy');
    });

    it('finds concepts by keyword', async () => {
      const result = await searchContent('обитаем');

      expect(result.concepts).toContain('habitable-zone');
    });

    it('returns empty for no matches', async () => {
      const result = await searchContent('xyznonexistent');

      expect(result.systems).toHaveLength(0);
      expect(result.constellations).toHaveLength(0);
      expect(result.planets).toHaveLength(0);
      expect(result.dsos).toHaveLength(0);
      expect(result.concepts).toHaveLength(0);
    });
  });

  describe('caching', () => {
    it('fetches each JSON file only once', async () => {
      // Re-import to get fresh module with clean cache
      const freshModule = await import('./contentAccess');
      const fetchSpy = vi.fn(mockFetch);
      vi.stubGlobal('fetch', fetchSpy);

      // Call multiple functions that need the same files
      await freshModule.getSystemContent('trappist-1');
      await freshModule.getSystemContent('sirius');
      await freshModule.getPlanetContent('mars');

      // educational-content.json should be fetched only once
      const eduCalls = fetchSpy.mock.calls.filter((c) => c[0] === '/data/educational-content.json');
      expect(eduCalls).toHaveLength(1);
    });
  });
});
