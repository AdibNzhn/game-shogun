/** Everything the player can do. Each command takes a state and returns a new one, or a reason. */
import { newCommon } from './arrivals';
import { atPost, called, retrain } from './callings';
import {
  BRIDGE_COST, BUILDINGS, CLEAR_COST, CLEAR_WOOD, CROPS, EXPEDITIONS, GEAR, GOODS, MAX_LEVEL, PLOT_COSTS, RANKS, ROAD_COST, ROCK_COST, ROCK_ORE, TECHS,
} from './data';
import { canForge, maxSquads } from './campaign';
import { bedCount, rankOf, recipesAt, roomFor } from './rules';
import { draftOf, newBuilding } from './state';
import type {
  Building, BuildingId, CropId, ExpeditionId, GameState, GearSlot, GoodId, GoodsMap, RecipeId, Result, TechId, Villager,
} from './types';
import { anyNear, Ground, HIGHWAY_Y, HOME_PLOT, inWorld, isRock, isTree, layoutOf, Overlay, PLOTS_ACROSS, plotOf, sizeOf, terrainFor, tileAt, tileX, tileY, WORLD } from './world';

const no = (why: string): Result => ({ ok: false, why });

// ---------------------------------------------------------------- paying

export interface Price {
  coins: number;
  goods: GoodsMap;
}

export function shortfall(state: GameState, price: Price): string | null {
  const missing: string[] = [];
  if (state.coins < price.coins) missing.push(`${Math.ceil(price.coins - state.coins)} coins`);
  for (const key in price.goods) {
    const g = key as GoodId;
    const lack = (price.goods[g] as number) - Math.floor(state.stock[g]);
    if (lack > 0) missing.push(`${lack} ${GOODS[g].name.toLowerCase()}`);
  }
  return missing.length ? `You still need ${missing.join(', ')}.` : null;
}

function pay(s: GameState, price: Price): void {
  s.coins -= price.coins;
  for (const g in price.goods) s.stock[g as GoodId] -= price.goods[g as GoodId] as number;
}

// ---------------------------------------------------------------- building

export function lockedReason(state: GameState, kind: BuildingId): string | null {
  const def = BUILDINGS[kind];
  if (kind === 'manor') return 'You already have a manor.';
  if (def.tech && !state.techs.includes(def.tech)) return `Study ${TECHS[def.tech].name.toLowerCase()} first.`;
  if (def.rank && rankOf(state.renown) < def.rank) return `Needs the rank of ${RANKS[def.rank].name.toLowerCase()}.`;
  if (def.max && state.buildings.filter((b) => b.kind === kind).length >= def.max) return `You may only have ${def.max}.`;
  return null;
}

/** Trees under the footprint; they are felled as part of the job. */
const treesUnder = (state: GameState, kind: BuildingId, x: number, y: number): number => {
  const terrain = terrainFor(state.seed);
  let n = 0;
  for (let dy = 0; dy < sizeOf(kind); dy++) for (let dx = 0; dx < sizeOf(kind); dx++) if (isTree(terrain, state.tiles, tileAt(x + dx, y + dy))) n++;
  return n;
};

/** Null when the spot is fine, otherwise the first problem with it. A building on the move does not get in its own way. */
export function siteProblem(state: GameState, kind: BuildingId, x: number, y: number, moving = 0): string | null {
  const layout = layoutOf(state);
  const { ground, height } = layout.terrain;
  const size = sizeOf(kind);
  if (!inWorld(x, y) || !inWorld(x + size - 1, y + size - 1)) return 'That is off the map.';
  const level = height[tileAt(x, y)];
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const i = tileAt(x + dx, y + dy);
      if (!state.plots[plotOf(x + dx, y + dy)]) return 'You do not own that land yet.';
      if (layout.occupied[i] && layout.occupied[i] !== moving) return 'Something already stands there.';
      if (state.tiles[i] === Overlay.road) return 'That would block a road.';
      if (ground[i] === Ground.water) return 'That is water.';
      if (isRock(layout.terrain, state.tiles, i)) return 'That is solid rock. Clear it first.';
      if (height[i] !== level) return 'The ground is not level there.';
    }
  }
  const near = BUILDINGS[kind].gathers?.near;
  if (near === 'forest' && !anyNear(x, y, size, 3, (i) => isTree(layout.terrain, state.tiles, i))) return 'A lumber camp needs woodland within three tiles.';
  if (near === 'rock' && !anyNear(x, y, size, 2, (i) => isRock(layout.terrain, state.tiles, i))) return 'A mine needs bare rock within two tiles.';
  return null;
}

