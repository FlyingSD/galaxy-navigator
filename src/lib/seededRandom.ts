// Seeded random utilities for deterministic procedural generation
// Adapted from CosmosJourneyer (AGPLv3) — hash.ts + random.ts

/**
 * FNV-1a 32-bit hash — deterministic hash from array of numbers.
 * Returns value in [0, 1].
 */
function hashArray(arr: ReadonlyArray<number>): number {
  let hash = 0x811c9dc5; // FNV offset basis
  const FNV_PRIME = 0x01000193;
  for (const num of arr) {
    hash ^= num;
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0) / 0xffffffff;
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
