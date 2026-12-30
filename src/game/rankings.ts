/** League tables of villagers: who is strongest, who works hardest, and so on. */
import { named } from './callings';
import type { GameState, Villager } from './types';
import { heroSpecOf, squadPower, walkSpeed } from './villagers';

export type RankingId = 'strength' | 'work' | 'haul' | 'sales' | 'wins' | 'level' | 'speed' | 'wit' | 'craft';

export interface RankingDef {
  name: string;
  /** The figure in words. */
  say: (figure: string) => string;
  note: string;
  /** Shown when nobody has a figure above zero. */
  none?: string;
  of: (s: GameState, v: Villager) => number;
  digits?: number;
}

export const RANKINGS: Record<RankingId, RankingDef> = {
  strength: { name: 'Strongest', say: (n) => `${n} strength`, note: 'Strength as a captain, gear and level included.', of: (s, v) => squadPower(heroSpecOf(s, v)) },
  work: { name: 'Hardest working', say: (n) => `${n} hours`, note: 'Hours spent at a post or carrying goods.', none: 'Nobody has put in an hour yet.', of: (_, v) => Math.floor(v.deeds.hours) },
  haul: { name: 'Best porter', say: (n) => `${n} goods`, note: 'Goods carried to where they were needed.', none: 'Nobody has carried anything yet.', of: (_, v) => v.deeds.hauled },
  sales: { name: 'Best seller', say: (n) => `${n} coins`, note: 'Coins taken while minding a shop.', none: 'Nobody has sold anything yet.', of: (_, v) => v.deeds.sold },
  wins: { name: 'War hero', say: (n) => `${n} won`, note: 'Battles won at the head of a squad.', none: 'Nobody has won a battle yet.', of: (_, v) => v.deeds.wins },
  level: { name: 'Highest level', say: (n) => `Level ${n}`, note: 'Everything they do teaches them something.', of: (_, v) => v.level },
  speed: { name: 'Fastest', say: (n) => `${n} tiles a second`, note: 'Walking speed on a road, horse included.', digits: 1, of: (_, v) => Math.round(walkSpeed(v) * 10) / 10 },
  wit: { name: 'Cleverest', say: (n) => `${n} wit`, note: 'Wit suits shops, shrines and study halls.', of: (_, v) => v.stats.wit },
  craft: { name: 'Best hands', say: (n) => `${n} craft`, note: 'Craft suits mills, smithies and breweries.', of: (_, v) => v.stats.craft },
};
export const RANKING_IDS = Object.keys(RANKINGS) as RankingId[];

export interface Placing { villager: Villager; value: number; place: number }

/** People with names, best first. Equal figures share a place, and nobody is ranked on nothing. */
export function ranking(s: GameState, id: RankingId): Placing[] {
  const { of } = RANKINGS[id];
  const rows = named(s).map((villager) => ({ villager, value: of(s, villager), place: 0 })).filter((r) => r.value > 0);
  rows.sort((a, b) => b.value - a.value || b.villager.level - a.villager.level || a.villager.id - b.villager.id);
  rows.forEach((r, i) => { r.place = i && rows[i - 1].value === r.value ? rows[i - 1].place : i + 1; });
  return rows;
}

/** The tables a villager stands in the top three of, best place first. */
export function honours(s: GameState, v: Villager): { id: RankingId; place: number }[] {
  return RANKING_IDS.flatMap((id) => {
    if (v.calling) return [];
    const mine = RANKINGS[id].of(s, v);
    if (mine <= 0) return [];
    const place = 1 + named(s).reduce((n, o) => n + (RANKINGS[id].of(s, o) > mine ? 1 : 0), 0);
    return place <= 3 ? [{ id, place }] : [];
  }).sort((a, b) => a.place - b.place);
}