export const buildPrice = (state: GameState, kind: BuildingId, x?: number, y?: number): Price => {
  const base = BUILDINGS[kind].cost;
  const trees = x === undefined || y === undefined ? 0 : treesUnder(state, kind, x, y);
  return { coins: base.coins + trees * CLEAR_COST, goods: base.goods };
};

export function build(state: GameState, kind: BuildingId, x: number, y: number, flip = false): Result {
  const why = lockedReason(state, kind) ?? siteProblem(state, kind, x, y);
  if (why) return no(why);
  const price = buildPrice(state, kind, x, y);
  const lack = shortfall(state, price);
  if (lack) return no(lack);
  const s = draftOf(state);
  pay(s, price);
  s.stock.wood += treesUnder(state, kind, x, y) * CLEAR_WOOD;
  s.tiles = state.tiles.slice();
  for (let dy = 0; dy < sizeOf(kind); dy++) for (let dx = 0; dx < sizeOf(kind); dx++) s.tiles[tileAt(x + dx, y + dy)] = Overlay.cleared;
  s.buildings.push({ ...newBuilding(s.nextId++, kind, x, y), flip });
  s.layoutRev++;
  return { ok: true, state: s };
}

export function roadProblem(state: GameState, i: number): string | null {
  const layout = layoutOf(state);
  if (!state.plots[plotOf(tileX(i), tileY(i))]) return 'You do not own that land yet.';
  if (layout.occupied[i]) return 'A building stands there.';
  if (isRock(layout.terrain, state.tiles, i)) return 'That is solid rock. Clear it first.';
  return null;
}

export const roadPrice = (state: GameState, i: number): number => {
  if (state.tiles[i] === Overlay.road) return 0;
  const terrain = terrainFor(state.seed);
  if (terrain.ground[i] === Ground.water) return BRIDGE_COST;
  return ROAD_COST + (isTree(terrain, state.tiles, i) ? CLEAR_COST : 0);
};

/** Lay a stroke of road. Tiles that cannot take a road are skipped. */
export function layRoad(state: GameState, line: number[]): Result {
  const todo = line.filter((i) => state.tiles[i] !== Overlay.road && !roadProblem(state, i));
  if (!todo.length) return no(roadProblem(state, line[0]) ?? 'There is already a road there.');
  const coins = todo.reduce((n, i) => n + roadPrice(state, i), 0);
  if (state.coins < coins) return no(`That stretch costs ${coins} coins.`);
  const terrain = terrainFor(state.seed);
  const s = draftOf(state);
  s.coins -= coins;
  s.tiles = state.tiles.slice();
  for (const i of todo) {
    if (isTree(terrain, state.tiles, i)) s.stock.wood += CLEAR_WOOD;
    s.tiles[i] = Overlay.road;
  }
  s.layoutRev++;
  return { ok: true, state: s };
}

export function clearTile(state: GameState, i: number): Result {
  const terrain = terrainFor(state.seed);
  const layout = layoutOf(state);
  if (!state.plots[plotOf(tileX(i), tileY(i))]) return clearArea(state, [i]);
  const b = state.buildings.find((o) => o.id === layout.occupied[i]);
  if (b) return demolish(state, b.id);
  if (isTree(terrain, state.tiles, i) || isRock(terrain, state.tiles, i)) return clearArea(state, [i]);
  if (state.tiles[i] !== Overlay.road) return no('There is nothing to clear.');
  if (tileY(i) === HIGHWAY_Y) return no('The highway belongs to the shogun. Leave it be.');
  return clearArea(state, [i], true);
}

export interface Clearing {
  tiles: number[];
  trees: number;
  rocks: number;
  roads: number;
  /** What it costs. */
  coins: number;
  /** What comes back for roads taken up. */
  refund: number;
}

const ownRoad = (state: GameState, i: number): boolean => state.tiles[i] === Overlay.road && tileY(i) !== HIGHWAY_Y;

/**
 * What clearing these tiles would take, on your own land only. It is either trees and rock or, with
 * `roads`, only roads, so that felling a wood never eats the road beside it. Buildings are left alone.
 */
