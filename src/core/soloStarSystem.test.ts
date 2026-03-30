import { describe, it, expect, vi } from 'vitest';

// Mock starPositions (creates a Worker on import — unavailable in test env)
vi.mock('./starPositions', () => ({
  starDistanceLy: (star: { x: number; y: number; z: number }) => {
    const dist = Math.sqrt(star.x ** 2 + star.y ** 2 + star.z ** 2);
    return dist * 3.26156; // parsecs to light years (approx)
  },
}));

import { getOrCreateSoloSystem } from './soloStarSystem';
import type { StarPosition } from './starPositions';
import { getAllSystemsCached } from '../data/exoplanetLoader';

function makeStar(overrides: Partial<StarPosition> = {}): StarPosition {
  return {
    x: 100, y: -50, z: 200,
    bv: 0.65,
    mag: 4.2,
    absMag: 2.1,
    size: 3,
    hr: 1165,
    hd: 23630,
    name: 'Alcyone',
    constellation: 'Tau',
    isConstellationStar: true,
    hasExoplanets: false,
    ...overrides,
  };
}

describe('getOrCreateSoloSystem', () => {
  it('returns a deterministic ID from HR number', () => {
    const id = getOrCreateSoloSystem(makeStar());
    expect(id).toBe('star-hr-1165');
  });

  it('returns HD-based ID when no HR', () => {
    const id = getOrCreateSoloSystem(makeStar({ hr: 0, hd: 23630 }));
    expect(id).toBe('star-hd-23630');
  });

  it('returns position-based ID when no HR or HD', () => {
    const id = getOrCreateSoloSystem(makeStar({ hr: 0, hd: 0 }));
    expect(id).toBe('star-1000--500-2000');
  });

  it('registers a system that can be found in cache', () => {
    const id = getOrCreateSoloSystem(makeStar());
    const cached = getAllSystemsCached();
    const system = cached?.find((s) => s.id === id);
    expect(system).toBeDefined();
    expect(system!.stars).toHaveLength(1);
    expect(system!.planets).toHaveLength(0);
  });

  it('star has correct properties computed from BV', () => {
    const id = getOrCreateSoloSystem(makeStar({ bv: 0.65 }));
    const cached = getAllSystemsCached();
    const system = cached!.find((s) => s.id === id)!;
    const star = system.stars[0];

    expect(star.name).toBe('Alcyone');
    expect(star.temperature).toBeGreaterThan(3000);
    expect(star.temperature).toBeLessThan(30000);
    expect(star.mass).toBeGreaterThan(0);
    expect(star.radius).toBeGreaterThan(0);
    expect(star.type).toBeTruthy();
  });

  it('is idempotent — calling twice returns same ID, no duplicates', () => {
    const star = makeStar({ hr: 9999 });
    const id1 = getOrCreateSoloSystem(star);
    const id2 = getOrCreateSoloSystem(star);
    expect(id1).toBe(id2);

    const cached = getAllSystemsCached();
    const matches = cached!.filter((s) => s.id === id1);
    expect(matches).toHaveLength(1);
  });

  it('uses HR label when star has no proper name', () => {
    const id = getOrCreateSoloSystem(makeStar({ name: undefined, hr: 5555 }));
    const cached = getAllSystemsCached();
    const system = cached!.find((s) => s.id === id)!;
    expect(system.stars[0].name).toBe('HR 5555');
  });
});
