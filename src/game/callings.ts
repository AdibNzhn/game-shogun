/**
 * Common folk. They have no name of their own: they go by what they do, dress for it, and are
 * good at it. Give one another post and they become that instead. People with names are different,
 * each with their own strengths, and only they can lead a squad.
 */
import { BUILDINGS } from './data';
import type { BuildingId, CallingId, GameState, StatId, Villager } from './types';

export interface Calling {
  name: string;
  /** What they are best at, and next best. */
  main: StatId;
  second: StatId;
  robe: string;
  hat: 'straw' | 'band' | 'bun' | 'none';
}

export const CALLINGS: Record<CallingId, Calling> = {
  porter: { name: 'Porter', main: 'might', second: 'agility', robe: '#7d6a4f', hat: 'band' },
  farmer: { name: 'Farmer', main: 'might', second: 'craft', robe: '#5f7f4a', hat: 'straw' },
  woodcutter: { name: 'Woodcutter', main: 'might', second: 'agility', robe: '#7a4b2e', hat: 'band' },
  miner: { name: 'Miner', main: 'might', second: 'craft', robe: '#5b5f6b', hat: 'band' },
  miller: { name: 'Miller', main: 'craft', second: 'might', robe: '#cbb98f', hat: 'none' },
  sawyer: { name: 'Sawyer', main: 'craft', second: 'might', robe: '#a3703a', hat: 'band' },
  smith: { name: 'Smith', main: 'craft', second: 'might', robe: '#3e4350', hat: 'band' },
  brewer: { name: 'Brewer', main: 'craft', second: 'wit', robe: '#8a5a7a', hat: 'none' },
  armourer: { name: 'Armourer', main: 'wit', second: 'craft', robe: '#6d2f33', hat: 'bun' },
  teaSeller: { name: 'Tea seller', main: 'wit', second: 'craft', robe: '#3f7a6b', hat: 'bun' },
  innkeeper: { name: 'Innkeeper', main: 'wit', second: 'agility', robe: '#34507f', hat: 'bun' },
  merchant: { name: 'Merchant', main: 'wit', second: 'agility', robe: '#a8842c', hat: 'none' },
  scholar: { name: 'Scholar', main: 'wit', second: 'craft', robe: '#4a4a78', hat: 'bun' },
  groom: { name: 'Groom', main: 'craft', second: 'agility', robe: '#8c6a3c', hat: 'straw' },
  keeper: { name: 'Shrine keeper', main: 'wit', second: 'craft', robe: '#d9d2c4', hat: 'none' },
};
export const CALLING_IDS = Object.keys(CALLINGS) as CallingId[];

const AT: Partial<Record<BuildingId, CallingId>> = {
  paddy: 'farmer', field: 'farmer', lumberCamp: 'woodcutter', mine: 'miner', mill: 'miller', sawmill: 'sawyer', smithy: 'smith', brewery: 'brewer',
  armory: 'armourer', teaShop: 'teaSeller', inn: 'innkeeper', market: 'merchant', studyHall: 'scholar', stable: 'groom', shrine: 'keeper',
};
export const callingAt = (kind: BuildingId | null): CallingId => (kind && AT[kind]) || 'porter';

/** Common folk learn their trade and no further. */
export const COMMON_LEVEL = 20;

/** Good at the trade, plain at everything else. Every level adds to the trade. */
export function commonStats(calling: CallingId, kind: BuildingId | null, level: number): Record<StatId, number> {
  const { second } = CALLINGS[calling];
  const main = kind ? BUILDINGS[kind].stat : CALLINGS[calling].main;
  const stats: Record<StatId, number> = { might: 3, agility: 3, wit: 3, craft: 3 };
  if (second !== main) stats[second] = 5 + Math.floor((level - 1) / 3);
  stats[main] = 8 + (level - 1);
  return stats;
}

/** A villager as they would be at another post. People with names are the same anywhere. */
export function atPost(v: Villager, kind: BuildingId | null): Villager {
  if (!v.calling) return v;
  const calling = callingAt(kind);
  return { ...v, calling, name: CALLINGS[calling].name, stats: commonStats(calling, kind, v.level) };
}

/** Take up the calling of the post they hold now. `v` belongs to a draft. */
export function retrain(s: GameState, v: Villager): void {
  if (!v.calling) return;
  const kind = v.workId === null ? null : s.buildings.find((b) => b.id === v.workId)?.kind ?? null;
  Object.assign(v, atPost(v, kind));
}

/** Turn a freshly made villager into one of the common folk. */
export const asCommon = (v: Villager): Villager => atPost({ ...v, calling: 'porter', traits: [], hero: null }, null);

/** How to speak of somebody in a sentence. */
export const called = (v: Villager): string => (v.calling ? `The ${v.name.toLowerCase()}` : v.name);

export const named = (s: GameState): Villager[] => s.villagers.filter((v) => !v.calling);