export function clearing(state: GameState, area: readonly number[], roads = false): Clearing {
  const terrain = terrainFor(state.seed);
  const { occupied } = layoutOf(state);
  const c: Clearing = { tiles: [], trees: 0, rocks: 0, roads: 0, coins: 0, refund: 0 };
  for (const i of area) {
    if (occupied[i] || !state.plots[plotOf(tileX(i), tileY(i))]) continue;
    if (roads) {
      if (!ownRoad(state, i)) continue;
      c.roads++;
    } else if (isTree(terrain, state.tiles, i)) c.trees++;
    else if (isRock(terrain, state.tiles, i)) c.rocks++;
    else continue;
    c.tiles.push(i);
  }
  c.coins = c.trees * CLEAR_COST + c.rocks * ROCK_COST;
  c.refund = c.roads * Math.floor(ROAD_COST / 2);
  return c;
}

export function clearArea(state: GameState, area: readonly number[], roads = false): Result {
  const c = clearing(state, area, roads);
  if (!c.tiles.length) return no(area.some((i) => !state.plots[plotOf(tileX(i), tileY(i))]) ? 'You do not own that land yet. Put the tool away and tap the misty land to buy it.' : roads ? 'Only your own roads can be taken up.' : 'There are no trees or rocks there. To take up roads, start the drag on a road.');
  if (state.coins < c.coins) return no(`Clearing that costs ${c.coins} coins.`);
  const s = draftOf(state);
  s.coins += c.refund - c.coins;
  s.stock.wood += c.trees * CLEAR_WOOD;
  s.stock.ore += c.rocks * ROCK_ORE;
  s.tiles = state.tiles.slice();
  for (const i of c.tiles) s.tiles[i] = Overlay.cleared;
  s.layoutRev++;
  return { ok: true, state: s };
}

/** Moving is free, apart from felling whatever grows on the new spot. */
export const movePrice = (state: GameState, b: Building, x: number, y: number): number => treesUnder(state, b.kind, x, y) * CLEAR_COST;

export function moveProblem(state: GameState, b: Building, x: number, y: number): string | null {
  if (b.x === x && b.y === y) return 'It stands here now. Choose a new spot.';
  const coins = movePrice(state, b, x, y);
  return siteProblem(state, b.kind, x, y, b.id) ?? (state.coins < coins ? `Felling the trees there costs ${coins} coins.` : null);
}

/** Pick a building up and set it down elsewhere, with its level, its people and everything on its shelves. */
export function moveBuilding(state: GameState, id: number, x: number, y: number, flip?: boolean): Result {
  const b = state.buildings.find((o) => o.id === id);
  if (!b) return no('That building is gone.');
  // Setting it down where it stood is how it is turned round.
  if (b.x === x && b.y === y && flip !== undefined && flip !== b.flip) return turnBuilding(state, id);
  const why = moveProblem(state, b, x, y);
  if (why) return no(why);
  const s = draftOf(state);
  s.coins -= movePrice(state, b, x, y);
  s.stock.wood += treesUnder(state, b.kind, x, y) * CLEAR_WOOD;
  s.tiles = state.tiles.slice();
  for (let dy = 0; dy < sizeOf(b.kind); dy++) for (let dx = 0; dx < sizeOf(b.kind); dx++) s.tiles[tileAt(x + dx, y + dy)] = Overlay.cleared;
  s.buildings = s.buildings.map((o) => (o.id === id ? { ...o, x, y, flip: flip ?? o.flip } : o));
  turnBack(s, id);
  // Shoppers on their way to the old door look round again.
  for (const t of s.travellers) {
    if (t.target !== id) continue;
    t.target = null;
    t.path = [];
    t.leg = 0;
  }
  s.layoutRev++;
  return { ok: true, state: s };
}

/** Face the other way. Free, and nothing inside is disturbed. */
export function turnBuilding(state: GameState, id: number): Result {
  if (!state.buildings.some((o) => o.id === id)) return no('That building is gone.');
  const s = draftOf(state);
  s.buildings = s.buildings.map((o) => (o.id === id ? { ...o, flip: !o.flip } : o));
  s.layoutRev++;
  return { ok: true, state: s };
}

/** The way a building should face to look onto its road: true for left. */
export function facesLeft(state: GameState, kind: BuildingId, x: number, y: number): boolean {
  const size = sizeOf(kind);
  const { road } = layoutOf(state);
  let right = false;
  let left = false;
  for (let k = 0; k < size; k++) {
    if (x + size < WORLD && road[tileAt(x + size, y + k)]) right = true;
    if (y + size < WORLD && road[tileAt(x + k, y + size)]) left = true;
  }
  return left && !right;
}

