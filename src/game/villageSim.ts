/**
 * The living village: who walks where, what is made, who buys it.
 *
 * `advanceVillage` takes one draft, runs fixed 0.1 s steps on it and returns it, so
 * the caller's old state is never touched. All lookups go through the Layout cache.
 */
import { COMMON_LEVEL, retrain } from './callings';
import { HANDS, BUILDINGS, CROPS, DAY_SECONDS, DAYS_PER_SEASON, GOODS, OFF_SEASON_GROWTH, RANKS, RECIPES, TRAVELLERS, TRAVELLER_KINDS } from './data';
import { checkGoal, startDay } from './dailyLife';
import { findPath } from './pathfinding';
import { hash2, pickWeighted, rand, randInt } from './rng';
import { darkness, isStorage, mealsInStock, rankOf, recipesFor, seasonOf, storageCap } from './rules';
import { draftOf } from './state';
import type {
  Building, BuildingLinks, GameState, GoodId, GoodsMap, Layout, RecipeId, SeasonId, SimEvent, Task, Traveller, Villager, Walker,
} from './types';
import {
  carryLimit, farmPower, insightPower, MAX_LEVEL, saleBonus, techSum, tiring, walkSpeed, workPower, xpToNext,
} from './villagers';
import { layoutOf, tileAt, tileX, tileY, WORLD } from './world';

export const STEP = 0.1;
const HOURS_PER_SECOND = 24 / DAY_SECONDS;
const MAX_TRAVELLERS = 140;

/** Kept back in the store for building work before anyone may sell or use it. */
const KEEP: GoodsMap = { wood: 40, planks: 40, iron: 20, tools: 10, blades: 6, plates: 10 };

/** Days of food the store holds back from shops and workshops. */
const RESERVE_DAYS = 4;

const outputCap = (b: Building): number => (b.crop ? 40 : 16) + b.level * 4;
const shopCap = (b: Building): number => 6 + b.level * 3;
const amount = (goods: GoodsMap, g: GoodId): number => goods[g] ?? 0;
const add = (goods: GoodsMap, g: GoodId, n: number): void => {
  goods[g] = Math.max(0, (goods[g] ?? 0) + n);
};
const totalOf = (goods: GoodsMap): number => {
  let n = 0;
  for (const g in goods) n += goods[g as GoodId] as number;
  return n;
};

// ---------------------------------------------------------------- the running simulation

interface Sim {
  s: GameState;
  l: Layout;
  events: SimEvent[];
  byId: Map<number, Building>;
  /** Working villagers by building, refilled every step. */
  staff: Map<number, Villager[]>;
  season: SeasonId;
  storages: Building[];
  shops: Building[];
  mods: { crop: number; sale: number; haul: number; work: number; traffic: number; stable: boolean; lanterns: number };
}

function openSim(s: GameState): Sim {
  const sum = (k: Parameters<typeof techSum>[1]): number => techSum(s, k);
  let traffic = 5 + sum('traffic');
  let lanterns = 0;
  let stable = false;
  for (const b of s.buildings) {
    traffic += (BUILDINGS[b.kind].traffic ?? 0) * (0.8 + b.level * 0.2);
    if (b.kind === 'lantern') lanterns++;
    if (b.kind === 'stable') stable = true;
  }
  return {
    s, l: layoutOf(s), events: [], season: seasonOf(s.day),
    byId: new Map(s.buildings.map((b) => [b.id, b])),
    staff: new Map(),
    storages: s.buildings.filter(isStorage),
    shops: s.buildings.filter((b) => BUILDINGS[b.kind].sells),
    mods: { crop: sum('cropSpeed'), sale: sum('sale'), haul: sum('haul'), work: sum('workSpeed'), traffic, stable, lanterns },
  };
}

export function advanceVillage(state: GameState, seconds: number): { state: GameState; events: SimEvent[] } {
  const s = draftOf(state);
  const sim = openSim(s);
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) step(sim, STEP);
  return { state: s, events: sim.events };
}

