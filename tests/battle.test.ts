import { describe, expect, it } from 'vitest';
import { startBattle, stepBattle, useSkill } from '../src/game/battleSim';
import { battleFor, settleBattle } from '../src/game/campaign';
import { newGame } from '../src/game/state';
import type { Battle, BattleSetup, FormationId, GameState } from '../src/game/types';
import { heroSpecOf } from '../src/game/villagers';

function withArmy(weapons: string[], level: number): GameState {
  const s = { ...newGame(4), renown: 9999, day: 50 };
  s.villagers = weapons.map((weapon, i) => ({
    ...s.villagers[0], id: 100 + i, name: `V${i}`, level, squad: true, traits: [],
    stats: { might: 9, agility: 5, wit: 5, craft: 5 }, gear: { weapon, armor: 'paddedVest', mount: null, pet: null },
  }));
  return s;
}
function run(setup: BattleSetup, seed: number): Battle {
  const b = startBattle({ ...setup, seed }, true);
  for (let i = 0; !b.outcome && i < 20 * 400; i++) { stepBattle(b); b.events.length = 0; }
  return b;
}
const mirror = (s: GameState, f: [FormationId, FormationId]): BattleSetup => {
  const set = battleFor(s, { kind: 'raid', clan: 'sagiri' });
  return { ...set, weather: 'clear', waves: [set.allies.map((h) => ({ ...h }))], formations: f };
};
const winRate = (set: BattleSetup, n: number): number => {
  let w = 0;
  for (let k = 0; k < n; k++) if (run(set, k * 77 + 1).outcome === 'win') w++;
  return w / n;
};
const mixed = withArmy(['ironSword', 'shortBow', 'ashSpear', 'ironSword', 'shortBow'], 8);

describe('battle', () => {
  it('replays exactly from the same seed', () => {
    const set = mirror(mixed, ['arrowhead', 'craneWing']);
    const a = run(set, 5), b = run(set, 5);
    expect(a.time).toBe(b.time);
    expect(a.units.map((u) => u.hp)).toEqual(b.units.map((u) => u.hp));
  });
  it('favours neither side when the armies are the same', () => {
    const rate = winRate(mirror(mixed, ['arrowhead', 'arrowhead']), 60);
    expect(rate).toBeGreaterThan(0.3);
    expect(rate).toBeLessThan(0.7);
  });
  it('rewards the right formation', () => {
    expect(winRate(mirror(mixed, ['looseLeaves', 'stoneWall']), 24)).toBeGreaterThan(0.55);
    expect(winRate(mirror(mixed, ['stoneWall', 'craneWing']), 24)).toBeGreaterThan(0.55);
  });
  it('spoils powder in the rain', () => {
    const guns = withArmy(['matchlock', 'matchlock', 'matchlock', 'ironSword', 'ironSword'], 12);
    const foes = withArmy(['ironSword', 'ironSword', 'ironSword', 'ironSword'], 10);
    const set = { ...mirror(guns, ['stoneWall', 'stoneWall']), waves: [foes.villagers.map((v) => heroSpecOf(foes, v))] };
    expect(winRate({ ...set, weather: 'clear' }, 16)).toBeGreaterThan(winRate({ ...set, weather: 'rain' }, 16));
  });
  it('needs the gate broken before a castle falls, one stage per wall', () => {
    const strong = withArmy(Array(8).fill('foldedKatana'), 45);
    const b = startBattle(battleFor(strong, { kind: 'conquest', clan: 'kagerou' }), true);
    let gates = 0, stage = -1;
    while (!b.outcome) {
      if (b.stage !== stage) { stage = b.stage; if (b.gate) gates++; }
      if (b.gate && b.gate.hp > 0) for (const u of b.units) if (u.side === 0 && u.state !== 'dead' && u.state !== 'gone') expect(u.x).toBeLessThan(b.gate.x);
      stepBattle(b);
      b.events.length = 0;
    }
    expect(gates).toBe(2);
    expect(b.outcome).toBe('win');
    const { state, spoils } = settleBattle(strong, { kind: 'conquest', clan: 'kagerou' }, b);
    const led = new Set(b.squads.filter((q) => q.side === 0).map((q) => q.villagerId));
    expect(state.villagers.map((v) => v.deeds.wins)).toEqual(state.villagers.map((v) => (led.has(v.id) ? 1 : 0)));
    expect(state.provinces.kagerou.owned).toBe(true);
    expect(spoils.finds.length).toBe(1);
  });
  it('puts skills on cooldown', () => {
    const b = startBattle(mirror(mixed, ['stoneWall', 'stoneWall']), false);
    expect(useSkill(b, 0)).toBe(false);
    for (let i = 0; i < 20 * 14 && !b.outcome; i++) stepBattle(b);
    if (!b.outcome) { expect(useSkill(b, 0)).toBe(true); expect(useSkill(b, 0)).toBe(false); }
  });
});