/** Everyone in this building or on the way to it stops to think again. What they carry goes to the storehouse. */
function turnBack(s: GameState, id: number): void {
  for (const v of s.villagers) {
    const t = v.task;
    const bound = t.kind === 'work' || t.kind === 'toWork' ? v.workId === id : t.kind === 'rest' || t.kind === 'toHome' ? v.homeId === id
      : t.kind === 'fetch' ? t.from === id || t.to === id : t.kind === 'deliver' && t.to === id;
    if (!bound) continue;
    if (t.kind === 'deliver') s.stock[t.good] += t.qty;
    v.task = { kind: 'idle', wait: 0 };
    v.path = [];
    v.leg = 0;
  }
}

export function demolish(state: GameState, id: number): Result {
  const b = state.buildings.find((o) => o.id === id);
  if (!b) return no('That building is gone.');
  if (b.kind === 'manor') return no('You cannot pull down the manor.');
  const beds = BUILDINGS[b.kind].beds;
  if (beds && bedCount(state) - beds < state.villagers.length) return no('People live there. Build other beds first.');
  const s = draftOf(state);
  s.buildings = s.buildings.filter((o) => o.id !== id);
  const cost = BUILDINGS[b.kind].cost;
  s.coins += Math.floor(cost.coins / 2);
  for (const g in cost.goods) s.stock[g as GoodId] += Math.floor((cost.goods[g as GoodId] as number) / 2);
  for (const shelf of [b.input, b.output]) for (const g in shelf) s.stock[g as GoodId] += Math.floor(shelf[g as GoodId] as number);
  turnBack(s, id);
  for (const v of s.villagers) {
    if (v.workId !== id) continue;
    v.workId = null;
    retrain(s, v);
  }
  rehouse(s);
  s.layoutRev++;
  return { ok: true, state: s, text: `${BUILDINGS[b.kind].name} pulled down. Half its cost is returned.` };
}

/** Give everyone without a bed the first free one. */
function rehouse(s: GameState): void {
  const free = new Map<number, number>();
  for (const b of s.buildings) {
    const beds = BUILDINGS[b.kind].beds;
    if (beds) free.set(b.id, beds);
  }
  const homeless: Villager[] = [];
  for (const v of s.villagers) {
    const left = free.get(v.homeId) ?? 0;
    if (left > 0) free.set(v.homeId, left - 1);
    else homeless.push(v);
  }
  for (const v of homeless) {
    for (const [id, left] of free) {
      if (left <= 0) continue;
      v.homeId = id;
      free.set(id, left - 1);
      break;
    }
  }
}

export const upgradePrice = (b: Building): Price => {
  const base = BUILDINGS[b.kind].cost;
  const goods: GoodsMap = { planks: 4 * b.level };
  if (b.level >= 2) goods.iron = 2 * b.level;
  if (b.level >= 3) goods.tools = b.level;
  // The first step is cheap. After that a fine building is what a rich village saves for.
  return { coins: Math.round((base.coins || 300) * (0.6 + b.level * 0.55) * 2 ** (b.level - 1)), goods };
};

export function upgrade(state: GameState, id: number): Result {
  const b = state.buildings.find((o) => o.id === id);
  if (!b) return no('That building is gone.');
  if (BUILDINGS[b.kind].role === 'decor') return no('This cannot be improved.');
  if (b.level >= MAX_LEVEL) return no('This is as fine as it can be.');
  const lack = shortfall(state, upgradePrice(b));
  if (lack) return no(lack);
  const s = draftOf(state);
  pay(s, upgradePrice(b));
  (s.buildings.find((o) => o.id === id) as Building).level++;
  s.layoutRev++;
  return { ok: true, state: s, text: `${BUILDINGS[b.kind].name} is now level ${b.level + 1}.` };
}

export function setCrop(state: GameState, id: number, crop: CropId): Result {
  const def = CROPS[crop];
  if (def.tech && !state.techs.includes(def.tech)) return no(`Study ${TECHS[def.tech].name.toLowerCase()} first.`);
  const s = draftOf(state);
  const b = s.buildings.find((o) => o.id === id);
  if (!b || b.kind !== 'field' || def.wet) return no('That will not grow here.');
  if (b.crop !== crop) b.progress = 0;
  b.crop = crop;
  s.layoutRev++;
  return { ok: true, state: s };
}

export function setRecipe(state: GameState, id: number, recipe: RecipeId | null): Result {
  const s = draftOf(state);
  const b = s.buildings.find((o) => o.id === id);
  if (!b || (recipe && !recipesAt(b.kind).includes(recipe))) return no('That cannot be made here.');
  b.recipe = recipe;
  return { ok: true, state: s };
}