function step(sim: Sim, dt: number): void {
  const { s } = sim;
  const rankBefore = rankOf(s.renown);
  const beat = Math.floor((s.hour * DAY_SECONDS) / 24 / 0.5);
  s.hour += (dt * 24) / DAY_SECONDS;
  const newBeat = Math.floor((s.hour * DAY_SECONDS) / 24 / 0.5) !== beat;
  if (s.hour >= 24) {
    s.hour -= 24;
    s.day++;
    sim.season = seasonOf(s.day);
    sim.events.push({ kind: 'newDay' });
    if (s.day % DAYS_PER_SEASON === 0) sim.events.push({ kind: 'newSeason', season: sim.season });
    startDay(s, sim.events);
  }

  sim.staff.clear();
  for (const v of s.villagers) {
    if (v.task.kind !== 'work' || v.workId === null) continue;
    const crew = sim.staff.get(v.workId);
    if (crew) crew.push(v);
    else sim.staff.set(v.workId, [v]);
  }
  if (newBeat) {
    handOutErrands(sim);
    checkGoal(s, sim.events);
  }
  for (const v of s.villagers) moveVillager(sim, v, dt);
  for (const b of s.buildings) runBuilding(sim, b, dt);
  spawnTravellers(sim, dt);
  for (const t of s.travellers) moveTraveller(sim, t, dt);
  if (s.travellers.some((t) => t.wait < -900)) s.travellers = s.travellers.filter((t) => t.wait >= -900);

  const rank = rankOf(s.renown);
  if (rank > rankBefore) {
    const text = `${s.clanName} is now known as a ${RANKS[rank].name.toLowerCase()}. ${RANKS[rank].squads} squads may march.`;
    s.log.unshift({ day: s.day, text, tone: 'good' });
    sim.events.push({ kind: 'notice', text, tone: 'good' });
  }
}

// ---------------------------------------------------------------- walking

const here = (w: Walker): number => tileAt(Math.round(w.x), Math.round(w.y));

function setOut(sim: Sim, w: Walker, goal: number, grid: 'walk' | 'road'): boolean {
  const path = findPath(sim.l, here(w), goal, grid);
  if (!path) return false;
  w.path = path;
  w.leg = 0;
  return true;
}

/** Move along the path. Returns 'there', 'going', or 'blocked' when the land changed underfoot. */
function walk(sim: Sim, w: Walker, speed: number, grid: 'walk' | 'road', dt: number): 'there' | 'going' | 'blocked' {
  let left = speed * dt;
  while (w.leg < w.path.length) {
    const next = w.path[w.leg];
    const cost = grid === 'walk' ? sim.l.walk[next] : sim.l.road[next];
    if (cost === 0) return 'blocked';
    const dx = tileX(next) - w.x;
    const dy = tileY(next) - w.y;
    const gap = Math.abs(dx) + Math.abs(dy);
    const pace = left / (cost === 1 ? 1 : 1.7);
    // Screen right is +x or -y.
    if (gap > 0.01) w.dir = dx - dy >= 0 ? 1 : -1;
    if (gap > pace) {
      w.x += (dx / gap) * pace;
      w.y += (dy / gap) * pace;
      return 'going';
    }
    w.x += dx;
    w.y += dy;
    left -= gap * (cost === 1 ? 1 : 1.7);
    w.leg++;
  }
  return 'there';
}

// ---------------------------------------------------------------- villagers

const IDLE = (wait: number): Task => ({ kind: 'idle', wait });
const doorOf = (sim: Sim, id: number): number => sim.l.links.get(id)?.door ?? -1;

function goalOf(sim: Sim, v: Villager): number {
  const t = v.task;
  switch (t.kind) {
    case 'toWork': return v.workId === null ? -1 : doorOf(sim, v.workId);
    case 'toHome': return doorOf(sim, v.homeId);
    case 'fetch': return doorOf(sim, t.from);
    case 'deliver': return doorOf(sim, t.to);
    default: return -1;
  }
}

/** Start walking for the current task; give up for a moment when there is no way. */
function begin(sim: Sim, v: Villager, task: Task): void {
  const was = v.task;
  v.task = task;
  if (setOut(sim, v, goalOf(sim, v), 'walk')) return;
  const load = task.kind === 'deliver' ? task : was.kind === 'deliver' ? was : null;
  if (load) add(sim.s.stock, load.good, load.qty);
  v.path = [];
  v.leg = 0;
  if (task.kind === 'toHome') v.task = { kind: 'rest' };
  else v.task = IDLE(2 + rand(sim.s));
}

