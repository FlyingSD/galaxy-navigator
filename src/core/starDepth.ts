/**
 * Converts three-starmap positions (all at r=200 sphere) into 3D positions
 * with varying depth. Preserves angular direction, randomizes distance.
 * Uses deterministic hash so same star always gets same depth.
 */

// Deterministic hash from star coordinates → consistent pseudo-random value [0, 1)
function hashPosition(x: number, y: number, z: number): number {
  const dot = x * 12.9898 + y * 78.233 + z * 45.164;
  return (Math.abs(Math.sin(dot)) * 43758.5453) % 1;
}

const CATALOG_RADIUS = 200; // three-starmap sphere radius
const MIN_DEPTH = 60;
const MAX_DEPTH = 340;

/**
 * Convert a sphere-shell position to a 3D position with random depth.
 * Direction is preserved, distance varies between MIN_DEPTH and MAX_DEPTH.
 */
export function catalogTo3D(x: number, y: number, z: number): [number, number, number] {
  // Normalize to unit direction
  const dirX = x / CATALOG_RADIUS;
  const dirY = y / CATALOG_RADIUS;
  const dirZ = z / CATALOG_RADIUS;

  // Deterministic random depth
  const t = hashPosition(x, y, z);
  const depth = MIN_DEPTH + t * (MAX_DEPTH - MIN_DEPTH);

  return [dirX * depth, dirY * depth, dirZ * depth];
}
