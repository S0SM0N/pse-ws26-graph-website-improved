/** Largest seed accepted by the C++ generators (they take a signed 32-bit int). */
export const MAX_SEED = 2_147_483_647;

/** A fresh random seed in `[0, MAX_SEED]`, using the crypto RNG where available. */
export function randomSeed(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return crypto.getRandomValues(new Uint32Array(1))[0] & MAX_SEED;
  }
  return Math.floor(Math.random() * MAX_SEED);
}

/**
 * Small, fast, seedable PRNG (mulberry32). Returns floats in `[0, 1)`.
 * Same seed => same sequence, so RGGs are reproducible just like GIRGs/HRGs.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
