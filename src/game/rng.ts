/** Seeded randomness. State is one 32-bit integer, so it saves with the game. */

export interface HasRng {
  rng: number;
}

/** Next float in [0, 1). Advances `holder.rng`. */
export function rand(holder: HasRng): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randInt = (h: HasRng, lo: number, hi: number): number => lo + Math.floor(rand(h) * (hi - lo + 1));

export const randRange = (h: HasRng, lo: number, hi: number): number => lo + rand(h) * (hi - lo);

export const pick = <T>(h: HasRng, list: readonly T[]): T => list[Math.floor(rand(h) * list.length)] as T;

export function pickWeighted<T>(h: HasRng, list: readonly T[], weight: (item: T) => number): T | null {
  let total = 0;
  for (const item of list) total += Math.max(0, weight(item));
  if (total <= 0) return null;
  let roll = rand(h) * total;
  for (const item of list) {
    roll -= Math.max(0, weight(item));
    if (roll <= 0) return item;
  }
  return list[list.length - 1] ?? null;
}

/** Stateless hash of a tile, for scenery that must look the same every time it is drawn. */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function noise2(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
