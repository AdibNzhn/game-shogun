import { describe, expect, it } from 'vitest';
import { assign, build, buyPlot, layRoad, sendExpedition, siteProblem, welcomeSettler } from '../src/game/commands';
import { BUILDINGS, CLAN_IDS, CLANS, COMBOS, GEAR, GOALS, NEIGHBOURS, RECIPES, TECHS } from '../src/game/data';
import { findPath } from '../src/game/pathfinding';
import { honours, ranking } from '../src/game/rankings';
import { deserialise, migrate, newGame, serialise } from '../src/game/state';
import type { BuildingId, GameState, Result } from '../src/game/types';
import { advanceVillage } from '../src/game/villageSim';
import { layoutOf, tileAt, tileX, WORLD } from '../src/game/world';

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
    expect(seen.size).toBe(CLAN_IDS.length + 1);
    expect(CLAN_IDS.length).toBeGreaterThanOrEqual(25);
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
    for (const k of ['paddy', 'paddy', 'mill', 'teaShop', 'house'] as BuildingId[]) s = place(s, k);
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
    [5, 9, 9, 0, 2].forEach((n, i) => { s.villagers[i].deeds.hauled = n; });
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
