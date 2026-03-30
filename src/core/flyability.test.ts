import { describe, it, expect, vi } from 'vitest';

// Mock starPositions (Worker unavailable in test env)
vi.mock('./starPositions', () => ({
  stars: [
    { x: 100, y: -50, z: 200, bv: 0.2, mag: 2.85, absMag: -2.6, size: 5, hr: 1165, hd: 23630, name: 'Alcyone', constellation: 'Tau', isConstellationStar: true, hasExoplanets: false },
    { x: -145, y: -151, z: -260, bv: 0.0, mag: -1.46, absMag: 1.42, size: 8, hr: 2491, hd: 48915, name: 'Sirius', constellation: 'CMa', isConstellationStar: true, hasExoplanets: false },
    { x: 50, y: 30, z: 80, bv: 1.5, mag: 5.5, absMag: 4.0, size: 2, hr: 0, hd: 0, name: undefined, constellation: 'Ori', isConstellationStar: false, hasExoplanets: false },
  ],
  starDistanceLy: () => 100,
  PARSEC_TO_UNIT: 200,
}));

import { isFlyable } from './flyability';

describe('isFlyable', () => {
  // ── Solar System (Level 1) ──

  it('Слънце is flyable', () => {
    expect(isFlyable('sun', 'Слънце')).toBe(true);
  });

  it('Слънчева система is flyable', () => {
    expect(isFlyable('planet', 'Слънчева система')).toBe(true);
  });

  // ── Planets (Level 1-2) ──

  it('solar system planets are flyable', () => {
    expect(isFlyable('planet', 'Земя')).toBe(true);
    expect(isFlyable('planet', 'Юпитер')).toBe(true);
    expect(isFlyable('planet', 'Марс')).toBe(true);
    expect(isFlyable('planet', 'Сатурн')).toBe(true);
  });

  // ── Moons (Level 2-3) ──

  it('moons are flyable (navigate to parent planet)', () => {
    expect(isFlyable('planet', 'Moon')).toBe(true);
    expect(isFlyable('planet', 'Io')).toBe(true);
    expect(isFlyable('planet', 'Europa')).toBe(true);
    expect(isFlyable('planet', 'Titan')).toBe(true);
  });

  // ── Constellations (Level 1) ──

  it('constellations are flyable', () => {
    expect(isFlyable('constellation', 'Орион')).toBe(true);
    expect(isFlyable('constellation', 'Ori')).toBe(true);
    expect(isFlyable('constellation', 'Телец')).toBe(true);
  });

  // ── Stars (Level 2-3) ──

  it('HYG catalog stars are flyable (Alcyone)', () => {
    expect(isFlyable('star', 'Alcyone')).toBe(true);
  });

  it('HYG catalog stars are flyable (Sirius)', () => {
    expect(isFlyable('star', 'Sirius')).toBe(true);
  });

  // ── Spacecraft / Missions ──

  it('spacecraft with 3D models are flyable', () => {
    expect(isFlyable('mission', 'МКС')).toBe(true);
    expect(isFlyable('mission', 'Джеймс Уеб')).toBe(true);
  });

  // ── NOT flyable ──

  it('nebulae are NOT flyable (no 3D visual)', () => {
    expect(isFlyable('dso', 'Мъглявината Орион')).toBe(false);
    expect(isFlyable('dso', 'Orion Nebula')).toBe(false);
  });

  it('cosmic encyclopedia items are NOT flyable', () => {
    expect(isFlyable('mission', 'Черна дупка')).toBe(false);
    expect(isFlyable('dso', 'Антиматерия')).toBe(false);
  });

  it('unknown types are NOT flyable', () => {
    expect(isFlyable('info', 'Нещо')).toBe(false);
    expect(isFlyable('galaxy', 'Млечен път')).toBe(false);
  });

  it('random nonsense is NOT flyable', () => {
    expect(isFlyable('planet', 'Несъществуваща планета')).toBe(false);
    expect(isFlyable('star', '')).toBe(false);
  });
});
