import { describe, expect, it } from 'vitest';
import { beginFight, DEPLOY_X, deployBattle, orderAttack, orderFormation, orderMove, orderStance, release, startBattle, stepBattle, takeLead, useSkill } from '../src/game/battleSim';
import { effectsOf, fieldOdds } from '../src/game/fieldEffects';
import { scout } from '../src/game/scouting';
import type { Battle } from '../src/game/types';
import { against, mirror, withArmy, winRate } from './helpers';

const steps = (b: Battle, seconds: number): void => { for (let i = 0; i < seconds * 20 && !b.outcome; i++) { stepBattle(b); b.events.length = 0; } };
const squad = withArmy(['ashSpear', 'shortBow', 'ironSword'], 8);
const setup = mirror(squad, ['arrowhead', 'craneWing']);

describe('placing the army', () => {
  it('marches everyone to their places while the enemy waits', () => {
    const b = deployBattle(setup, true);
    const foes = b.units.filter((u) => u.side === 1).map((u) => u.x);
    expect(b.units.filter((u) => u.side === 0).every((u) => u.x < u.homeX - 100)).toBe(true);
    steps(b, 12);
    expect(b.units.filter((u) => u.side === 0).every((u) => Math.hypot(u.x - u.homeX, u.y - u.homeY) < 3)).toBe(true);
    expect(b.units.filter((u) => u.side === 1).map((u) => u.x)).toEqual(foes);
    expect(b.time).toBe(0);
  });
  it('lets captains be put anywhere behind the line, and no further', () => {
    const b = deployBattle(setup, true);
    expect(orderMove(b, 0, 200, 60)).toBe(true);
    expect([b.squads[0].postX, b.squads[0].postY]).toEqual([200, 60]);
    orderMove(b, 0, 5000, -50);
    expect(b.squads[0].postX).toBe(DEPLOY_X);
    expect(b.squads[0].postY).toBeGreaterThan(0);
    expect(orderMove(b, 3, 200, 60)).toBe(false);
    expect(orderFormation(b, 'stoneWall')).toBe(true);
    expect(orderFormation(b, 'looseLeaves')).toBe(true);
    expect(useSkill(b, 0)).toBe(false);
    beginFight(b);
    expect(b.phase).toBe('fight');
    expect(orderFormation(b, 'stoneWall')).toBe(true);
    expect(orderFormation(b, 'arrowhead')).toBe(false);
  });
});

describe('orders', () => {
  it('moves a squad and holds it there', () => {
    const b = startBattle(setup, false);
    orderMove(b, 1, 150, 280);
    steps(b, 8);
    expect(b.squads[1].order.kind).toBe('hold');
    const at = b.units.find((u) => u.squad === 1 && u.hero);
    expect(Math.hypot((at?.x ?? 0) - 150, (at?.y ?? 0) - 280)).toBeLessThan(30);
  });
  it('hunts the chosen squad, then goes back to charging', () => {
    const b = startBattle(setup, false);
    expect(orderAttack(b, 2, 0)).toBe(false);
    expect(orderAttack(b, 2, 4)).toBe(true);
    b.squads[4].alive = 0;
    for (const u of b.units) if (u.squad === 4) u.state = 'gone';
    steps(b, 0.1);
    expect(b.squads[2].order.kind).toBe('charge');
  });
  it('puts one captain at a time in the player’s hands', () => {
    const b = startBattle(setup, false);
    expect(takeLead(b, 0)).toBe(true);
    expect(takeLead(b, 2)).toBe(true);
    expect(b.squads[0].order.kind).toBe('charge');
    const hero = b.units.find((u) => u.squad === 2 && u.hero) as Battle['units'][number];
    const from = hero.x;
    b.steer = { x: -1, y: 0 };
    steps(b, 2);
    expect(hero.x).toBeLessThan(from - 60);
    expect(takeLead(b, 4)).toBe(false);
    release(b);
    expect([b.lead, b.squads[2].order.kind]).toEqual([-1, 'charge']);
  });
  it('makes holding worthwhile against blades', () => {
    const spears = withArmy(['ashSpear', 'ashSpear', 'ashSpear'], 10);
    let held = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const b = startBattle({ ...mirror(spears, ['craneWing', 'craneWing']), seed }, true);
      orderStance(b, -1, 'hold');
      steps(b, 400);
      if (b.outcome === 'win') held++;
    }
    expect(held).toBeGreaterThanOrEqual(4);
  }, 20_000);
});

describe('arms', () => {
  const BEATS: [string, string][] = [
    ['bambooSpear', 'horse'], ['shortBow', 'bambooSpear'], ['ironSword', 'bambooSpear'], ['ironSword', 'throwingStars'],
    ['horse', 'shortBow'], ['horse', 'matchlock'], ['matchlock', 'ironSword'], ['throwingStars', 'shortBow'], ['throwingStars', 'matchlock'],
  ];
  it.each(BEATS)('%s beats %s', (a, b) => {
    expect(winRate(against(withArmy([a, a, a], 10), withArmy([b, b, b], 10)), 5)).toBeGreaterThanOrEqual(0.6);
  }, 20_000);
});

describe('weather', () => {
  it('does what the screen says', () => {
    expect(fieldOdds('rain', 'coast', 'ninja').attack).toBeCloseTo(0.9);
    expect(fieldOdds('rain', 'coast', 'gunner').attack).toBeCloseTo(0.4);
    expect(fieldOdds('rain', 'coast', 'gunner', { weatherproof: 1 }).attack).toBe(1);
    expect(fieldOdds('rain', 'coast', 'samurai', { rain: -0.2 }).attack).toBeCloseTo(1.05 * 0.8);
    expect(effectsOf('clear', 'marsh').length).toBeGreaterThan(0);
  });
  it('keeps the scout from sending guns out in the rain', () => {
    const at = (day: number) => scout({ ...squad, day, renown: 500, challenge: { id: 'boars', until: 999 } }, { kind: 'challenge', clan: 'boars' });
    const days = Array.from({ length: 80 }, (_, i) => at(20 + i));
    expect(days.some((r) => r.foe.weather === 'clear' && r.bring.includes('gunner'))).toBe(true);
    expect(days.some((r) => r.foe.weather === 'rain')).toBe(true);
    expect(days.every((r) => r.foe.weather !== 'rain' || !r.bring.includes('gunner'))).toBe(true);
  });
  it('tells the scout what to bring', () => {
    const r = scout({ ...squad, formation: 'arrowhead' }, { kind: 'conquest', clan: 'kazehaya' });
    expect(r.waves[0].find((w) => w.cls === 'cavalry')?.squads).toBe(2);
    expect(r.bring).toContain('militia');
    expect(r.formation).toBe('craneWing');
    expect(scout({ ...squad, formation: 'craneWing' }, { kind: 'conquest', clan: 'kazehaya' }).odds).toBeGreaterThan(r.odds);
  });
});
