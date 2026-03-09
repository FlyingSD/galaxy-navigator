import { describe, it, expect } from 'vitest';
import { computeGalaxyZoom, computePlanetZoom, CAMERA_PLANES } from './ZoomLevelManager';

describe('computeGalaxyZoom', () => {
  it('stays at level 0 when very far', () => {
    expect(computeGalaxyZoom(400, 0)).toBe(0);
    expect(computeGalaxyZoom(500, 0)).toBe(0);
  });

  it('transitions L0 → L1 when closer than 300', () => {
    expect(computeGalaxyZoom(299, 0)).toBe(1);
    expect(computeGalaxyZoom(200, 0)).toBe(1);
  });

  it('transitions L1 → L0 with hysteresis (needs > 400)', () => {
    expect(computeGalaxyZoom(350, 1)).toBe(1);
    expect(computeGalaxyZoom(401, 1)).toBe(0);
  });

  it('transitions L1 → L2 when closer than 120', () => {
    expect(computeGalaxyZoom(119, 1)).toBe(2);
    expect(computeGalaxyZoom(80, 1)).toBe(2);
  });

  it('transitions L2 → L1 with hysteresis (needs > 160)', () => {
    expect(computeGalaxyZoom(140, 2)).toBe(2);
    expect(computeGalaxyZoom(161, 2)).toBe(1);
  });

  it('hysteresis prevents flickering at L0/L1 boundary', () => {
    expect(computeGalaxyZoom(350, 0)).toBe(0);
    expect(computeGalaxyZoom(350, 1)).toBe(1);
  });

  it('hysteresis prevents flickering at L1/L2 boundary', () => {
    expect(computeGalaxyZoom(140, 1)).toBe(1);
    expect(computeGalaxyZoom(140, 2)).toBe(2);
  });

  it('passes through L3/L4 unchanged', () => {
    expect(computeGalaxyZoom(50, 3)).toBe(3);
    expect(computeGalaxyZoom(5, 4)).toBe(4);
  });
});

describe('computePlanetZoom', () => {
  it('stays at level 2 when far away', () => {
    expect(computePlanetZoom(200, 2)).toBe(2);
    expect(computePlanetZoom(100, 2)).toBe(2);
  });

  it('transitions L2 → L3 when close enough', () => {
    expect(computePlanetZoom(79, 2)).toBe(3);
    expect(computePlanetZoom(50, 2)).toBe(3);
  });

  it('transitions L3 → L2 with hysteresis', () => {
    expect(computePlanetZoom(90, 3)).toBe(3);
    expect(computePlanetZoom(101, 3)).toBe(2);
  });

  it('transitions L3 → L4 when very close', () => {
    expect(computePlanetZoom(7, 3)).toBe(4);
    expect(computePlanetZoom(5, 3)).toBe(4);
  });

  it('transitions L4 → L3 with hysteresis', () => {
    expect(computePlanetZoom(10, 4)).toBe(4);
    expect(computePlanetZoom(13, 4)).toBe(3);
  });

  it('stays at level 4 when very close', () => {
    expect(computePlanetZoom(1, 4)).toBe(4);
    expect(computePlanetZoom(5, 4)).toBe(4);
  });

  it('hysteresis prevents flickering at L2/L3 boundary', () => {
    expect(computePlanetZoom(85, 2)).toBe(2);
    expect(computePlanetZoom(85, 3)).toBe(3);
  });

  it('passes through L0/L1 unchanged', () => {
    expect(computePlanetZoom(300, 0)).toBe(0);
    expect(computePlanetZoom(200, 1)).toBe(1);
  });
});

describe('CAMERA_PLANES', () => {
  it('has planes for all zoom levels', () => {
    expect(CAMERA_PLANES[0]).toEqual({ near: 1, far: 2000 });
    expect(CAMERA_PLANES[1]).toEqual({ near: 0.5, far: 1000 });
    expect(CAMERA_PLANES[2]).toEqual({ near: 0.1, far: 500 });
    expect(CAMERA_PLANES[3]).toEqual({ near: 0.05, far: 200 });
    expect(CAMERA_PLANES[4]).toEqual({ near: 0.01, far: 50 });
  });
});
