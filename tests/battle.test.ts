import { describe, expect, it } from 'vitest';
import { startBattle, stepBattle, useSkill } from '../src/game/battleSim';
import { battleFor, settleBattle } from '../src/game/campaign';
import { heroSpecOf } from '../src/game/villagers';
import { mirror, run, winRate, withArmy } from './helpers';

const mixed = withArmy(['ironSword', 'shortBow', 'ashSpear', 'ironSword', 'shortBow'], 8);

describe('battle', () => {
  it('replays exactly from the same seed', () => {
    const set = mirror(mixed, ['arrowhead', 'craneWing']);
    const a = run(set, 5), b = run(set, 5);
    expect(a.time).toBe(b.time);
    expect(a.units.map((u) => u.hp)).toEqual(b.units.map((u) => u.hp));
  });
  it('favours neither side when the armies are the same', () => {
    const rate = winRate(mirror(mixed, ['arrowhead', 'arrowhead']), 30);
    // Thirty throws of a fair coin fall outside this once in several thousand tries, and the seeds are fixed.
    expect(rate).toBeGreaterThan(0.2);
    expect(rate).toBeLessThan(0.8);
  }, 40_000);
  it('rewards the right formation', () => {
    expect(winRate(mirror(mixed, ['looseLeaves', 'stoneWall']), 6)).toBeGreaterThan(0.6);
    expect(winRate(mirror(mixed, ['stoneWall', 'craneWing']), 6)).toBeGreaterThan(0.6);
  }, 40_000);
  it('spoils powder in the rain', () => {
    const guns = withArmy(['matchlock', 'matchlock', 'matchlock', 'ironSword', 'ironSword'], 12);
    const foes = withArmy(['ironSword', 'ironSword', 'ironSword', 'ironSword'], 10);
    const set = { ...mirror(guns, ['stoneWall', 'stoneWall']), waves: [foes.villagers.map((v) => heroSpecOf(foes, v))] };
    const left = (weather: 'clear' | 'rain'): number => [1, 2, 3].reduce((n, k) => n + run({ ...set, weather }, k).squads.reduce((m, q) => m + (q.side === 0 ? q.alive : 0), 0), 0);
    expect(left('clear')).toBeGreaterThan(left('rain'));
  }, 20_000);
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