// ---------------------------------------------------------------- land

/** True while there is land the village has yet to claim. */
export const landLeft = (state: GameState): boolean => state.plots.filter(Boolean).length <= PLOT_COSTS.length;

export const plotCost = (state: GameState): number => PLOT_COSTS[Math.min(PLOT_COSTS.length - 1, state.plots.filter(Boolean).length - 1)];

export function plotProblem(state: GameState, plot: number): string | null {
  if (state.plots[plot]) return 'You already own that land.';
  const px = plot % PLOTS_ACROSS;
  const py = Math.floor(plot / PLOTS_ACROSS);
  const touches = state.plots.some((open, i) => open && Math.abs((i % PLOTS_ACROSS) - px) + Math.abs(Math.floor(i / PLOTS_ACROSS) - py) === 1);
  if (!touches) return 'Buy the land beside it first.';
  const extra = state.plots.filter(Boolean).length - 1;
  if (extra >= RANKS[rankOf(state.renown)].plots) {
    const next = RANKS.find((r) => r.plots > extra);
    return next ? `You must be a ${next.name.toLowerCase()} (${next.renown} renown) to claim more land.` : 'There is no more land.';
  }
  return state.coins < plotCost(state) ? `This plot costs ${plotCost(state)} coins.` : null;
}

export function buyPlot(state: GameState, plot: number): Result {
  if (plot < 0 || plot > 8 || plot === HOME_PLOT) return no('That is not a plot.');
  const why = plotProblem(state, plot);
  if (why) return no(why);
  const s = draftOf(state);
  s.coins -= plotCost(state);
  s.plots[plot] = true;
  s.layoutRev++;
  s.log.unshift({ day: s.day, text: 'New land joined to the village.', tone: 'good' });
  return { ok: true, state: s, text: 'The mist lifts. This land is yours.' };
}

// ---------------------------------------------------------------- people

export const settlerCost = (state: GameState): number => Math.round(40 + state.villagers.length * 9);

/** Why no settler can come, or null. */
export function settlerProblem(state: GameState): string | null {
  const people = state.villagers.length;
  if (people >= roomFor(state)) {
    const next = RANKS[rankOf(state.renown) + 1];
    return next ? `A ${RANKS[rankOf(state.renown)].name.toLowerCase()} has room for ${roomFor(state)} people. A ${next.name.toLowerCase()} has room for ${next.people}.` : `The village is full at ${roomFor(state)} people. Heroes can still join.`;
  }
  return people >= bedCount(state) ? 'Every bed is taken. Build a farmhouse.' : null;
}

/** The fewest a village keeps. */
const FEWEST = 5;

export function farewellProblem(state: GameState, villagerId: number): string | null {
  const v = state.villagers.find((o) => o.id === villagerId);
  if (!v) return 'That villager is gone.';
  if (v.hero) return 'Heroes stay.';
  if (v.task.kind === 'away') return 'They are away on a journey.';
  if (state.lesson !== null) return 'Not during the lessons.';
  return state.villagers.length <= FEWEST ? 'The village needs everyone it has.' : null;
}

/** Let somebody move on. What they wore goes back to the store, and what they carried too. */
export function farewell(state: GameState, villagerIds: number[]): Result {
  const s = draftOf(state);
  const gone: Villager[] = [];
  for (const id of villagerIds) {
    const why = farewellProblem(s, id);
    if (why) {
      if (villagerIds.length === 1) return no(why);
      continue;
    }
    const v = s.villagers.find((o) => o.id === id) as Villager;
    for (const g of Object.values(v.gear)) if (g) s.gear[g] = (s.gear[g] ?? 0) + 1;
    if (v.task.kind === 'deliver') s.stock[v.task.good] += v.task.qty;
    s.villagers = s.villagers.filter((o) => o.id !== id);
    gone.push(v);
  }
  if (!gone.length) return no('Nobody can leave just now.');
  rehouse(s);
  const text = gone.length === 1 ? `${called(gone[0])} waves goodbye and takes the road.` : `${gone.length} people wave goodbye and take the road.`;
  s.log.unshift({ day: s.day, text, tone: 'plain' });
  return { ok: true, state: s, text };
}

/** Who would leave a crowded village first: common folk, then people with no post, no squad and little experience. */
export const crowd = (state: GameState): number[] =>
  state.villagers.filter((v) => !v.hero && !v.squad && v.task.kind !== 'away')
    .sort((a, b) => Number(!a.calling) - Number(!b.calling) || Number(a.workId !== null) - Number(b.workId !== null) || a.level - b.level)
    .slice(0, Math.max(0, state.villagers.length - roomFor(state)))
    .map((v) => v.id);

