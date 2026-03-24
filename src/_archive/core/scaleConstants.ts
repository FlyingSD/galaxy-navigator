/**
 * Central scale constants — change WORLD_SCALE to rescale everything.
 *
 * WORLD_SCALE=3000 spreads stars across ~10,000 units:
 *   Nearest star (1.3 pc):  log10(2.3) * 3000 ≈ 1,084 u
 *   100 pc:                 log10(101) * 3000 ≈ 6,009 u
 *   500 pc:                 log10(501) * 3000 ≈ 8,100 u
 *   2000 pc (Gaia max):     log10(2001) * 3000 ≈ 9,904 u
 */

/** Base multiplier for log10(parsecs + 1) star positioning */
export const WORLD_SCALE = 3000;

/** Octree half-size (must encompass all stars at current scale) */
export const HALF_SIZE = 12000;

/** Constellation line sphere radius (matches star projection) */
export const LINE_RADIUS = 3000;

/** Ambient decorative star shell radius */
export const AMBIENT_SHELL_RADIUS = 30000;

/** Soft camera distance boundary (generous — floating origin handles precision) */
export const MAX_CAMERA_DIST = 15000;

/** Canvas camera far plane */
export const CANVAS_FAR = 200000;

/** Canvas camera near plane */
export const CANVAS_NEAR = 0.01;