function moveVillager(sim: Sim, v: Villager, dt: number): void {
  const { s } = sim;
  const task = v.task;
  switch (task.kind) {
    case 'away':
      return;
    case 'rest': {
      const home = sim.byId.get(v.homeId);
      const link = sim.l.links.get(v.homeId);
      const comfort = 1 + (link ? link.bonus.recovery + Math.min(0.4, link.charm * 0.03) : 0) + ((home?.level ?? 1) - 1) * 0.25;
      v.stamina += (dt * 100 * comfort * (s.hungry ? 0.6 : 1)) / 13;
      if (v.stamina >= 100) {
        v.stamina = 100;
        v.task = IDLE(0);
      }
      return;
    }
    case 'work': {
      v.deeds.hours += dt * HOURS_PER_SECOND;
      v.stamina -= (dt * 100 * tiring(v)) / 75;
      if (v.stamina < 10) return begin(sim, v, { kind: 'toHome' });
      const b = v.workId === null ? undefined : sim.byId.get(v.workId);
      // A stalled workshop's crew lends a hand with the carrying.
      if (!b || isStalled(sim, b)) v.task = IDLE(0.6);
      return;
    }
    case 'idle': {
      v.stamina = Math.min(100, v.stamina + dt * 0.8);
      if (v.path.length > v.leg) {
        if (walk(sim, v, 0.9, 'walk', dt) === 'blocked') v.path = [];
      }
      if (task.wait > 0) {
        v.task = IDLE(task.wait - dt);
        return;
      }
      if (v.stamina < 20) return begin(sim, v, { kind: 'toHome' });
      const b = v.workId === null ? undefined : sim.byId.get(v.workId);
      if (b && !isStalled(sim, b)) return begin(sim, v, { kind: 'toWork' });
      if (rand(s) < 0.12) stroll(sim, v);
      v.task = IDLE(0.5 + rand(s));
      return;
    }
    default:
      break;
  }

  if (task.kind === 'fetch' || task.kind === 'deliver') v.deeds.hours += dt * HOURS_PER_SECOND;
  v.stamina = Math.max(0, v.stamina - (dt * 100 * tiring(v)) / 130);
  const status = walk(sim, v, walkSpeed(v) * (sim.mods.stable ? 1.12 : 1), 'walk', dt);
  if (status === 'going') return;
  if (status === 'blocked') return begin(sim, v, task);

  if (task.kind === 'toHome') v.task = { kind: 'rest' };
  else if (task.kind === 'toWork') v.task = { kind: 'work' };
  else if (task.kind === 'fetch') {
    const from = sim.byId.get(task.from);
    const shelf = !from ? {} : isStorage(from) ? s.stock : from.output;
    const qty = Math.min(task.qty, Math.floor(amount(shelf, task.good)));
    if (qty <= 0) v.task = IDLE(0);
    else {
      add(shelf, task.good, -qty);
      begin(sim, v, { kind: 'deliver', to: task.to, good: task.good, qty });
    }
  } else if (task.kind === 'deliver') {
    const to = sim.byId.get(task.to);
    add(!to || isStorage(to) ? s.stock : to.input, task.good, task.qty);
    v.deeds.hauled += task.qty;
    gainXp(sim, v, 1.2, 'might');
    v.task = IDLE(0);
  }
}

function stroll(sim: Sim, v: Villager): void {
  const x = Math.round(v.x) + randInt(sim.s, -3, 3);
  const y = Math.round(v.y) + randInt(sim.s, -3, 3);
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD || sim.l.walk[tileAt(x, y)] !== 1) return;
  setOut(sim, v, tileAt(x, y), 'walk');
}

export function gainXp(sim: { s: GameState; events: SimEvent[] }, v: Villager, xp: number, stat: 'might' | 'agility' | 'wit' | 'craft'): void {
  v.xp += xp;
  while (v.xp >= xpToNext(v.level) && v.level < (v.calling ? COMMON_LEVEL : MAX_LEVEL)) {
    v.xp -= xpToNext(v.level);
    v.level++;
    if (v.calling) {
      retrain(sim.s, v);
      continue;
    }
    v.stats[stat]++;
    const all = ['might', 'agility', 'wit', 'craft'] as const;
    v.stats[all[randInt(sim.s, 0, 3)]]++;
    sim.events.push({ kind: 'levelUp', x: v.x, y: v.y, name: v.name });
  }
}

// ---------------------------------------------------------------- carrying

