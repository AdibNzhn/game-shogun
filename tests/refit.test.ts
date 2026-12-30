import { describe, expect, it } from 'vitest';
import { BUILDINGS, PLOT_COSTS } from '../src/game/data';
import { outgrown, refit, refitLoss } from '../src/game/refit';
import { bedCount, roomFor } from '../src/game/rules';
import { deserialise, newBuilding, newGame, newVillager, serialise } from '../src/game/state';
import type { BuildingId, GameState } from '../src/game/types';
import { advanceVillage } from '../src/game/villageSim';
import { Overlay, plotOf, tileAt } from '../src/game/world';

/** A village as the old rules left it: every plot bought, and far more people and buildings than fifty can use. */
function old(): GameState {
  const s = newGame(5);
  Object.assign(s, { renown: 5000, coins: 5000 });
  s.stock.rice = 3000;
  s.plots = s.plots.map(() => true);
  const kinds: BuildingId[] = ['house', 'paddy', 'house', 'field', 'mill', 'teaShop', 'house', 'sawmill', 'dojo', 'paddy', 'house'];
  let n = 0;
  for (let y = 4; y < 78; y += 4) {
    for (let x = 2; x < 78; x += 5) {
      if (Math.abs(y - 41) < 3) continue;
      s.buildings.push(newBuilding(s.nextId++, kinds[n++ % kinds.length], x, y));
      s.buildings[s.buildings.length - 1].level = 1 + (n % 5);
    }
    for (let x = 0; x < 80; x++) if (Math.abs(y - 41) >= 3) s.tiles[tileAt(x, y + 2)] = Overlay.road;
  }
  // The only smithy stands in a far corner.
  s.buildings.push({ ...newBuilding(s.nextId++, 'smithy', 79, 79), level: 4 });
  while (s.villagers.length < 310) s.villagers.push(newVillager(s, s.buildings[0].id, 70, 70));
  s.villagers.slice(0, 8).forEach((v) => { v.squad = true; });
  s.villagers[8].hero = 'damak';
  s.villagers[9].gear.weapon = 'longBow';
  s.techs = ['joinery'];
  return deserialise(serialise(s));
}

describe('fitting an old village to the new rules', () => {
  it('leaves a village within the limits alone', () => {
    expect(outgrown(newGame(5))).toBe(false);
    expect(refit(newGame(5)).ok).toBe(false);
  });

  it('comes down to the size its rank allows and keeps what was won', () => {
    const before = old();
    const copy = serialise(before);
    expect(outgrown(before)).toBe(true);
    expect(refitLoss(before)).toEqual({ people: 160, plots: 0 });
    const r = refit(before);
    if (!r.ok) throw new Error(r.why);
    const s = r.state;
    expect(serialise(before)).toBe(copy);
    expect(outgrown(s)).toBe(false);
    expect(s.villagers).toHaveLength(roomFor(s));
    expect(s.plots.filter(Boolean)).toHaveLength(PLOT_COSTS.length + 1);
    expect(s.villagers.filter((v) => v.squad)).toHaveLength(8);
    expect(s.villagers.some((v) => v.hero === 'damak')).toBe(true);
    expect([s.renown, s.techs, s.day]).toEqual([before.renown, before.techs, before.day]);
    expect(s.coins).toBeGreaterThan(before.coins);
    // Every bed is kept, though this village never had one for everybody.
    expect(bedCount(s)).toBe(Math.min(bedCount(before), s.villagers.length));
  });

  it('hands back land above its rank, for what it cost', () => {
    const before = { ...old(), renown: 700, coins: 0 };
    expect(refitLoss(before).plots).toBe(3);
    const r = refit(before);
    if (!r.ok) throw new Error(r.why);
    expect(r.state.plots.filter(Boolean)).toHaveLength(6);
    expect(r.state.coins).toBeGreaterThan(6000 + 9000 + 13000);
    expect(r.state.buildings.every((b) => r.state.plots[plotOf(b.x, b.y)])).toBe(true);
  });

  it('stands on its own land, with the best buildings and enough of each trade', () => {
    const before = old();
    const r = refit(before);
    if (!r.ok) throw new Error(r.why);
    const s = r.state;
    const taken = new Set<number>();
    for (const b of s.buildings) {
      for (let dy = 0; dy < BUILDINGS[b.kind].size; dy++) {
        for (let dx = 0; dx < BUILDINGS[b.kind].size; dx++) {
          expect(s.plots[plotOf(b.x + dx, b.y + dy)]).toBe(true);
          expect(taken.has(tileAt(b.x + dx, b.y + dy))).toBe(false);
          taken.add(tileAt(b.x + dx, b.y + dy));
        }
      }
    }
    const count = (k: BuildingId): number => s.buildings.filter((b) => b.kind === k).length;
    expect([count('paddy'), count('mill'), count('dojo'), count('smithy')]).toEqual([38, 8, 3, 1]);
    expect(s.buildings.find((b) => b.kind === 'smithy')?.level).toBe(4);
    const levels = (v: GameState): number[] => v.buildings.filter((b) => b.kind === 'paddy').map((b) => b.level).sort((a, b) => b - a);
    expect(levels(s)).toEqual(levels(before).slice(0, 38));
    for (let i = 0; i < s.tiles.length; i++) if (taken.has(i)) expect(s.tiles[i]).not.toBe(Overlay.road);
  });

  it('carries on working afterwards', () => {
    const r = refit(old());
    if (!r.ok) throw new Error(r.why);
    let s = r.state;
    const rice = s.totals.made.rice ?? 0;
    for (let i = 0; i < 24 * 6; i++) s = advanceVillage(s, 1).state;
    expect(s.totals.made.rice ?? 0).toBeGreaterThan(rice + 50);
    expect(s.villagers.every((v) => v.task.kind === 'away' || s.plots[plotOf(Math.round(v.x), Math.round(v.y))])).toBe(true);
  });

  it('remembers when the player would rather keep the old village', () => {
    expect(deserialise(serialise({ ...old(), asIs: true })).asIs).toBe(true);
  });
});