export function welcomeSettler(state: GameState): Result {
  const why = settlerProblem(state);
  if (why) return no(why);
  const coins = settlerCost(state);
  if (state.coins < coins) return no(`Moving a family in costs ${coins} coins.`);
  const s = draftOf(state);
  s.coins -= coins;
  const gate = layoutOf(state).gates[0];
  const v = newCommon(s, -1, tileX(gate), tileY(gate));
  s.villagers.push(v);
  rehouse(s);
  return { ok: true, state: s, text: 'A new porter has come to live with you.' };
}

export function assign(state: GameState, villagerId: number, buildingId: number | null): Result {
  const s = draftOf(state);
  const v = s.villagers.find((o) => o.id === villagerId);
  if (!v) return no('That villager is gone.');
  if (buildingId !== null) {
    const b = s.buildings.find((o) => o.id === buildingId);
    if (!b) return no('That building is gone.');
    if (b.kind === 'dojo' && v.calling) return no('The dojo trains people with names. The common folk have work to do.');
    const crew = s.villagers.filter((o) => o.workId === buildingId && o.id !== villagerId).length;
    if (crew >= BUILDINGS[b.kind].workers) return no('There is no room for more workers there.');
  }
  v.workId = buildingId;
  retrain(s, v);
  if (v.task.kind === 'work' || v.task.kind === 'toWork') v.task = { kind: 'idle', wait: 0 };
  return { ok: true, state: s };
}

const bestAt = (free: Villager[], kind: BuildingId): Villager => {
  const { stat } = BUILDINGS[kind];
  const worth = (v: Villager): number => atPost(v, kind).stats[stat];
  return free.reduce((a, v) => (worth(v) > worth(a) ? v : a));
};

/** Send the best free villager to a building. */
export function assignBest(state: GameState, buildingId: number): Result {
  const b = state.buildings.find((o) => o.id === buildingId);
  if (!b) return no('That building is gone.');
  const free = state.villagers.filter((v) => v.workId === null && v.task.kind !== 'away' && (b.kind !== 'dojo' || !v.calling));
  if (!free.length) return no(b.kind === 'dojo' ? 'Nobody with a name is free to train.' : 'Nobody is free. Everyone already has a post.');
  return assign(state, bestAt(free, b.kind).id, buildingId);
}

/**
 * Put a captain in the dojo. Someone training there who leads no squad makes way,
 * and the captain's old post goes to them or to the best free villager.
 */
export function trainCaptain(state: GameState, villagerId: number): Result {
  const dojos = state.buildings.filter((b) => b.kind === 'dojo');
  if (!dojos.length) return no(state.techs.includes('drill') ? 'Build a dojo first.' : 'Study weapon drill, then build a dojo.');
  const v = state.villagers.find((o) => o.id === villagerId);
  if (!v) return no('That villager is gone.');
  if (v.calling) return no('Only people with names train at the dojo.');
  if (dojos.some((b) => b.id === v.workId)) return no(`${v.name} already trains there.`);
  const crewOf = (b: Building): Villager[] => state.villagers.filter((o) => o.workId === b.id);
  let dojo = dojos.find((b) => crewOf(b).length < BUILDINGS.dojo.workers);
  let out: Villager | undefined;
  if (!dojo) {
    dojo = dojos.find((b) => crewOf(b).some((o) => !o.squad));
    out = dojo && crewOf(dojo).find((o) => !o.squad);
    if (!dojo || !out) return no('The dojo is full of captains. Release one, or build another dojo.');
  }
  const steps: [number, number | null][] = [];
  if (out) steps.push([out.id, null]);
  steps.push([v.id, dojo.id]);
  let text = `${v.name} trains at the dojo.`;
  if (v.workId !== null) {
    const post = state.buildings.find((b) => b.id === v.workId) as Building;
    const { name } = BUILDINGS[post.kind];
    const free = state.villagers.filter((o) => o.workId === null && o.id !== v.id && o.task.kind !== 'away');
    const heir = out ?? (free.length ? bestAt(free, post.kind) : undefined);
    if (heir) {
      steps.push([heir.id, post.id]);
      text += ` ${called(heir)} takes over the ${name.toLowerCase()}.`;
    }
  }
  let s = state;
  for (const [who, where] of steps) {
    const r = assign(s, who, where);
    if (!r.ok) return r;
    s = r.state;
  }
  return { ok: true, state: s, text };
}