/** Work that cannot go on: nothing to use, or nowhere to put the result. */
function isStalled(sim: Sim, b: Building): boolean {
  const def = BUILDINGS[b.kind];
  if (def.role === 'raw') return totalOf(b.output) >= outputCap(b);
  if (def.role !== 'workshop') return false;
  if (b.making) return totalOf(b.output) >= outputCap(b);
  return totalOf(b.output) >= outputCap(b) || chooseRecipe(sim, b) === null;
}

interface Want {
  to: Building;
  good: GoodId;
  qty: number;
  urgency: number;
}

const shelfKey = (building: number, good: GoodId): string => `${building}:${good}`;

/** Twice a second: match shortages with stock and send free hands. */
function handOutErrands(sim: Sim): void {
  const { s } = sim;
  const hands = s.villagers.filter((v) => v.task.kind === 'idle' && v.stamina >= 20);
  if (!hands.length || !sim.storages.length) return;

  const coming = new Map<string, number>();
  const leaving = new Map<string, number>();
  const note = (map: Map<string, number>, key: string, n: number): void => void map.set(key, (map.get(key) ?? 0) + n);
  const pooled = 0;
  for (const v of s.villagers) {
    const t = v.task;
    if (t.kind !== 'fetch' && t.kind !== 'deliver') continue;
    const to = sim.byId.get(t.to);
    note(coming, shelfKey(to && isStorage(to) ? pooled : t.to, t.good), t.qty);
    if (t.kind === 'fetch') {
      const from = sim.byId.get(t.from);
      note(leaving, shelfKey(from && isStorage(from) ? pooled : t.from, t.good), t.qty);
    }
  }

  const cap = storageCap(s);
  const mouths = s.villagers.length;
  const larderLow = mealsInStock(s) < mouths * RESERVE_DAYS;
  const makers = new Map<GoodId, { b: Building; left: number }[]>();
  for (const b of s.buildings) {
    for (const key in b.output) {
      const g = key as GoodId;
      const left = Math.floor(amount(b.output, g)) - (leaving.get(shelfKey(b.id, g)) ?? 0);
      if (left <= 0 || doorOf(sim, b.id) < 0) continue;
      const row = makers.get(g);
      if (row) row.push({ b, left });
      else makers.set(g, [{ b, left }]);
    }
  }
  // Shops may not sell what the store keeps for building. Workshops may dip into it, or tools would never get made.
  const spare = (g: GoodId, shop: boolean): number => {
    const free = Math.floor(s.stock[g]) - (leaving.get(shelfKey(pooled, g)) ?? 0) - Math.round((KEEP[g] ?? 0) * (shop ? 1 : 0.4));
    if (GOODS[g].food > 0) return larderLow ? 0 : Math.min(free, Math.floor((mealsInStock(s) - mouths * RESERVE_DAYS) / GOODS[g].food));
    return free;
  };

  const wants: Want[] = [];
  const ask = (to: Building, good: GoodId, limit: number, urgency: number): void => {
    const missing = limit - amount(to.input, good) - (coming.get(shelfKey(to.id, good)) ?? 0);
    if (missing >= Math.min(3, limit)) wants.push({ to, good, qty: Math.floor(missing), urgency: urgency * (missing / limit) });
  };
  for (const b of s.buildings) {
    const def = BUILDINGS[b.kind];
    if (doorOf(sim, b.id) < 0) continue;
    if (def.role === 'workshop') {
      for (const r of recipesFor(s, b)) for (const g in RECIPES[r].inputs) ask(b, g as GoodId, Math.max(8, amount(RECIPES[r].inputs, g as GoodId) * 4), 2);
    } else if (def.sells) for (const g of def.sells) ask(b, g, shopCap(b), b.kind === 'market' ? 0.7 : 2.4);
  }
  // The store tops up building goods and food before anything is used or sold.
  const depot = sim.storages[0];
  for (const [good] of makers) {
    const room = cap - s.stock[good] - (coming.get(shelfKey(pooled, good)) ?? 0);
    if (room < 1) continue;
    const short = GOODS[good].food > 0 && larderLow ? 40 : (KEEP[good] ?? 0) - s.stock[good] - (coming.get(shelfKey(pooled, good)) ?? 0);
    if (short > 0) wants.push({ to: depot, good, qty: Math.min(room, short), urgency: 5 });
    wants.push({ to: depot, good, qty: Math.floor(room), urgency: 0.1 });
  }
  wants.sort((a, b) => b.urgency - a.urgency);

  const doorX = (id: number): number => tileX(doorOf(sim, id));
  const doorY = (id: number): number => tileY(doorOf(sim, id));
  const between = (x: number, y: number, id: number): number => Math.abs(x - doorX(id)) + Math.abs(y - doorY(id));
  const nearestStorage = (x: number, y: number): Building => sim.storages.reduce((a, b) => (between(x, y, b.id) < between(x, y, a.id) ? b : a));

  for (const want of wants) {
    if (!hands.length) return;
    const toStore = isStorage(want.to);
    let from: Building | null = null;
    let row: { b: Building; left: number } | null = null;
    let best = Infinity;
    for (const m of makers.get(want.good) ?? []) {
      if (m.left <= 0 || m.b.id === want.to.id) continue;
      // Do not run to the store for a single sheaf while the field is still filling.
      if (toStore && want.urgency < 1 && m.left < 4) continue;
      const d = toStore ? -m.left : between(doorX(want.to.id), doorY(want.to.id), m.b.id) - Math.min(m.left, 8);
      if (d < best) {
        best = d;
        from = m.b;
        row = m;
      }
    }
    let supply = row ? row.left : 0;
    if (!toStore) {
      const free = spare(want.good, !!BUILDINGS[want.to.kind].sells);
      if (free > 0) {
        const store = nearestStorage(doorX(want.to.id), doorY(want.to.id));
        const d = between(doorX(want.to.id), doorY(want.to.id), store.id) - Math.min(free, 8);
        if (d < best) {
          from = store;
          row = null;
          supply = free;
        }
      }
    }
    if (!from || supply <= 0) continue;

    const fx = doorX(from.id);
    const fy = doorY(from.id);
    let who = 0;
    for (let i = 1; i < hands.length; i++) {
      if (Math.abs(hands[i].x - fx) + Math.abs(hands[i].y - fy) < Math.abs(hands[who].x - fx) + Math.abs(hands[who].y - fy)) who = i;
    }
    const v = hands[who];
    const qty = Math.min(carryLimit(v) + sim.mods.haul, supply, want.qty);
    if (qty < 1) continue;
    const to = toStore ? nearestStorage(fx, fy) : want.to;
    if (doorOf(sim, to.id) < 0) continue;
    hands[who] = hands[hands.length - 1];
    hands.pop();
    if (row) row.left -= qty;
    else note(leaving, shelfKey(pooled, want.good), qty);
    begin(sim, v, { kind: 'fetch', from: from.id, to: to.id, good: want.good, qty });
  }
}

