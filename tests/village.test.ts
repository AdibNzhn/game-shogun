import { describe, expect, it } from 'vitest';
import { assign, build, buyPlot, clearArea, clearing, clearTile, layRoad, moveBuilding, sendExpedition, siteProblem, welcomeSettler } from '../src/game/commands';
import { MAX_LEVEL, BUILDINGS, CLAN_IDS, ISLE_IDS, CLANS, COMBOS, GEAR, GOALS, NEIGHBOURS, RECIPES, TECHS } from '../src/game/data';
import { findPath } from '../src/game/pathfinding';
import { honours, ranking } from '../src/game/rankings';
import { deserialise, migrate, newGame, serialise } from '../src/game/state';
import type { BuildingId, GameState, Result } from '../src/game/types';
import { advanceVillage } from '../src/game/villageSim';
import { Ground, layoutOf, terrainFor, tileAt, tileX, WORLD } from '../src/game/world';

const ok = (r: Result): GameState => {
  if (!r.ok) throw new Error(r.why);
  return r.state;
};
const rich = (s: GameState): GameState => ({ ...s, coins: 1e6, renown: 5000, stock: { ...s.stock, wood: 100, planks: 100, iron: 100, rice: 100 } });

/** First legal spot beside a road for a building, scanning out from the manor. */
function spotFor(s: GameState, kind: BuildingId): [number, number] {
  const l = layoutOf(s);
  const size = BUILDINGS[kind].size;
  let best: [number, number] | null = null;
  let far = Infinity;
  for (let y = 28; y < 55; y++) for (let x = 28; x < 55; x++) {
    if (siteProblem(s, kind, x, y)) continue;
    let touches = false;
    for (let k = 0; k < size; k++) for (const i of [tileAt(x + k, y - 1), tileAt(x + k, y + size), tileAt(x - 1, y + k), tileAt(x + size, y + k)]) if (l.road[i]) touches = true;
    const d = Math.hypot(x - 38, y - 42) + (touches ? 0 : 30);
    if (d < far) { far = d; best = [x, y]; }
  }
  if (!best) throw new Error(`no spot for ${kind}`);
  return best;
}
const place = (s: GameState, kind: BuildingId): GameState => ok(build(s, kind, ...spotFor(s, kind)));

function freeze(value: unknown): void {
  if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value) || Object.isFrozen(value)) return;
  Object.freeze(value);
  Object.values(value).forEach(freeze);
}

describe('balance tables', () => {
  it('only refer to things that exist', () => {
    for (const id of CLAN_IDS) for (const l of CLANS[id].links) expect(l === 'home' || l in CLANS).toBe(true);
    for (const t of Object.values(TECHS)) for (const r of t.requires) expect(r in TECHS).toBe(true);
    for (const r of Object.values(RECIPES)) expect(BUILDINGS[r.at].role).toBe('workshop');
    for (const c of COMBOS) expect(c.target in BUILDINGS && c.partner in BUILDINGS).toBe(true);
    for (const g of Object.values(GEAR)) if (g.tech) expect(g.tech in TECHS).toBe(true);
    expect(GOALS.length).toBeGreaterThan(10);
  });
  it('lets every province be reached from home', () => {
    const seen = new Set(['home']);
    const queue = ['home'];
    while (queue.length) for (const n of NEIGHBOURS[queue.pop() as string]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    expect(seen.size).toBe(ISLE_IDS.length + 1);
    expect(ISLE_IDS.length).toBeGreaterThanOrEqual(25);
  });
});

describe('pathfinding', () => {
  it('matches a brute-force shortest path on real terrain', () => {
    const s = { ...newGame(77), plots: Array(9).fill(true) as boolean[], layoutRev: 2 };
    const l = layoutOf(s);
    const cost = (path: readonly number[], from: number): number => {
      let at = from, sum = 0;
      for (const i of path) { sum += l.walk[i] + Math.abs(l.terrain.height[i] - l.terrain.height[at]); at = i; }
      return sum;
    };
    const from = tileAt(39, 42);
    const dist = new Float64Array(WORLD * WORLD).fill(Infinity);
    dist[from] = 0;
    // Bellman-Ford until nothing improves.
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 0; i < dist.length; i++) {
        if (!l.walk[i]) continue;
        for (const n of [tileX(i) ? i - 1 : -1, tileX(i) < WORLD - 1 ? i + 1 : -1, i - WORLD, i + WORLD]) {
          if (n < 0 || n >= dist.length) continue;
          const climb = Math.abs(l.terrain.height[i] - l.terrain.height[n]);
          if (climb <= 1 && dist[n] + l.walk[i] + climb < dist[i]) { dist[i] = dist[n] + l.walk[i] + climb; changed = true; }
        }
      }
    }
    let checked = 0;
    for (let to = 5; to < dist.length; to += 97) {
      const path = findPath(l, from, to, 'walk');
      if (dist[to] === Infinity) expect(path).toBeNull();
      else { expect(cost(path as number[], from)).toBeCloseTo(dist[to]); checked++; }
    }
    expect(checked).toBeGreaterThan(30);
  });
});

