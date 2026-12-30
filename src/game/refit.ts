// Brings a village built under older, roomier rules down to today's size:
// fewer people, less land, and only the buildings those people can run.
import { crowd, demolish, farewell, moveBuilding } from './commands';
import { BUILDINGS, PLOT_COSTS, RANKS } from './data';
import { rankOf, roomFor } from './rules';
import { deserialise, draftOf, serialise } from './state';
import { employ, findSite } from './steward';
import type { Building, BuildingId, GameState, Result } from './types';
import { HIGHWAY_Y, HOME_PLOT, layoutOf, Overlay, PLOTS_ACROSS, plotOf, sizeOf, startingTiles, tileAt, tileX, tileY, WORLD } from './world';

/** What a full village of a hundred and fifty can keep running. Smaller ones keep a share. */
const ENOUGH: Partial<Record<BuildingId, number>> = {
  paddy: 38, field: 13, mill: 8, teaShop: 9, lumberCamp: 6, sawmill: 5, mine: 3, smithy: 3, brewery: 4, inn: 4, armory: 3, market: 3,
  studyHall: 3, stable: 1, shrine: 2, dojo: 3, storehouse: 5, watchtower: 5,
};

const landOf = (s: GameState): number => s.plots.filter(Boolean).length;
const landFor = (s: GameState): number => Math.min(PLOT_COSTS.length, RANKS[rankOf(s.renown)].plots) + 1;

/** True for a village well beyond today's limits. A few extra people, such as heroes, do not count. */
export const outgrown = (s: GameState): boolean =>
  s.lesson === null && (landOf(s) > landFor(s) || s.villagers.filter((v) => !v.hero).length > roomFor(s) * 1.2);

/** How many people and plots would go, for the question put to the player. */
export const refitLoss = (s: GameState): { people: number; plots: number } => ({ people: crowd(s).length, plots: Math.max(0, landOf(s) - landFor(s)) });

const away = (b: Building, home: Building): number => Math.abs(b.x - home.x) + Math.abs(b.y - home.y);

const inPlots = (b: Building, plots: boolean[]): boolean => {
  const last = sizeOf(b.kind) - 1;
  return plots[plotOf(b.x, b.y)] && plots[plotOf(b.x + last, b.y)] && plots[plotOf(b.x, b.y + last)] && plots[plotOf(b.x + last, b.y + last)];
};

/** The home plot and the busiest plots joined to it, as many as the rank allows. */
function bestPlots(s: GameState): boolean[] {
  const busy = (p: number): number => s.buildings.filter((b) => plotOf(b.x, b.y) === p).length;
  const joined = (a: number, b: number): boolean => Math.abs((a % PLOTS_ACROSS) - (b % PLOTS_ACROSS)) + Math.abs(Math.floor(a / PLOTS_ACROSS) - Math.floor(b / PLOTS_ACROSS)) === 1;
  const keep = new Set([HOME_PLOT]);
  while (keep.size < landFor(s)) {
    const next = s.plots.flatMap((open, p) => (open && !keep.has(p) && [...keep].some((k) => joined(k, p)) ? [p] : [])).sort((a, b) => busy(b) - busy(a))[0];
    if (next === undefined) break;
    keep.add(next);
  }
  return s.plots.map((_, i) => keep.has(i));
}

/** The buildings to keep of one kind: the best levels, on the sites nearest the manor. */
function choose(kind: BuildingId, all: Building[], plots: boolean[], home: Building, people: number): Building[] {
  const ranked = all.map((b) => b.level).sort((a, b) => b - a);
  let count = all.length;
  const beds = BUILDINGS[kind].beds;
  if (beds) {
    let have = BUILDINGS.manor.beds ?? 0;
    count = 0;
    while (have < people && count < all.length) {
      have += beds;
      count++;
    }
  } else if (ENOUGH[kind] !== undefined) count = Math.min(all.length, Math.ceil((ENOUGH[kind] as number) * Math.min(1, people / 150)));
  else return all.filter((b) => inPlots(b, plots));
  const left = [...all].sort((a, b) => Number(inPlots(b, plots)) - Number(inPlots(a, plots)) || away(a, home) - away(b, home));
  const kept: Building[] = [];
  while (kept.length < count) {
    // One field of each crop before a second of any.
    const grown = (b: Building): number => kept.filter((k) => k.crop === b.crop).length;
    const next = left.reduce((a, b) => (inPlots(a, plots) === inPlots(b, plots) && grown(b) < grown(a) ? b : a));
    left.splice(left.indexOf(next), 1);
    kept.push({ ...next, level: ranked[kept.length] });
  }
  return kept;
}

