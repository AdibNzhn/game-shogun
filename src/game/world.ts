/**
 * The land: terrain from a seed, and the Layout cache every system reads.
 *
 * The world is 84x84 tiles: a 28x28 home plot with eight more plots around it.
 * A Layout is rebuilt only when `layoutRev` changes, so per-frame code reads flat
 * typed arrays and never searches the building list.
 */
import { BUILDINGS, COMBOS } from './data';
import { hash2, noise2 } from './rng';
import type { Building, BuildingId, BuildingLinks, ComboEffect, GameState, Layout, WorldTerrain } from './types';

export const PLOT = 28;
export const PLOTS_ACROSS = 3;
export const WORLD = PLOT * PLOTS_ACROSS;
export const TILES = WORLD * WORLD;
export const HOME_PLOT = 4;
export const HIGHWAY_Y = 42;

export const Ground = { grass: 0, water: 1, forest: 2, rock: 3 } as const;
export const Overlay = { none: 0, road: 1, cleared: 2 } as const;

export const tileAt = (x: number, y: number): number => y * WORLD + x;
export const tileX = (i: number): number => i % WORLD;
export const tileY = (i: number): number => (i / WORLD) | 0;
export const inWorld = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < WORLD && y < WORLD;
export const plotOf = (x: number, y: number): number => ((y / PLOT) | 0) * PLOTS_ACROSS + ((x / PLOT) | 0);

// ---------------------------------------------------------------- terrain

const riverX = (y: number, seed: number): number => 49.5 + Math.sin(y / 8 + (seed % 7)) * 3.2 + (noise2(3, y / 11, seed) - 0.5) * 6;

const terrainCache = new Map<number, WorldTerrain>();

export function terrainFor(seed: number): WorldTerrain {
  const known = terrainCache.get(seed);
  if (known) return known;
  const ground = new Uint8Array(TILES);
  const height = new Uint8Array(TILES);
  const river = Array.from({ length: WORLD }, (_, y) => riverX(y, seed));
  for (let y = 0; y < WORLD; y++) {
    const rx = river[y];
    for (let x = 0; x < WORLD; x++) {
      const i = tileAt(x, y);
      const fromRiver = Math.abs(x + 0.5 - rx);
      const fromRoad = Math.abs(y - HIGHWAY_Y);
      // Village green: open, flat ground round the manor.
      const green = Math.hypot((x - 39) / 8, (y - 41) / 7);
      if (fromRiver < 1.4 + noise2(9, y / 5, seed) * 0.5) {
        ground[i] = Ground.water;
        continue;
      }
      if (fromRiver > 3 && fromRoad > 3 && green > 1) {
        const lift = noise2(x / 13, y / 13, seed + 5) + Math.min(0, (Math.min(fromRiver - 3, fromRoad - 3) - 4) * 0.08);
        height[i] = lift > 0.8 ? 2 : lift > 0.6 ? 1 : 0;
      }
      if (fromRoad <= 1 || green < 1) continue;
      const rocky = noise2(x / 7, y / 7, seed + 11) + (Math.hypot(x - 31, y - 31) < 3.2 ? 0.6 : 0);
      const woody = noise2(x / 6, y / 6, seed + 23) + (Math.hypot(x - 32, y - 51) < 4 ? 0.5 : 0) + (Math.hypot(x - 44, y - 31) < 3 ? 0.35 : 0);
      if (rocky > 0.84) ground[i] = Ground.rock;
      else if (woody > 0.67 && hash2(x, y, seed + 31) > 0.12) ground[i] = Ground.forest;
    }
  }
  const made = { ground, height };
  terrainCache.set(seed, made);
  return made;
}

/** Overlay for a new game: the highway, with a bridge where it meets the river. */
export function startingTiles(): Uint8Array {
  const tiles = new Uint8Array(TILES);
  for (let x = 0; x < WORLD; x++) tiles[tileAt(x, HIGHWAY_Y)] = Overlay.road;
  return tiles;
}

export const isTree = (l: WorldTerrain, tiles: Uint8Array, i: number): boolean => l.ground[i] === Ground.forest && tiles[i] === Overlay.none;
export const isRock = (l: WorldTerrain, tiles: Uint8Array, i: number): boolean => l.ground[i] === Ground.rock && tiles[i] === Overlay.none;

// ---------------------------------------------------------------- distances

export const sizeOf = (kind: BuildingId): 1 | 2 => BUILDINGS[kind].size;

/** Empty tiles between two footprints; 0 when they touch, corners included. */
export function gapBetween(a: Building, b: Building): number {
  const sa = sizeOf(a.kind);
  const sb = sizeOf(b.kind);
  const dx = Math.max(a.x - (b.x + sb), b.x - (a.x + sa), 0);
  const dy = Math.max(a.y - (b.y + sb), b.y - (a.y + sa), 0);
  return Math.max(dx, dy);
}

