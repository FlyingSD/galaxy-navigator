import { describe, it, expect } from 'vitest';
import { sCurve, flightDuration } from './sCurve';

describe('sCurve', () => {
  it('returns 0 at t=0', () => {
    expect(sCurve(0)).toBe(0);
  });

  it('returns 1 at t=1', () => {
    expect(sCurve(1)).toBe(1);
  });

  it('returns 0.5 at t=0.5', () => {
    expect(sCurve(0.5)).toBe(0.5);
  });

  it('is monotonically increasing', () => {
    expect(sCurve(0.25)).toBeLessThan(sCurve(0.5));
    expect(sCurve(0.5)).toBeLessThan(sCurve(0.75));
  });

  it('clamps values outside [0, 1]', () => {
    expect(sCurve(-1)).toBe(0);
    expect(sCurve(2)).toBe(1);
  });
});

describe('flightDuration', () => {
  it('returns >= 0.8 (minimum)', () => {
    expect(flightDuration(0)).toBeGreaterThanOrEqual(0.8);
  });

  it('returns <= 4.0 (maximum)', () => {
    expect(flightDuration(1e12)).toBeLessThanOrEqual(4.0);
  });

  it('returns 0.8 for distance 0', () => {
    expect(flightDuration(0)).toBe(0.8);
  });

  it('larger distance yields longer duration', () => {
    expect(flightDuration(10)).toBeLessThan(flightDuration(1000));
  });
});