describe('village', () => {
  it('runs rice through the mill to a paying traveller, and never edits the old state', () => {
    let s = rich(newGame(5));
    for (const k of ['paddy', 'paddy', 'mill', 'teaShop', 'house', 'house', 'house', 'house', 'house'] as BuildingId[]) s = place(s, k);
    for (let i = 0; i < 4; i++) s = ok(welcomeSettler(s));
    const posts = s.buildings.filter((b) => BUILDINGS[b.kind].workers);
    posts.forEach((b, i) => { s = ok(assign(s, s.villagers[i].id, b.id)); });
    const before = s;
    freeze(before);
    const snapshot = serialise(before);
    for (let i = 0; i < 24 * 8; i++) s = advanceVillage(s, 1).state;
    expect(serialise(before)).toBe(snapshot);
    expect(s.totals.made.rice).toBeGreaterThan(20);
    expect(s.totals.made.polishedRice).toBeGreaterThan(5);
    expect(s.totals.sales).toBeGreaterThan(5);
  });
  it('keeps travellers off roads that do not reach the highway', () => {
    let s = place(rich(newGame(5)), 'house');
    s = ok(layRoad(s, [tileAt(36, 46), tileAt(37, 46)]));
    expect(layoutOf(s).road[tileAt(36, 46)]).toBe(0);
  });
  it('opens neighbouring plots and sends parties out and home', () => {
    let s = ok(buyPlot(rich(newGame(5)), 3));
    expect(tileX(layoutOf(s).gates[0])).toBe(0);
    s = ok(sendExpedition(s, 'bambooPath', [s.villagers[0].id]));
    for (let i = 0; i < 30; i++) s = advanceVillage(s, 1).state;
    expect(s.totals.expeditions).toBe(1);
    expect(s.villagers[0].task.kind).not.toBe('away');
  });
});

describe('saves', () => {
  it('survive a round trip', () => {
    let s = place(rich(newGame(9)), 'teaShop');
    s = advanceVillage(s, 30).state;
    const again = deserialise(serialise(s));
    expect(again.buildings).toEqual(s.buildings);
    expect([...again.tiles]).toEqual([...s.tiles]);
    expect(again.coins).toBe(s.coins);
    expect(again.villagers.map((v) => v.name)).toEqual(s.villagers.map((v) => v.name));
  });
  it('opens a save with holes in it', () => {
    const raw = JSON.parse(serialise(newGame(5))) as Record<string, unknown> & { buildings: { level: number }[] };
    raw.gear = null;
    raw.log = null;
    raw.buildings[0].level = 1e9;
    const s = deserialise(JSON.stringify(raw));
    expect(s.gear).toEqual(newGame(5).gear);
    expect(s.buildings[0].level).toBe(MAX_LEVEL);
    expect(advanceVillage(s, 24).state.day).toBeGreaterThan(s.day);
  });

  it('climb one migration at a time and refuse the future', () => {
    const steps = { 1: (r: Record<string, unknown>) => ({ ...r, a: 1 }), 2: (r: Record<string, unknown>) => ({ ...r, b: 2 }) };
    expect(migrate({ version: 1 }, steps, 3)).toEqual({ version: 3, a: 1, b: 2 });
    expect(() => migrate({ version: 9 }, steps, 3)).toThrow(/newer/);
    expect(() => deserialise('hello')).toThrow(/not a Shogun Hamlet save/);
  });
});

