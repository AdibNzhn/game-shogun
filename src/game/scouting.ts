/** What a scout can tell you before a fight: who is coming, what stops them, and what the sky will do. */
import { foeOf, musterable } from './campaign';
import type { Foe } from './campaign';
import { FORMATION_EDGE, FORMATION_IDS, FORMATIONS, UNIT_CLASSES, UNITS } from './data';
import { fieldOdds } from './fieldEffects';
import type { BattleCause, FormationId, GameState, HeroSpec, UnitClass } from './types';
import { squadPower } from './villagers';

/** Classes that hit this one especially hard, best first. */
export const beatenBy = (cls: UnitClass): UnitClass[] =>
  UNIT_CLASSES.filter((u) => (UNITS[u].beats[cls] ?? 1) > 1).sort((a, b) => (UNITS[b].beats[cls] as number) - (UNITS[a].beats[cls] as number));

export const formationAgainst = (theirs: FormationId): FormationId => FORMATION_IDS.find((f) => FORMATIONS[f].beats === theirs) as FormationId;

export interface Matchup {
  hero: HeroSpec;
  good: UnitClass[];
  bad: UnitClass[];
}

export interface ScoutReport {
  foe: Foe;
  /** Each wave as rows of like squads. */
  waves: { cls: UnitClass; squads: number; men: number; level: number }[][];
  /** Kinds worth bringing, the most useful first. */
  bring: UnitClass[];
  formation: FormationId;
  mine: Matchup[];
  /** Your strength over theirs once arms, ground and formation are counted. */
  odds: number;
}

const meet = (a: UnitClass, b: UnitClass): number => UNITS[a].beats[b] ?? 1;

/** Strength of one side against another, with everything on the field counted. */
function weight(us: HeroSpec[], them: HeroSpec[], foe: Foe, ours: FormationId, theirs: FormationId): number {
  const edge = FORMATIONS[ours].beats === theirs ? 1 + FORMATION_EDGE + us.reduce((n, h) => Math.max(n, h.perks.tactics ?? 0), 0) : 1;
  return us.reduce((n, h) => {
    const match = them.length ? them.reduce((m, e) => m + meet(h.cls, e.cls), 0) / them.length : 1;
    const odds = fieldOdds(foe.weather, foe.terrain, h.cls, h.perks);
    return n + squadPower(h) * Math.sqrt(match * odds.attack * (0.5 + odds.range * 0.5)) * Math.sqrt(edge);
  }, 0);
}

export function scout(state: GameState, cause: BattleCause): ScoutReport {
  const foe = foeOf(state, cause);
  const heroes = musterable(state);
  const everyone = foe.waves.flat();
  const kinds = [...new Set(everyone.map((h) => h.cls))];
  const worth = (u: UnitClass): number => {
    const mine = fieldOdds(foe.weather, foe.terrain, u).attack;
    return everyone.reduce((n, e) => n + meet(u, e.cls) * mine - meet(e.cls, u), 0);
  };
  const hardest = Math.max(...foe.waves.map((w) => weight(w, heroes, foe, foe.formation, state.formation)));
  return {
    foe,
    waves: foe.waves.map((wave) => {
      const rows = new Map<UnitClass, ScoutReport['waves'][number][number]>();
      for (const h of wave) {
        const row = rows.get(h.cls) ?? { cls: h.cls, squads: 0, men: 0, level: 0 };
        row.squads++;
        row.men += Math.max(2, Math.round(h.troops * (1 + (h.perks.men ?? 0)))) + 1;
        row.level = Math.max(row.level, h.level);
        rows.set(h.cls, row);
      }
      return [...rows.values()];
    }),
    bring: UNIT_CLASSES.filter((u) => worth(u) > 0.05).sort((a, b) => worth(b) - worth(a)).slice(0, 3),
    formation: formationAgainst(foe.formation),
    mine: heroes.map((hero) => ({ hero, good: kinds.filter((k) => meet(hero.cls, k) > 1), bad: kinds.filter((k) => meet(k, hero.cls) > 1) })),
    // Defenders shoot from the wall, and the same army has to break every gate, so a siege asks for more than its hardest wave.
    odds: weight(heroes, everyone, foe, state.formation, foe.formation) / Math.max(1, hardest) / (foe.walls ? 0.92 + foe.walls * 0.16 : 1),
  };
}
