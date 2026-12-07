/**
 * Small seeded PRNG (sfc32). The state lives inside EngineState so a saved game
 * replays exactly. Never use Math.random in the engine.
 */
export type PrngState = [number, number, number, number];

export function seedPrng(seed: number): PrngState {
  // splitmix32 to spread a single integer seed over four words
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  const st: PrngState = [next(), next(), next(), next()];
  // warm up
  for (let i = 0; i < 12; i++) nextFloat(st);
  return st;
}

/** Returns a float in [0, 1) and advances the state in place. */
export function nextFloat(st: PrngState): number {
  let [a, b, c, d] = st;
  const t = (((a + b) >>> 0) + d) >>> 0;
  d = (d + 1) >>> 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) >>> 0;
  c = (c << 21) | (c >>> 11);
  c = (c + t) >>> 0;
  st[0] = a >>> 0;
  st[1] = b >>> 0;
  st[2] = c >>> 0;
  st[3] = d;
  return t / 4294967296;
}

/** Integer in [0, n). */
export function nextInt(st: PrngState, n: number): number {
  return Math.floor(nextFloat(st) * n);
}

/** Deterministic 32-bit string hash (FNV-1a), used for stable MAC addresses. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
