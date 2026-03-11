import { describe, it, expect } from 'vitest';
import { buildGalaxyPOIs, buildStellarPOIs } from './buildPOIData';

describe('buildGalaxyPOIs', () => {
  const pois = buildGalaxyPOIs();

  it('returns more than 100 POIs (stars + constellations + sun)', () => {
    expect(pois.length).toBeGreaterThan(100);
  });

  it('all POIs have valid id, label, and position (array of 3 numbers)', () => {
    for (const poi of pois) {
      expect(typeof poi.id).toBe('string');
      expect(poi.id.length).toBeGreaterThan(0);
      expect(typeof poi.label).toBe('string');
      expect(poi.label.length).toBeGreaterThan(0);
      expect(Array.isArray(poi.position)).toBe(true);
      expect(poi.position).toHaveLength(3);
      expect(typeof poi.position[0]).toBe('number');
      expect(typeof poi.position[1]).toBe('number');
      expect(typeof poi.position[2]).toBe('number');
    }
  });

  it('all galaxy POIs have gridLevel === 0', () => {
    for (const poi of pois) {
      expect(poi.gridLevel).toBe(0);
    }
  });

  it('contains the Sun POI with id "sun"', () => {
    const sun = pois.find((p) => p.id === 'sun');
    expect(sun).toBeDefined();
    expect(sun!.type).toBe('sun');
    expect(sun!.label).toBe('Слънце');
    expect(sun!.labelBg).toBe('Слънчева система');
    expect(sun!.position).toEqual([0, 0, 0]);
  });
});

describe('buildStellarPOIs', () => {
  const pois = buildStellarPOIs();

  it('returns 8 POIs (one per planet)', () => {
    expect(pois).toHaveLength(8);
  });

  it('all stellar POIs have gridLevel === 1', () => {
    for (const poi of pois) {
      expect(poi.gridLevel).toBe(1);
    }
  });

  it('all stellar POIs have type "planet"', () => {
    for (const poi of pois) {
      expect(poi.type).toBe('planet');
    }
  });

  it('all POIs have valid id, label, and position', () => {
    for (const poi of pois) {
      expect(typeof poi.id).toBe('string');
      expect(poi.id.length).toBeGreaterThan(0);
      expect(typeof poi.label).toBe('string');
      expect(Array.isArray(poi.position)).toBe(true);
      expect(poi.position).toHaveLength(3);
      expect(poi.position.every((n) => typeof n === 'number')).toBe(true);
    }
  });
});
