// Seeded random utilities for deterministic procedural generation
// Adapted from CosmosJourneyer (AGPLv3) — hash.ts + random.ts

/**
 * FNV-1a 32-bit hash — deterministic hash from array of numbers.
 * Returns value in [0, 1].
 */
export function hashArray(arr: ReadonlyArray<number>): number {
  let hash = 0x811c9dc5; // FNV offset basis
  const FNV_PRIME = 0x01000193;
  for (const num of arr) {
    hash ^= num;
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0) / 0xffffffff;
}

/**
 * Spatial hash for 3D coordinates.
 */
export function hashVec3(x: number, y: number, z: number): number {
  const hash = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  return hash % 1000000000;
}

/**
 * Create a seeded RNG from a numeric seed.
 * Returns a function that takes a step index and returns a deterministic [0,1] value.
 */
export function createRng(seed: number): (step: number) => number {
  return (step: number) => hashArray([seed, step]);
}

/**
 * Seeded random in range [min, max).
 */
export function randRange(
  min: number,
  max: number,
  rng: (step: number) => number,
  step: number,
): number {
  return min + rng(step) * (max - min);
}

/**
 * Seeded random integer in range [min, max).
 */
export function randRangeInt(
  min: number,
  max: number,
  rng: (step: number) => number,
  step: number,
): number {
  return Math.floor(randRange(min, max, rng, step));
}

/**
 * Weighted random selection from options.
 */
export function wheelOfFortune<T>(options: [T, number][], randomValue: number): T {
  const total = options.reduce((acc, [, weight]) => acc + weight, 0);
  const choice = randomValue * total;
  let current = 0;
  for (const [option, weight] of options) {
    current += weight;
    if (choice < current) return option;
  }
  return options[options.length - 1][0];
}

/**
 * Normal distribution approximation (Box-Muller transform).
 */
export function normalRandom(
  mean: number,
  stddev: number,
  rng: (step: number) => number,
  step: number,
): number {
  const u1 = Math.max(1e-10, rng(step));
  const u2 = rng(step + 1);
  return mean + stddev * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