describe('rankings', () => {
  it('count what each villager really does', () => {
    let s = place(rich(newGame(9)), 'lumberCamp');
    s = place(s, 'teaShop');
    s.stock.polishedRice = 60;
    const shop = s.buildings[s.buildings.length - 1];
    s = ok(assign(s, s.villagers[0].id, shop.id));
    s = advanceVillage(s, 120).state;
    expect(s.villagers[0].deeds.hours).toBeGreaterThan(20);
    expect(s.villagers.reduce((n, v) => n + v.deeds.hauled, 0)).toBeGreaterThan(0);
    expect(s.villagers.reduce((n, v) => n + v.deeds.sold, 0)).toBe(s.totals.earned);
    expect(deserialise(serialise(s)).villagers.map((v) => v.deeds)).toEqual(s.villagers.map((v) => v.deeds));
  });
  it('put the best first, share ties and leave out nothing-doers', () => {
    const s = newGame(4);
    [5, 9, 9, 0, 2].forEach((n, i) => { s.villagers[i].deeds.hauled = n; s.villagers[i].calling = null; });
    expect(ranking(s, 'haul').map((r) => [r.value, r.place])).toEqual([[9, 1], [9, 1], [5, 3], [2, 4]]);
    expect(honours(s, s.villagers[1])).toContainEqual({ id: 'haul', place: 1 });
    expect(honours(s, s.villagers[3]).some((h) => h.id === 'haul')).toBe(false);
  });
  it('open saves made before deeds were counted', () => {
    const old = JSON.parse(serialise(newGame(4))) as { villagers: { deeds?: unknown }[] };
    old.villagers.forEach((v) => { delete v.deeds; });
    expect(deserialise(JSON.stringify(old)).villagers[0].deeds).toEqual({ hours: 0, hauled: 0, sold: 0, wins: 0 });
  });
});