// ---------------------------------------------------------------- production

function chooseRecipe(sim: Sim, b: Building): RecipeId | null {
  let best: RecipeId | null = null;
  let least = Infinity;
  for (const id of recipesFor(sim.s, b)) {
    const r = RECIPES[id];
    let ready = true;
    for (const g in r.inputs) if (amount(b.input, g as GoodId) < (r.inputs[g as GoodId] as number)) ready = false;
    if (!ready) continue;
    // Left to itself a workshop first fills the store's own needs, then makes whatever the village holds least of.
    const stored = sim.s.stock[r.output] + amount(b.output, r.output);
    const need = KEEP[r.output] ?? 0;
    const held = stored < need ? stored / need - 1 : (stored + amount(b.input, r.output)) / r.qty;
    if (held < least) {
      least = held;
      best = id;
    }
  }
  return best;
}

const levelBoost = (b: Building): number => 1 + (b.level - 1) * 0.2;

function runBuilding(sim: Sim, b: Building, dt: number): void {
  const { s } = sim;
  const def = BUILDINGS[b.kind];
  const crew = sim.staff.get(b.id);
  const link = sim.l.links.get(b.id);
  if (!link) return;
  const pace = HANDS * (s.hungry ? 0.7 : 1) * (1 + sim.mods.work) * levelBoost(b);

  if (b.crop) return growCrop(sim, b, crew, link, pace, dt);
  if (!crew) return;

  if (def.gathers) {
    if (totalOf(b.output) >= outputCap(b)) return;
    for (const v of crew) b.progress += (dt * workPower(v, def.stat) * pace * (1 + link.bonus.speed)) / def.gathers.seconds;
    while (b.progress >= 1) {
      b.progress -= 1;
      deliverMade(sim, b, def.gathers.good, def.gathers.qty);
    }
  } else if (def.role === 'workshop') {
    if (totalOf(b.output) >= outputCap(b)) return;
    if (!b.making) {
      b.making = chooseRecipe(sim, b);
      if (!b.making) return;
      const r = RECIPES[b.making];
      for (const g in r.inputs) add(b.input, g as GoodId, -(r.inputs[g as GoodId] as number));
    }
    const r = RECIPES[b.making];
    const water = b.kind === 'mill' && link.nearWater ? 0.3 : 0;
    for (const v of crew) b.progress += (dt * workPower(v, def.stat) * pace * (1 + link.bonus.speed + water)) / r.seconds;
    if (b.progress >= 1) {
      b.progress = 0;
      b.making = null;
      deliverMade(sim, b, r.output, r.qty);
    }
  }
  if (def.insight) for (const v of crew) s.insight += (dt * def.insight * insightPower(v) * HANDS * levelBoost(b) * (1 + link.bonus.insight + Math.min(0.3, link.charm * 0.02))) / 9;
  const lesson = def.training ? 5 * def.training * levelBoost(b) * (1 + link.bonus.training) : 1;
  for (const v of crew) gainXp(sim, v, dt * 0.5 * lesson, def.training && rand(s) < 0.5 ? 'agility' : def.stat);
}

