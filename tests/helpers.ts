import { startBattle, stepBattle } from '../src/game/battleSim';
import { battleFor } from '../src/game/campaign';
import { newGame } from '../src/game/state';
import type { Battle, BattleSetup, FormationId, GameState } from '../src/game/types';

export function withArmy(weapons: string[], level: number): GameState {
  const s = { ...newGame(4), renown: 9999, day: 50 };
  s.villagers = weapons.map((weapon, i) => ({
    ...s.villagers[0], id: 100 + i, name: `V${i}`, level, squad: true, traits: [], hero: null,
    stats: { might: 9, agility: 5, wit: 5, craft: 5 }, gear: { weapon, armor: 'paddedVest', mount: weapon === 'horse' ? 'bayHorse' : null, pet: null },
  }));
  for (const v of s.villagers) if (v.gear.weapon === 'horse') v.gear.weapon = 'bambooSpear';
  return s;
}

export function run(setup: BattleSetup, seed: number): Battle {
  const b = startBattle({ ...setup, seed }, true);
  while (!b.outcome) { stepBattle(b); b.events.length = 0; }
  return b;
}

export const mirror = (s: GameState, f: [FormationId, FormationId]): BattleSetup => {
  const set = battleFor(s, { kind: 'raid', clan: 'sagiri' });
  return { ...set, weather: 'clear', waves: [set.allies.map((h) => ({ ...h }))], formations: f };
};

export const against = (a: GameState, b: GameState): BattleSetup => ({ ...mirror(a, ['craneWing', 'craneWing']), terrain: 'coast', waves: [mirror(b, ['craneWing', 'craneWing']).allies] });

export const winRate = (set: BattleSetup, n: number): number => {
  let w = 0;
  for (let k = 0; k < n; k++) if (run(set, k * 77 + 1).outcome === 'win') w++;
  return w / n;
};
