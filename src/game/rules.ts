/** Small questions many modules ask of a state. All pure. */
import { BUILDINGS, DAYS_PER_SEASON, DAYS_PER_YEAR, GOODS, GOOD_IDS, ISLE_IDS, MELAYU_IDS, RANKS, RECIPE_IDS, RECIPES, SEASONS } from './data';
import type { Building, GameState, RankId, RecipeId, SeasonId } from './types';

export const seasonOf = (day: number): SeasonId => SEASONS[Math.floor(day / DAYS_PER_SEASON) % SEASONS.length];
export const yearOf = (day: number): number => Math.floor(day / DAYS_PER_YEAR) + 1;
export const dayOfSeason = (day: number): number => (day % DAYS_PER_SEASON) + 1;

/** 0 through the day, 1 in the middle of the night. */
export function darkness(hour: number): number {
  const fromNight = Math.min(Math.abs(hour - 1), Math.abs(hour - 25));
  return Math.max(0, Math.min(1, 1 - (fromNight - 3) / 3));
}

export function rankOf(renown: number): RankId {
  let rank = 0;
  while (rank + 1 < RANKS.length && renown >= RANKS[rank + 1].renown) rank++;
  return rank as RankId;
}

export const isStorage = (b: Building): boolean => BUILDINGS[b.kind].storage !== undefined;

export const storageCap = (state: GameState): number =>
  state.buildings.reduce((n, b) => n + Math.round((BUILDINGS[b.kind].storage ?? 0) * (1 + (b.level - 1) * 0.35)), 0);

export function bedCount(state: GameState): number {
  let beds = 0;
  for (const b of state.buildings) {
    const own = BUILDINGS[b.kind].beds;
    if (own) beds += own + b.level - 1;
  }
  return beds;
}

/** The most people who will settle here. A hero may still join a full village. */
export const roomFor = (state: GameState): number => RANKS[rankOf(state.renown)].people;

export const mealsInStock = (state: GameState): number => GOOD_IDS.reduce((n, g) => n + GOODS[g].food * state.stock[g], 0);

export const recipeOpen = (state: GameState, id: RecipeId): boolean => {
  const tech = RECIPES[id].tech;
  return !tech || state.techs.includes(tech);
};

export const recipesAt = (kind: Building['kind']): RecipeId[] => RECIPES_AT.get(kind) ?? [];
const RECIPES_AT = new Map([...new Set(RECIPE_IDS.map((r) => RECIPES[r].at))].map((at) => [at, RECIPE_IDS.filter((r) => RECIPES[r].at === at)]));

/** What a workshop may make now: its fixed order, or everything the village knows. */
export function recipesFor(state: GameState, b: Building): RecipeId[] {
  if (b.recipe && recipeOpen(state, b.recipe)) return [b.recipe];
  return recipesAt(b.kind).filter((r) => recipeOpen(state, r));
}

/** Provinces of the home islands in play: the three nearest during the lessons, afterwards all of them. */
export const LESSON_CLANS = ['sagiri', 'tobikuma', 'isohama'];
export const clansOf = (state: GameState): string[] => (state.lesson === null ? ISLE_IDS : LESSON_CLANS);
export const united = (state: GameState): boolean => clansOf(state).every((c) => state.provinces[c].owned);

/** Provinces held on the home islands. */
export const ownedProvinces = (state: GameState): number => ISLE_IDS.filter((c) => state.provinces[c].owned).length;
/** A house that will not fight you again: beaten, or a sworn friend. */
export const settled = (state: GameState, clan: string): boolean => state.provinces[clan].owned || state.provinces[clan].relation >= 60;

/** The figure the yearly chronicle records. */
export const scoreOf = (state: GameState): number =>
  Math.round(state.totals.earned / 4 + state.renown * 4 + state.villagers.length * 40 + ownedProvinces(state) * 350 + MELAYU_IDS.filter((c) => settled(state, c)).length * 3000 + state.techs.length * 80);