function growCrop(sim: Sim, b: Building, crew: Villager[] | undefined, link: BuildingLinks, pace: number, dt: number): void {
  if (!b.crop || totalOf(b.output) >= outputCap(b)) return;
  const crop = CROPS[b.crop];
  // Untended fields still creep along.
  let care = 0.25;
  if (crew) for (const v of crew) {
    care += farmPower(v) * 0.75;
    gainXp(sim, v, dt * 0.5, 'might');
  }
  const season = crop.seasons.includes(sim.season) ? 1 : OFF_SEASON_GROWTH;
  const water = link.nearWater ? 0.25 : 0;
  b.progress += (dt * care * season * pace * (1 + sim.mods.crop + water)) / (crop.growDays * DAY_SECONDS);
  if (b.progress < 1) return;
  b.progress = 0;
  const heavy = crop.yield * (1 + link.bonus.yield + Math.min(0.3, link.charm * 0.02));
  deliverMade(sim, b, crop.good, Math.floor(heavy + rand(sim.s)));
}

function deliverMade(sim: Sim, b: Building, good: GoodId, qty: number): void {
  const { s } = sim;
  s.totals.made[good] = (s.totals.made[good] ?? 0) + qty;
  // Iron goes straight back to the forge that needs it, up to a working supply.
  const usesOwn = recipesFor(s, b).some((r) => RECIPES[r].at === b.kind && RECIPES[r].inputs[good]);
  const keep = usesOwn ? Math.min(qty, Math.max(0, 8 - amount(b.input, good))) : 0;
  if (keep > 0) add(b.input, good, keep);
  if (qty > keep) add(b.output, good, qty - keep);
  sim.events.push({ kind: 'made', x: b.x, y: b.y, good, qty });
}

// ---------------------------------------------------------------- travellers

/** Travellers expected in a day at the present hour, for the simulation and the interface. */
export function trafficPerDay(s: GameState, base: number, lanterns: number): number {
  const night = darkness(s.hour);
  const lamplight = Math.min(0.6, lanterns * 0.06);
  const hourly = 1.25 * (1 - night) + (0.3 + lamplight) * night;
  const festival = s.festivalUntil >= s.day ? 2.2 : 1;
  const snow = seasonOf(s.day) === 'winter' ? 0.8 : 1;
  return Math.min(160, (base + Math.sqrt(s.renown) * 0.75) * hourly * festival * snow);
}

function spawnTravellers(sim: Sim, dt: number): void {
  const { s, l } = sim;
  if (s.travellers.length >= MAX_TRAVELLERS) return;
  if (rand(s) > (trafficPerDay(s, sim.mods.traffic, sim.mods.lanterns) * dt) / DAY_SECONDS) return;
  const rank = rankOf(s.renown);
  const kind = pickWeighted(s, TRAVELLER_KINDS, (k) => (TRAVELLERS[k].rank <= rank ? TRAVELLERS[k].weight : 0));
  if (!kind) return;
  const def = TRAVELLERS[kind];
  const gate = l.gates[rand(s) < 0.5 ? 0 : 1];
  s.travellers.push({
    id: s.nextId++, kind, look: randInt(s, 0, 1 << 24), x: tileX(gate), y: tileY(gate), path: [], leg: 0, dir: 1,
    purse: Math.round(randInt(s, def.purse[0], def.purse[1]) * (1 + rank * 0.12)), visits: def.visits,
    target: null, wait: 0, seen: [], mood: 'plain', leaving: false,
  });
}