/** Roads that lead to nothing go back to grass. */
function pruneRoads(s: GameState): void {
  const layout = layoutOf(s);
  const start = startingTiles();
  const beside = (i: number): number[] => {
    const x = tileX(i);
    const y = tileY(i);
    return [...(x > 0 ? [i - 1] : []), ...(x < WORLD - 1 ? [i + 1] : []), ...(y > 0 ? [i - WORLD] : []), ...(y < WORLD - 1 ? [i + WORLD] : [])];
  };
  for (let i = 0; i < s.tiles.length; i++) {
    if (!s.plots[plotOf(tileX(i), tileY(i))]) s.tiles[i] = start[i];
    else if (s.tiles[i] === Overlay.road && !layout.road[i]) s.tiles[i] = Overlay.cleared;
  }
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < s.tiles.length; i++) {
      if (s.tiles[i] !== Overlay.road || tileY(i) === HIGHWAY_Y) continue;
      const near = beside(i);
      if (near.some((n) => layout.occupied[n]) || near.filter((n) => s.tiles[n] === Overlay.road).length > 1) continue;
      s.tiles[i] = Overlay.cleared;
      again = true;
    }
  }
}

/** Fit the village to its rank. Coins, study, lands won, captains, heroes and gear all stay. */
export function refit(state: GameState): Result {
  if (!outgrown(state)) return { ok: false, why: 'This village already fits its rank.' };
  let s = state;
  const extra = crowd(s);
  if (extra.length) {
    const r = farewell(s, extra);
    if (r.ok) s = r.state;
  }
  s = draftOf(s);
  const plots = bestPlots(s);
  const home = s.buildings.find((b) => b.kind === 'manor') as Building;
  const people = Math.max(roomFor(s), s.villagers.length);
  const keep = new Map<number, Building>([[home.id, home]]);
  for (const kind of new Set(s.buildings.map((b) => b.kind))) {
    if (kind === 'manor') continue;
    for (const b of choose(kind, s.buildings.filter((o) => o.kind === kind), plots, home, people)) keep.set(b.id, b);
  }
  s.buildings = s.buildings.map((b) => keep.get(b.id) ?? b);
  s.layoutRev++;
  for (const { id } of [...s.buildings]) {
    if (keep.has(id)) continue;
    const r = demolish(s, id);
    if (r.ok) s = r.state;
  }

  s = draftOf(s);
  for (let owned = landOf(s) - 1; owned > landFor(s) - 1; owned--) s.coins += PLOT_COSTS[owned - 1];
  s.plots = plots;
  s.layoutRev++;
  // Good buildings left outside the fence are carried in, or paid for when there is no spot.
  for (const b of s.buildings.filter((o) => !inPlots(o, plots))) {
    const site = [13, 20, Infinity].reduce<[number, number] | null>((at, within) => at ?? findSite(s, b.kind, within) ?? findSite(s, b.kind, within, true), null);
    const moved = site ? moveBuilding(s, b.id, ...site) : null;
    const r = moved?.ok ? moved : demolish(s, b.id);
    if (r.ok) s = r.state;
  }

  s = draftOf(s);
  s.tiles = s.tiles.slice();
  pruneRoads(s);
  s.layoutRev++;
  s.travellers = [];
  s.asIs = false;
  s.log.unshift({ day: s.day, text: 'The village was made smaller and drawn in around the manor.', tone: 'good' });
  // Everyone starts the day again from a tile that is still theirs.
  s = deserialise(serialise(s));
  const occupied = layoutOf(s).occupied;
  for (const v of s.villagers) {
    if (v.task.kind === 'away') continue;
    const x = Math.round(v.x);
    const y = Math.round(v.y);
    if (!s.plots[plotOf(x, y)] || occupied[tileAt(x, y)]) {
      v.x = home.x;
      v.y = HIGHWAY_Y;
    }
  }
  const work = employ(s);
  return { ok: true, state: work.ok ? work.state : s, text: 'The village has been drawn in around the manor.' };
}