/** Fill the dojo with captains, those with most to learn first. */
export function trainCaptains(state: GameState): Result {
  const dojos = new Set(state.buildings.filter((b) => b.kind === 'dojo').map((b) => b.id));
  if (!dojos.size) return no(state.techs.includes('drill') ? 'Build a dojo first.' : 'Study weapon drill, then build a dojo.');
  const captains = state.villagers.filter((v) => v.squad);
  if (!captains.length) return no('No captains yet. Open a villager and give them a squad.');
  const waiting = captains.filter((v) => (v.workId === null || !dojos.has(v.workId)) && v.task.kind !== 'away').sort((a, b) => a.level - b.level || a.id - b.id);
  if (!waiting.length) return no('Every captain is training already.');
  let s = state;
  const sent: string[] = [];
  let why = '';
  for (const v of waiting) {
    const r = trainCaptain(s, v.id);
    if (!r.ok) { why = r.why; break; }
    s = r.state;
    sent.push(v.name);
  }
  return sent.length ? { ok: true, state: s, text: `${sent.join(', ')} ${sent.length > 1 ? 'train' : 'trains'} at the dojo.` } : no(why);
}

export const giftValue = (good: GoodId): number => Math.round(GOODS[good].price * 0.9);

/** Hand a villager three of something from the store. They grow by its worth. */
export function giveGift(state: GameState, villagerId: number, good: GoodId): Result {
  if (state.stock[good] < 3) return no(`You need three ${GOODS[good].name.toLowerCase()} in the store.`);
  const s = draftOf(state);
  const v = s.villagers.find((o) => o.id === villagerId);
  if (!v) return no('That villager is gone.');
  s.stock[good] -= 3;
  v.gifts++;
  v.xp += giftValue(good);
  v.stamina = Math.min(100, v.stamina + 20);
  return { ok: true, state: s, text: `${called(v)} is delighted and learns something from it.` };
}

// ---------------------------------------------------------------- gear

export function gearLock(state: GameState, id: string): string | null {
  const g = GEAR[id];
  if (!g.forged) return g.land ? 'Only found in Tanah Melayu.' : 'Only found on expeditions or bought from a caravan.';
  if (g.tech && !state.techs.includes(g.tech)) return `Study ${TECHS[g.tech].name.toLowerCase()} first.`;
  if (g.slot === 'mount' && !state.buildings.some((b) => b.kind === 'stable')) return 'Build a stable first.';
  if (g.slot !== 'mount' && (g.cost.goods.blades || g.cost.goods.plates) && !canForge(state)) return 'Build an armoury first.';
  return null;
}

export function makeGear(state: GameState, id: string): Result {
  const why = gearLock(state, id) ?? shortfall(state, GEAR[id].cost);
  if (why) return no(why);
  const s = draftOf(state);
  pay(s, GEAR[id].cost);
  s.gear[id] = (s.gear[id] ?? 0) + 1;
  return { ok: true, state: s, text: `${GEAR[id].name} is ready.` };
}

export function equip(state: GameState, villagerId: number, slot: GearSlot, id: string | null): Result {
  if (id && (GEAR[id].slot !== slot || !(state.gear[id] > 0))) return no('You have none of those.');
  const s = draftOf(state);
  const v = s.villagers.find((o) => o.id === villagerId);
  if (!v) return no('That villager is gone.');
  const old = v.gear[slot];
  if (old) s.gear[old] = (s.gear[old] ?? 0) + 1;
  if (id) s.gear[id]--;
  v.gear[slot] = id;
  return { ok: true, state: s };
}

export function setSquad(state: GameState, villagerId: number, on: boolean): Result {
  if (on && state.villagers.filter((v) => v.squad).length >= maxSquads(state)) return no(`Only ${maxSquads(state)} squads may march at your rank.`);
  const s = draftOf(state);
  const v = s.villagers.find((o) => o.id === villagerId);
  if (!v) return no('That villager is gone.');
  if (on && v.calling) return no('Only people with names can lead a squad.');
  v.squad = on;
  return { ok: true, state: s };
}

// ---------------------------------------------------------------- study, trade, journeys