const wantsFrom = (t: Traveller, b: Building): GoodId[] =>
  (BUILDINGS[b.kind].sells as GoodId[]).filter((g) => TRAVELLERS[t.kind].wants.includes(g) && amount(b.input, g) >= 1);

function moveTraveller(sim: Sim, t: Traveller, dt: number): void {
  const { l } = sim;
  if (t.wait > 0) {
    t.wait -= dt;
    if (t.wait <= 0 && t.target !== null) shop(sim, t);
    return;
  }
  if (t.target === null && !t.leaving) {
    const next = t.visits > 0 ? chooseShop(sim, t) : null;
    if (next && setOut(sim, t, doorOf(sim, next.id), 'road')) t.target = next.id;
    else {
      t.leaving = true;
      const gate = hash2(t.id, 1, 7) < 0.5 ? l.gates[0] : l.gates[1];
      if (!setOut(sim, t, gate, 'road')) t.wait = -999;
      return;
    }
  }
  const status = walk(sim, t, 1.45 + hash2(t.id, 2, 7) * 0.5, 'road', dt);
  if (status === 'going') return;
  if (status === 'blocked') {
    const goal = t.leaving ? l.gates[0] : doorOf(sim, t.target ?? -1);
    if (setOut(sim, t, goal, 'road')) return;
    if (t.leaving) t.wait = -999;
    t.target = null;
    t.leaving = true;
    if (!setOut(sim, t, l.gates[0], 'road')) t.wait = -999;
    return;
  }
  if (t.leaving) t.wait = -999;
  else t.wait = 1.1 + hash2(t.id, t.visits, 7) * 1.4;
}

function chooseShop(sim: Sim, t: Traveller): Building | null {
  return pickWeighted(sim.s, sim.shops, (b) => {
    const link = sim.l.links.get(b.id) as BuildingLinks;
    if (!link.onRoad || t.seen.includes(b.id) || !isOpen(sim, b) || !wantsFrom(t, b).length) return 0;
    const far = Math.abs(tileX(link.door) - t.x) + Math.abs(tileY(link.door) - t.y);
    return ((1 + Math.max(0, link.charm) * 0.08) * b.level * 0.5 + 1) / (6 + far);
  });
}

/** A shop opens while someone minds it. A keeper on a break leaves the shutters up. */
const isOpen = (sim: Sim, b: Building): boolean => sim.staff.has(b.id);

export function priceAt(s: GameState, b: Building, link: BuildingLinks, good: GoodId, keeper: Villager | undefined, techBonus: number): number {
  const festival = s.festivalUntil >= s.day ? 0.15 : 0;
  const more = techBonus + link.bonus.sale + Math.max(-0.1, Math.min(0.4, link.charm * 0.015)) + (b.level - 1) * 0.08 + (keeper ? saleBonus(keeper) : 0) + festival;
  return Math.max(1, Math.round(GOODS[good].price * (1 + more)));
}

function shop(sim: Sim, t: Traveller): void {
  const { s } = sim;
  const b = sim.byId.get(t.target as number);
  t.target = null;
  t.visits--;
  if (!b) return;
  t.seen = [...t.seen, b.id];
  const link = sim.l.links.get(b.id) as BuildingLinks;
  const keeper = sim.staff.get(b.id)?.[0];
  let spent = 0;
  const basket = keeper ? wantsFrom(t, b).sort((x, y) => GOODS[y].price - GOODS[x].price) : [];
  for (const good of basket) {
    const price = priceAt(s, b, link, good, keeper, sim.mods.sale);
    for (let n = 0; n < 3 && price <= t.purse && amount(b.input, good) >= 1; n++) {
      add(b.input, good, -1);
      t.purse -= price;
      spent += price;
      s.totals.sales++;
      s.renown += 0.12;
    }
  }
  if (!spent) {
    t.mood = 'sad';
    return;
  }
  t.mood = 'happy';
  s.coins += spent;
  b.earned += spent;
  s.totals.earned += spent;
  if (keeper) {
    keeper.deeds.sold += spent;
    gainXp(sim, keeper, 1.5, 'wit');
  }
  sim.events.push({ kind: 'sale', x: b.x, y: b.y, coins: spent });
}
