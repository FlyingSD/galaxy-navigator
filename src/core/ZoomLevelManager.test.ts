import { describe, it, expect } from 'vitest';
import { computeZoomLevel, CAMERA_PLANES } from './ZoomLevelManager';

describe('computeZoomLevel', () => {
  it('stays at level 2 when far away', () => {
    expect(computeZoomLevel(200, 2)).toBe(2);
    expect(computeZoomLevel(100, 2)).toBe(2);
  });

  it('transitions from level 2 → 3 when close enough', () => {
    expect(computeZoomLevel(79, 2)).toBe(3);
    expect(computeZoomLevel(50, 2)).toBe(3);
  });

  it('transitions from level 3 → 2 with hysteresis', () => {
    // Below upper threshold — stay at 3
    expect(computeZoomLevel(90, 3)).toBe(3);
    // Above upper threshold — go back to 2
    expect(computeZoomLevel(101, 3)).toBe(2);
  });

  it('transitions from level 3 → 4 when very close', () => {
    expect(computeZoomLevel(7, 3)).toBe(4);
    expect(computeZoomLevel(5, 3)).toBe(4);
  });

  it('transitions from level 4 → 3 with hysteresis', () => {
    // Below upper threshold — stay at 4
    expect(computeZoomLevel(10, 4)).toBe(4);
    // Above upper threshold — go back to 3
    expect(computeZoomLevel(13, 4)).toBe(3);
  });

  it('stays at level 4 when very close', () => {
    expect(computeZoomLevel(1, 4)).toBe(4);
    expect(computeZoomLevel(5, 4)).toBe(4);
  });

  it('hysteresis prevents flickering at boundaries', () => {
    // At level 2, distance 85 — no transition yet
    expect(computeZoomLevel(85, 2)).toBe(2);
    // At level 3, distance 85 — stays at 3 (needs > 100 to go back)
    expect(computeZoomLevel(85, 3)).toBe(3);
  });
});

describe('CAMERA_PLANES', () => {
  it('has planes for all zoom levels', () => {
    expect(CAMERA_PLANES[2]).toEqual({ near: 0.1, far: 500 });
    expect(CAMERA_PLANES[3]).toEqual({ near: 0.05, far: 200 });
    expect(CAMERA_PLANES[4]).toEqual({ near: 0.01, far: 50 });
  });
});