export function studyProblem(state: GameState, id: TechId): string | null {
  const t = TECHS[id];
  if (state.techs.includes(id)) return 'Already known.';
  const need = t.requires.filter((r) => !state.techs.includes(r));
  if (need.length) return `Needs ${need.map((r) => TECHS[r].name.toLowerCase()).join(' and ')}.`;
  if (state.insight < t.insight) return `Needs ${Math.ceil(t.insight - state.insight)} more insight.`;
  if (state.coins < t.coins) return `Needs ${Math.ceil(t.coins - state.coins)} more coins.`;
  return null;
}

export function study(state: GameState, id: TechId): Result {
  const why = studyProblem(state, id);
  if (why) return no(why);
  const s = draftOf(state);
  s.insight -= TECHS[id].insight;
  s.coins -= TECHS[id].coins;
  s.techs.push(id);
  s.renown += 4;
  s.log.unshift({ day: s.day, text: `The village has learned ${TECHS[id].name.toLowerCase()}.`, tone: 'good' });
  return { ok: true, state: s, text: `Learned ${TECHS[id].name.toLowerCase()}.` };
}

export function fillRequest(state: GameState, id: number): Result {
  const r = state.requests.find((o) => o.id === id);
  if (!r) return no('That order has gone.');
  if (Math.floor(state.stock[r.good]) < r.qty) return no(`You have ${Math.floor(state.stock[r.good])} of ${r.qty} ${GOODS[r.good].name.toLowerCase()} in the store.`);
  const s = draftOf(state);
  s.stock[r.good] -= r.qty;
  s.coins += r.coins;
  s.renown += r.renown;
  s.totals.requests++;
  s.requests = s.requests.filter((o) => o.id !== id);
  return { ok: true, state: s, text: `${r.patron} pays ${r.coins} coins.` };
}

export function buyOffer(state: GameState, index: number): Result {
  const o = state.caravan?.offers[index];
  if (!o || o.sold) return no('That has been sold.');
  if (state.coins < o.coins) return no(`That costs ${o.coins} coins.`);
  const s = draftOf(state);
  s.coins -= o.coins;
  if (o.gear) s.gear[o.gear] = (s.gear[o.gear] ?? 0) + 1;
  if (o.good) s.stock[o.good] += o.qty;
  if (s.caravan) s.caravan.offers[index].sold = true;
  return { ok: true, state: s };
}

export const festivalPrice = (state: GameState): Price => {
  const rank = rankOf(state.renown);
  return { coins: 120 + rank * 160, goods: rank >= 2 ? { sake: 4 * rank, polishedRice: 10 } : { rice: 15 } };
};

export function holdFestival(state: GameState): Result {
  if (state.festivalUntil >= state.day) return no('The drums are still playing.');
  if (state.day - state.lastFestival < 10) return no(`People need a rest. Try again in ${10 - (state.day - state.lastFestival)} days.`);
  const lack = shortfall(state, festivalPrice(state));
  if (lack) return no(lack);
  const s = draftOf(state);
  pay(s, festivalPrice(state));
  s.festivalUntil = s.day + 2;
  s.lastFestival = s.day;
  s.renown += 6 + rankOf(s.renown) * 6;
  for (const v of s.villagers) if (v.task.kind !== 'away') v.stamina = 100;
  s.log.unshift({ day: s.day, text: 'Lanterns, drums and grilled rice cakes: a festival begins.', tone: 'good' });
  return { ok: true, state: s, text: 'The festival has begun. Crowds are coming.' };
}

export function sendExpedition(state: GameState, site: ExpeditionId, members: number[]): Result {
  const def = EXPEDITIONS[site];
  if (rankOf(state.renown) < def.rank) return no(`Opens when you are a ${RANKS[def.rank].name.toLowerCase()}.`);
  if (!members.length || members.length > 3) return no('Choose one to three villagers.');
  if (state.expeditions.some((e) => e.site === site)) return no('A party is already there.');
  const party = state.villagers.filter((v) => members.includes(v.id));
  if (party.some((v) => v.task.kind === 'away')) return no('Someone you chose is already away.');
  if (state.villagers.filter((v) => v.task.kind !== 'away').length - party.length < 2) return no('At least two villagers must stay behind.');
  const s = draftOf(state);
  s.expeditions.push({ id: s.nextId++, site, members: party.map((v) => v.id), returnDay: s.day + def.days });
  for (const v of s.villagers) {
    if (!members.includes(v.id)) continue;
    if (v.task.kind === 'deliver') s.stock[v.task.good] += v.task.qty;
    v.task = { kind: 'away' };
    v.path = [];
    v.leg = 0;
  }
  return { ok: true, state: s, text: `Back in ${def.days} day${def.days > 1 ? 's' : ''}.` };
}