describe('changing the land', () => {
  const owned = (): GameState => ({ ...rich(newGame(21)), plots: Array(9).fill(true) as boolean[], layoutRev: 2 });
  it('breaks rock into ore, and the ground can then be used', () => {
    const s = owned();
    const { ground, height } = terrainFor(s.seed);
    const at = ground.findIndex((g, i) => g === Ground.rock && [i + 1, i + WORLD, i + WORLD + 1].every((n) => ground[n] === Ground.rock && height[n] === height[i]));
    const area = [at, at + 1, at + WORLD, at + WORLD + 1];
    const [x, y] = [tileX(at), Math.floor(at / WORLD)];
    expect(siteProblem(s, 'house', x, y)).toContain('rock');
    expect(clearing(s, area)).toMatchObject({ trees: 0, rocks: 4, coins: 100 });
    const cut = ok(clearArea(s, area));
    expect([s.coins - cut.coins, cut.stock.ore - s.stock.ore]).toEqual([100, 8]);
    expect(layoutOf(cut).walk[at]).toBeGreaterThan(0);
    expect(siteProblem(cut, 'house', x, y)).toBe(null);
    expect(siteProblem(deserialise(serialise(cut)), 'house', x, y)).toBe(null);
    expect(clearArea(cut, area).ok).toBe(false);
    expect(clearTile({ ...s, coins: 3 }, at).ok).toBe(false);
  });
  it('leaves roads, buildings and other people’s land alone when clearing an area', () => {
    const s = { ...rich(newGame(21)), layoutRev: 3 };
    const all = Array.from({ length: WORLD * WORLD }, (_, i) => i);
    const c = clearing(s, all);
    expect(c.trees).toBeGreaterThan(0);
    const cut = ok(clearArea(s, all));
    expect(cut.buildings).toEqual(s.buildings);
    expect(cut.tiles.filter((t) => t === 1).length).toBe(s.tiles.filter((t) => t === 1).length);
    expect(cut.tiles.filter((t) => t === 2).length - s.tiles.filter((t) => t === 2).length).toBe(c.trees + c.rocks);
  });
  it('takes up a stretch of road in one go, and nothing but road', () => {
    const base = { ...rich(newGame(21)), layoutRev: 3 };
    const row = Array.from({ length: 8 }, (_, k) => k + 32).map((x) => tileAt(x, 46));
    const s = ok(layRoad(base, row));
    const laid = s.tiles.filter((t) => t === 1).length;
    const all = Array.from({ length: WORLD * WORLD }, (_, i) => i);
    const c = clearing(s, all, true);
    expect([c.trees, c.rocks, c.coins]).toEqual([0, 0, 0]);
    expect(c.roads).toBeGreaterThan(4);
    const cut = ok(clearArea(s, all, true));
    expect(cut.coins - s.coins).toBe(c.refund);
    expect(cut.tiles.filter((t) => t === 1).length).toBe(laid - c.roads);
    expect(cut.buildings).toEqual(s.buildings);
    // The highway stays.
    expect(clearArea(cut, all, true).ok).toBe(false);
    expect(cut.tiles.some((t) => t === 1) || layoutOf(cut).road.some(Boolean)).toBe(true);
  });
  it('moves a working shop with its people and goods, and the village carries on', () => {
    let s = place(place(rich(newGame(9)), 'paddy'), 'teaShop');
    const [paddy, shop] = s.buildings.slice(-2);
    s = ok(assign(ok(assign(s, s.villagers[0].id, shop.id)), s.villagers[1].id, paddy.id));
    s.buildings = s.buildings.map((b) => (b.id === shop.id ? { ...b, level: 3, input: { tea: 400 } } : b));
    s = advanceVillage(s, 60).state;
    const before = s.buildings.find((b) => b.id === shop.id)!;
    const [x, y] = spotFor(s, 'teaShop');
    const goods = (o: GameState): number => o.villagers.reduce((n, v) => n + (v.task.kind === 'deliver' ? v.task.qty : 0), Object.values(o.stock).reduce((n, q) => n + q, 0));
    freeze(s.villagers);
    freeze(s.buildings);
    let moved = ok(moveBuilding(s, shop.id, x, y));
    expect(moved.buildings.find((b) => b.id === shop.id)).toEqual({ ...before, x, y });
    expect(moved.villagers[0].workId).toBe(shop.id);
    expect(moved.coins).toBe(s.coins);
    expect(goods(moved)).toBeCloseTo(goods(s));
    expect(siteProblem(moved, 'lantern', before.x, before.y)).toBe(null);
    const earned = moved.totals.earned;
    moved = advanceVillage(moved, 24 * 12).state;
    expect(moved.totals.earned).toBeGreaterThan(earned);
  });
  it('lets a building shift by one tile, but not onto another or nowhere', () => {
    const s = place(rich(newGame(9)), 'house');
    const manor = s.buildings[0];
    const house = s.buildings.at(-1)!;
    expect(moveBuilding(s, house.id, house.x, house.y).ok).toBe(false);
    expect(moveBuilding(s, house.id, manor.x, manor.y).ok).toBe(false);
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => moveBuilding(s, house.id, house.x + dx, house.y + dy));
    expect(near.some((r) => r.ok)).toBe(true);
    const far = ok(moveBuilding(s, manor.id, ...spotFor(s, 'house')));
    expect(advanceVillage(far, 24 * 6).state.villagers.length).toBeGreaterThanOrEqual(far.villagers.length);
  });
});
