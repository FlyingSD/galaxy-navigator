import { describe, it, expect } from 'vitest';
import { PLANETS, SUN_DATA, DWARF_PLANETS } from './planets';

describe('PLANETS data', () => {
  it('should have all 8 planets', () => {
    expect(PLANETS).toHaveLength(8);
  });

  it('should be ordered by distance from sun', () => {
    for (let i = 1; i < PLANETS.length; i++) {
      expect(PLANETS[i].distance).toBeGreaterThan(PLANETS[i - 1].distance);
    }
  });

  it('each planet should have required fields', () => {
    for (const planet of PLANETS) {
      expect(planet.name).toBeTruthy();
      expect(planet.nameBg).toBeTruthy();
      expect(planet.texture).toMatch(/^\/textures\/.+\.jpg$/);
      expect(planet.textures.low).toMatch(/^\/textures\/.+_256\.ktx2$/);
      expect(planet.textures.high).toMatch(/^\/textures\/.+_1k\.ktx2$/);
      expect(planet.radius).toBeGreaterThan(0);
      expect(planet.distance).toBeGreaterThan(0);
      expect(planet.semiMajorAxisAU).toBeGreaterThan(0);
      expect(planet.orbitalPeriodDays).toBeGreaterThan(0);
      expect(planet.eccentricity).toBeGreaterThanOrEqual(0);
      expect(planet.tilt).toBeGreaterThanOrEqual(0);
    }
  });

  it('each planet should have complete info', () => {
    for (const planet of PLANETS) {
      expect(planet.info.type).toBeTruthy();
      expect(planet.info.diameter).toBeTruthy();
      expect(planet.info.distanceFromSun).toBeTruthy();
      expect(planet.info.dayLength).toBeTruthy();
      expect(planet.info.yearLength).toBeTruthy();
      expect(planet.info.moons).toBeGreaterThanOrEqual(0);
      expect(planet.info.temperature).toBeTruthy();
      expect(planet.info.facts.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('Saturn should have a ring with multi-res textures', () => {
    const saturn = PLANETS.find((p) => p.name === 'Saturn');
    expect(saturn?.ring).toBeDefined();
    expect(saturn?.ring?.innerRadius).toBeLessThan(saturn?.ring?.outerRadius ?? 0);
    expect(saturn?.ring?.textures.low).toMatch(/_256\.ktx2$/);
    expect(saturn?.ring?.textures.high).toMatch(/_1k\.ktx2$/);
  });

  it('Earth should have moons array with Moon', () => {
    const earth = PLANETS.find((p) => p.name === 'Earth');
    expect(earth?.moons).toHaveLength(1);
    expect(earth?.moons[0].name).toBe('Moon');
    expect(earth?.moons[0].nameBg).toBe('Луна');
  });

  it('Jupiter should have 4 Galilean moons', () => {
    const jupiter = PLANETS.find((p) => p.name === 'Jupiter');
    expect(jupiter?.moons).toHaveLength(4);
    expect(jupiter?.moons.map((m) => m.name)).toEqual(['Io', 'Europa', 'Ganymede', 'Callisto']);
  });
});

describe('SUN_DATA', () => {
  it('should have valid properties with multi-res textures', () => {
    expect(SUN_DATA.name).toBe('Sun');
    expect(SUN_DATA.nameBg).toBe('Слънце');
    expect(SUN_DATA.radius).toBeGreaterThan(0);
    expect(SUN_DATA.textures.low).toMatch(/_256\.ktx2$/);
    expect(SUN_DATA.textures.high).toMatch(/_1k\.ktx2$/);
    expect(SUN_DATA.info.facts.length).toBeGreaterThanOrEqual(1);
  });
});

describe('DWARF_PLANETS', () => {
  it('should include Pluto and Ceres', () => {
    const names = DWARF_PLANETS.map((d) => d.name);
    expect(names).toContain('Pluto');
    expect(names).toContain('Ceres');
  });

  it('Pluto should orbit beyond Neptune', () => {
    const pluto = DWARF_PLANETS.find((d) => d.name === 'Pluto');
    const neptune = PLANETS.find((p) => p.name === 'Neptune');
    expect(pluto!.semiMajorAxisAU).toBeGreaterThan(neptune!.semiMajorAxisAU);
  });
});