/** True when any tile within `radius` of the footprint satisfies `test`. */
export function anyNear(x: number, y: number, size: number, radius: number, test: (i: number) => boolean): boolean {
  for (let ty = Math.max(0, y - radius); ty < Math.min(WORLD, y + size + radius); ty++) {
    for (let tx = Math.max(0, x - radius); tx < Math.min(WORLD, x + size + radius); tx++) {
      if (test(tileAt(tx, ty))) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- layout cache

const noBonus = (): Record<ComboEffect, number> => ({ sale: 0, recovery: 0, speed: 0, yield: 0, insight: 0, training: 0 });

function pickDoor(b: Building, walk: Uint8Array, road: Uint8Array, height: Uint8Array): { door: number; onRoad: boolean } {
  const s = sizeOf(b.kind);
  const level = height[tileAt(b.x, b.y)];
  // Front sides first, so people gather where the player can see them.
  const spots: [number, number][] = [];
  for (let k = 0; k < s; k++) spots.push([b.x + k, b.y + s], [b.x + s, b.y + k]);
  for (let k = 0; k < s; k++) spots.push([b.x + k, b.y - 1], [b.x - 1, b.y + k]);
  let fallback = -1;
  for (const [x, y] of spots) {
    if (!inWorld(x, y)) continue;
    const i = tileAt(x, y);
    if (Math.abs(height[i] - level) > 1) continue;
    if (road[i]) return { door: i, onRoad: true };
    if (walk[i] && (fallback < 0 || walk[i] < walk[fallback])) fallback = i;
  }
  return { door: fallback, onRoad: false };
}

function buildLayout(state: GameState): Layout {
  const terrain = terrainFor(state.seed);
  const { ground, height } = terrain;
  const occupied = new Int32Array(TILES);
  const walk = new Uint8Array(TILES);
  const road = new Uint8Array(TILES);
  const charm = new Float32Array(TILES);

  for (const b of state.buildings) {
    const s = sizeOf(b.kind);
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) occupied[tileAt(b.x + dx, b.y + dy)] = b.id;
    const glow = BUILDINGS[b.kind].charm;
    if (glow) {
      for (let y = Math.max(0, b.y - glow.radius); y < Math.min(WORLD, b.y + s + glow.radius); y++) {
        for (let x = Math.max(0, b.x - glow.radius); x < Math.min(WORLD, b.x + s + glow.radius); x++) charm[tileAt(x, y)] += glow.value;
      }
    }
  }

  for (let y = 0; y < WORLD; y++) {
    for (let x = 0; x < WORLD; x++) {
      const i = tileAt(x, y);
      if (occupied[i] || !state.plots[plotOf(x, y)]) continue;
      if (state.tiles[i] === Overlay.road) walk[i] = 1;
      else if (ground[i] === Ground.water || isRock(terrain, state.tiles, i)) walk[i] = 0;
      else walk[i] = isTree(terrain, state.tiles, i) ? 6 : 3;
    }
  }

  // Roads that reach the highway, by flood fill from the middle of it.
  const start = tileAt(39, HIGHWAY_Y);
  const queue = [start];
  road[start] = 1;
  while (queue.length) {
    const i = queue.pop() as number;
    const x = tileX(i);
    for (const n of [x > 0 ? i - 1 : -1, x < WORLD - 1 ? i + 1 : -1, i - WORLD, i + WORLD]) {
      if (n < 0 || n >= TILES || road[n] || walk[n] !== 1 || Math.abs(height[n] - height[i]) > 1) continue;
      road[n] = 1;
      queue.push(n);
    }
  }
  let west = 39;
  let east = 39;
  while (west > 0 && road[tileAt(west - 1, HIGHWAY_Y)]) west--;
  while (east < WORLD - 1 && road[tileAt(east + 1, HIGHWAY_Y)]) east++;

  const byKind = new Map<BuildingId, Building[]>();
  for (const b of state.buildings) {
    const list = byKind.get(b.kind);
    if (list) list.push(b);
    else byKind.set(b.kind, [b]);
  }
  const links = new Map<number, BuildingLinks>();
  for (const b of state.buildings) {
    const s = sizeOf(b.kind);
    const bonus = noBonus();
    const combos = COMBOS.filter(
      (c) => c.target === b.kind && (byKind.get(c.partner) ?? []).some((p) => p.id !== b.id && gapBetween(b, p) <= c.radius),
    );
    for (const c of combos) bonus[c.effect] += c.value;
    let glow = 0;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) glow = Math.max(glow, charm[tileAt(b.x + dx, b.y + dy)]);
    links.set(b.id, {
      ...pickDoor(b, walk, road, height),
      bonus,
      combos,
      charm: glow,
      nearWater: anyNear(b.x, b.y, s, 2, (i) => ground[i] === Ground.water),
    });
  }
  return { terrain, occupied, walk, road, charm, links, gates: [tileAt(west, HIGHWAY_Y), tileAt(east, HIGHWAY_Y)], paths: new Map() };
}

let cached: { tiles: Uint8Array; rev: number; seed: number; layout: Layout } | null = null;

export function layoutOf(state: GameState): Layout {
  if (cached && cached.tiles === state.tiles && cached.rev === state.layoutRev && cached.seed === state.seed) return cached.layout;
  const layout = buildLayout(state);
  cached = { tiles: state.tiles, rev: state.layoutRev, seed: state.seed, layout };
  return layout;
}
