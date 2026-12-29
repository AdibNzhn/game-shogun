/**
 * What weather and ground do to each kind of soldier. The battle reads its numbers from
 * here and so does the interface, so what a screen says is what happens.
 */
import { MELAYU_UNITS, SKILLS, TERRAINS, WEATHERS } from './data';
import type { BattleSquad, FieldEffect, Perks, ProvinceTerrain, UnitClass, WeatherId } from './types';

export interface FieldOdds {
  attack: number;
  speed: number;
  range: number;
}

export const effectsOf = (weather: WeatherId, terrain: ProvinceTerrain): FieldEffect[] => [...WEATHERS[weather].effects, ...TERRAINS[terrain].effects];

/** Multipliers for one kind of soldier on this field. */
export function fieldOdds(weather: WeatherId, terrain: ProvinceTerrain, cls: UnitClass, perks: Perks = {}): FieldOdds {
  const odds: FieldOdds = { attack: 1, speed: 1, range: 1 };
  const shrug = 1 - Math.min(1, perks.weatherproof ?? 0);
  for (const e of effectsOf(weather, terrain)) {
    if (e.who !== 'all' && e.who !== cls) continue;
    odds[e.stat] *= 1 + (e.value < 0 ? e.value * shrug : e.value);
  }
  if (weather === 'rain') odds.attack *= 1 + (perks.rain ?? 0);
  return odds;
}

/** The same skill goes by another name in Tanah Melayu. */
export const skillName = (s: BattleSquad): string => (s.look.dress !== 'isles' && s.cls !== 'beast' ? MELAYU_UNITS[s.cls].skill : SKILLS[s.skill].name);
