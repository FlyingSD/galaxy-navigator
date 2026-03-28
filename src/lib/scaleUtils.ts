/**
 * Centralized unit conversions and visual scale formulas.
 *
 * Two kinds of conversions:
 *
 * 1. GALAXY SCALE (real) — for star positions and flight telemetry.
 *    Three.js units ↔ parsecs ↔ light-years ↔ AU.
 *    These are accurate: 1 unit = 1/200 parsec.
 *
 * 2. VISUAL SCALE (compressed) — for rendering planet/exoplanet orbits.
 *    AU → visual Three.js units. NOT reversible to real units.
 *    Two formulas for different contexts:
 *    - solarOrbitRadius: power-law for 8 planets (0.4–30 AU)
 *    - exoOrbitRadius:   log for exoplanets (0.01–100+ AU)
 *
 * Rule: never convert visual units back to real units.
 * For display, read real values directly from data (planet.semiMajorAxisAU, etc.)
 */

import { PARSEC_TO_UNIT } from '../core/starPositions';

// ── Galaxy scale (real) ──────────────────────────────────────────────────

/** Three.js units → light-years */
export const UNITS_TO_LY = 3.26156 / PARSEC_TO_UNIT;

/** Three.js units → AU */
export const UNITS_TO_AU = 206_265 / PARSEC_TO_UNIT;

/** Light-years → AU */
export const LY_TO_AU = 63_241.077;

/** Convert Three.js units to light-years */
export function unitsToLy(units: number): number {
  return units * UNITS_TO_LY;
}

/** Convert Three.js units to AU */
export function unitsToAU(units: number): number {
  return units * UNITS_TO_AU;
}

/** Convert Three.js units to parsecs */
export function unitsToParsecs(units: number): number {
  return units / PARSEC_TO_UNIT;
}

// ── Visual scale (compressed, for rendering only) ────────────────────────

/**
 * Solar system orbit radius: AU → visual Three.js units.
 * Power-law compression (exponent 0.55).
 * Spreads inner planets, compresses outer.
 *
 * Mercury (0.39 AU) → 14 units
 * Earth   (1.0 AU)  → 24 units
 * Neptune (30 AU)   → 156 units
 *
 * Also exported from planets.ts as auToVisual (legacy alias).
 */
export function solarOrbitRadius(au: number): number {
  return 24 * Math.pow(au, 0.55);
}

/**
 * Exoplanet orbit radius: AU → visual Three.js units.
 * Logarithmic compression for wide AU range (0.01–100+).
 * Used in StarDetail scene.
 *
 * 0.01 AU → 4.4 units
 * 1.0 AU  → 45 units
 * 10 AU   → 60 units
 */
export function exoOrbitRadius(au: number): number {
  return Math.log10(au * 1000 + 1) * 15;
}
