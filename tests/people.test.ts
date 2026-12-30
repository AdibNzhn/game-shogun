import { describe, expect, it } from 'vitest';
import { buyPlot, crowd, farewell, farewellProblem, landLeft, plotCost, plotProblem, settlerProblem, welcomeSettler } from '../src/game/commands';
import { BUILDINGS, GOALS, HANDS, PLOT_COSTS, RANKS } from '../src/game/data';
import { bedCount, roomFor } from '../src/game/rules';
import { deserialise, newBuilding, newGame, newVillager, serialise } from '../src/game/state';
import { runSteward } from '../src/game/steward';
import type { GameState } from '../src/game/types';
import { advanceVillage } from '../src/game/villageSim';

/** A village with more people than its standing allows, as older saves have. */
function packed(n = 120): GameState {
  const s = newGame(5);
  s.renown = 3500;
  s.coins = 1e5;
  s.stock.rice = 5000;
  while (s.villagers.length < n) s.villagers.push(newVillager(s, s.buildings[0].id, 40, 42));
  return s;
}

describe('a small village', () => {
  it('gives every farmhouse one owner, whatever its level', () => {
    const s = newGame(5);
    const before = bedCount(s);
    s.buildings.push({ ...newBuilding(900, 'house', 44, 44), level: 5 });
    expect(bedCount(s)).toBe(before + 1);
  });

  it('has more room the higher it stands, and never very much', () => {
    for (let r = 1; r < RANKS.length; r++) expect(RANKS[r].people).toBeGreaterThan(RANKS[r - 1].people);
    expect(RANKS[RANKS.length - 1].people).toBe(100);
    for (const g of GOALS) if (g.check.kind === 'villagers') expect(g.check.count).toBeLessThanOrEqual(50);
    expect(HANDS).toBeGreaterThan(1);
  });

  it('turns settlers away when it is full, beds or no beds', () => {
    const s = { ...newGame(5), coins: 1e5 };
    for (let i = 0; i < 14; i++) s.buildings.push(newBuilding(s.nextId++, 'house', 10 + i * 2, 10));
    let now: GameState = s;
    while (settlerProblem(now) === null) {
      const r = welcomeSettler(now);
      if (!r.ok) throw new Error(r.why);
      now = r.state;
    }
    expect(now.villagers).toHaveLength(roomFor(now));
    expect(settlerProblem(now)).toContain('hamlet');
    expect(settlerProblem({ ...now, renown: 100 })).toBeNull();
  });

  it('lets people go, with their gear back in the store', () => {
    const s = packed(8);
    s.villagers[2].gear.weapon = 'longBow';
    const r = farewell(s, [s.villagers[2].id]);
    expect(r.ok && r.state.villagers.length === 7 && r.state.gear.longBow === 1).toBe(true);
    s.villagers[0].hero = 'awang';
    expect(farewellProblem(s, s.villagers[0].id)).toBe('Heroes stay.');
    expect(farewell(newGame(5), [newGame(5).villagers[0].id]).ok).toBe(false);
  });

  it('thins a crowd down to its room and keeps captains, heroes and workers', () => {
    const s = packed(140);
    s.villagers.slice(0, 8).forEach((v) => { v.squad = true; });
    s.villagers[8].hero = 'damak';
    s.buildings.push(newBuilding(900, 'paddy', 44, 44));
    s.villagers[9].workId = 900;
    const r = farewell(s, crowd(s));
    if (!r.ok) throw new Error(r.why);
    expect(r.state.villagers).toHaveLength(100);
    expect(r.state.villagers.slice(0, 10).map((v) => v.id)).toEqual(s.villagers.slice(0, 10).map((v) => v.id));
    expect(crowd(r.state)).toHaveLength(0);
    expect(advanceVillage(r.state, 48).state.villagers).toHaveLength(100);
  });

  it('loads older saves without losing anyone, and with one worker at a one-worker post', () => {
    const s = packed(120);
    s.buildings.push(newBuilding(900, 'smithy', 44, 44));
    s.villagers[0].workId = s.villagers[1].workId = 900;
    const old = deserialise(serialise(s));
    expect(old.villagers).toHaveLength(120);
    expect(old.villagers.filter((v) => v.workId === 900)).toHaveLength(BUILDINGS.smithy.workers);
    expect(old.villagers[0].workId).toBe(900);
  });

  it('is run by the steward within its room, with every trade at work', () => {
    let s = newGame(11);
    s.auto.on = true;
    s.renown = 600;
    s.coins = 20000;
    for (let i = 0; i < 24 * 30; i++) {
      s = runSteward(advanceVillage(s, 1).state).state;
      expect(s.villagers.filter((v) => !v.hero).length).toBeLessThanOrEqual(RANKS[5].people);
    }
    expect(s.villagers.length).toBeGreaterThan(25);
    const run = new Set(s.buildings.filter((b) => s.villagers.some((v) => v.workId === b.id)).map((b) => b.kind));
    for (const kind of ['paddy', 'mill', 'teaShop', 'lumberCamp', 'sawmill', 'studyHall'] as const) expect(run.has(kind)).toBe(true);
  });
});

describe('the land', () => {
  const grand = (): GameState => ({ ...newGame(5), renown: 5000, coins: 1e6 });

  it('sells eight plots around the first, and no more', () => {
    let s = grand();
    for (const plot of [3, 5, 1, 7, 0, 2, 6, 8]) {
      expect(landLeft(s)).toBe(true);
      const r = buyPlot(s, plot);
      if (!r.ok) throw new Error(r.why);
      s = r.state;
    }
    expect(landLeft(s)).toBe(false);
    expect(plotProblem(s, 7)).toContain('already');
    expect(RANKS.every((r) => r.plots <= PLOT_COSTS.length)).toBe(true);
  });

  it('leaves older villages all the land they bought', () => {
    const s = grand();
    s.plots = s.plots.map(() => true);
    const old = deserialise(serialise(s));
    expect(old.plots.every(Boolean)).toBe(true);
    expect(landLeft(old)).toBe(false);
    expect(plotCost(old)).toBe(PLOT_COSTS[PLOT_COSTS.length - 1]);
  });

  it('is built up close to the manor by the steward', () => {
    let s = newGame(11);
    s.auto.on = true;
    s.renown = 1500;
    s.coins = 20000;
    for (let i = 0; i < 24 * 30; i++) s = runSteward(advanceVillage(s, 1).state).state;
    const home = s.buildings.find((b) => b.kind === 'manor')!;
    const far = s.buildings.map((b) => Math.max(Math.abs(b.x - home.x), Math.abs(b.y - home.y))).sort((a, b) => a - b);
    expect(far.length).toBeGreaterThan(30);
    expect(far[Math.floor(far.length / 2)]).toBeLessThanOrEqual(16);
    expect(far[far.length - 1]).toBeLessThanOrEqual(34);
  });
});
