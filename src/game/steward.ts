/**
 * The steward: runs the village for a player who would rather watch.
 * It only ever uses the player's own commands, so it pays every price and obeys every rule,
 * and it never pulls anything down, changes gear or spends below the coins it was told to keep.
 */
import { letIn, nameRoom, worth } from './arrivals';
import { atPost, called, named } from './callings';
import * as command from './commands';
import type { Price } from './commands';
import { maxSquads, payRaiders } from './campaign';
import { BUILDINGS, COMBOS, EXPEDITION_IDS, EXPEDITIONS, GEAR, GEAR_IDS, GOODS, MAX_LEVEL, TECH_IDS, TECHS } from './data';
import { bedCount, mealsInStock, rankOf, roomFor } from './rules';
import type { AutoJob, Building, BuildingId, CropId, GameState, GearSlot, Result, Villager } from './types';
import { appetite, heroSpecOf, squadPower, workPower } from './villagers';
import { gapBetween, Ground, HIGHWAY_Y, inWorld, layoutOf, Overlay, plotOf, sizeOf, tileAt, WORLD } from './world';

export const AUTO_JOBS: Record<AutoJob, { name: string; note: string }> = {
  work: { name: 'Give people work', note: 'Free villagers take empty posts. About one in four stays free to carry goods.' },
  captains: { name: 'Captains', note: 'Muster and arm captains, and train them at the dojo.' },
  settle: { name: 'Welcome settlers', note: 'When there is a bed and enough food.' },
  trade: { name: 'Trade', note: 'Deliver patrons’ orders, and buy food from caravans when it runs low.' },
  study: { name: 'Study', note: 'Learn the cheapest technique that is open.' },
  build: { name: 'Build', note: 'Put up farms, homes, workshops and shops, and the roads between them.' },
  upgrade: { name: 'Improve buildings', note: 'With coins and planks to spare.' },
  land: { name: 'Buy land', note: 'When the village has filled what it has.' },
  trips: { name: 'Expeditions', note: 'Send two free villagers when the work can spare them.' },
  festival: { name: 'Festivals', note: 'Hold one whenever the people are ready.' },
  raids: { name: 'Pay off raiders', note: 'Leave this off if you want to fight them yourself.' },
};
export const AUTO_JOB_IDS = Object.keys(AUTO_JOBS) as AutoJob[];
export const RESERVES = [0, 100, 1000, 5000];

/** Runs of one turn, in order: people first, then income, then spending. */
const TURN: AutoJob[] = ['raids', 'captains', 'work', 'trade', 'settle', 'study', 'land', 'build', 'upgrade', 'trips', 'festival'];

class Desk {
  readonly news: string[] = [];
  constructor(public s: GameState) {}

  /** Carry out a command if it is allowed; say so in the report when there is something to say. */
  do(r: Result, news = ''): boolean {
    if (!r.ok) return false;
    this.s = r.state;
    if (news) this.news.push(news);
    return true;
  }
  get purse(): number { return this.s.coins - this.s.auto.reserve; }
  affords(price: Price, times = 1): boolean {
    return this.purse >= price.coins * times && command.shortfall(this.s, price) === null;
  }
}

/** One turn of the steward's work. Pure: the state passed in is left alone. */
export function runSteward(state: GameState): { state: GameState; news: string[] } {
  const desk = new Desk(state);
  if (state.auto.on) for (const job of TURN) if (state.auto[job]) JOBS[job](desk);
  return { state: desk.s, news: desk.news };
}

const lower = (text: string): string => text.toLowerCase();
const atHome = (v: Villager): boolean => v.task.kind !== 'away';
const eats = (s: GameState): number => s.villagers.reduce((n, v) => n + appetite(v), 0);
const daysOfFood = (s: GameState): number => mealsInStock(s) / Math.max(1, eats(s));
/** About one in four keeps the goods moving. */
export const portersWanted = (s: GameState): number => Math.max(1, Math.round(s.villagers.length * 0.25));

const JOBS: Record<AutoJob, (d: Desk) => void> = {
  raids(d) {
    if (d.s.raid && d.purse >= d.s.raid.payoff) d.do(payRaiders(d.s), 'Paid the raiders to leave.');
  },
  captains(d) {
    muster(d);
    arm(d);
    const sent = command.trainCaptains(d.s);
    if (sent.ok) d.do(sent, sent.text);
  },
  work: fillPosts,
  trade(d) {
    for (const r of d.s.requests) {
      const meals = GOODS[r.good].food * r.qty;
      if (meals && mealsInStock(d.s) - meals < eats(d.s) * 1.5) continue;
      d.do(command.fillRequest(d.s, r.id), `Delivered an order: ${r.coins} coins.`);
    }
    d.s.caravan?.offers.forEach((o, i) => {
      if (o.good && GOODS[o.good].food && !o.sold && daysOfFood(d.s) < 2 && d.purse >= o.coins) d.do(command.buyOffer(d.s, i), `Bought ${o.qty} ${lower(GOODS[o.good].name)} from the caravan.`);
    });
  },
  settle(d) {
    const next = named(d.s).length < nameRoom(d.s) && [...d.s.waiting].sort((a, b) => worth(b) - worth(a))[0];
    if (next && d.do(letIn(d.s, next.id), `${next.name} came in from the gate.`)) return;
    if (command.settlerProblem(d.s) || daysOfFood(d.s) < 1.6 || d.purse < command.settlerCost(d.s) * 1.3) return;
    const r = command.welcomeSettler(d.s);
    if (r.ok) d.do(r, r.text);
  },
  study(d) {
    const open = TECH_IDS.filter((t) => command.studyProblem(d.s, t) === null).sort((a, b) => TECHS[a].insight - TECHS[b].insight)[0];
    if (open && d.purse >= TECHS[open].coins * 1.2) d.do(command.study(d.s, open), `Learned ${lower(TECHS[open].name)}.`);
  },
  land(d) {
    // Along the highway first, where travellers pass.
    // One plot early on, and more only once the village has filled what it has.
    const owned = d.s.plots.filter(Boolean).length;
    if (owned > 1 && d.s.buildings.length < owned * 20) return;
    const plot = [5, 3, 7, 1, 8, 6, 2, 0].find((p) => command.plotProblem(d.s, p) === null);
    if (plot !== undefined && d.purse >= command.plotCost(d.s) * 1.3) d.do(command.buyPlot(d.s, plot), 'Bought new land.');
  },
  build: raise,
  upgrade(d) {
    const worth = d.s.buildings.filter((b) => b.level < MAX_LEVEL && (BUILDINGS[b.kind].workers > 0 || b.kind === 'house' || b.kind === 'storehouse'));
    // Homes wait until the workplaces are two levels ahead.
    const turn = (b: Building): number => b.level + (b.kind === 'house' ? 2 : 0);
    worth.sort((a, b) => turn(a) - turn(b) || b.earned - a.earned || a.id - b.id);
    const b = worth.find((o) => {
      const price = command.upgradePrice(o);
      // Planks are wanted for new buildings first.
      return d.affords(price, 2.5) && d.s.stock.planks >= (price.goods.planks ?? 0) + (d.s.auto.build ? 14 : 0);
    });
    if (b) d.do(command.upgrade(d.s, b.id), `${BUILDINGS[b.kind].name} improved to level ${b.level + 1}.`);
  },
  trips(d) {
    const { s } = d;
    if (s.expeditions.length || daysOfFood(s) < 1) return;
    const free = s.villagers.filter((v) => v.workId === null && atHome(v) && !v.squad && v.stamina > 50).sort((a, b) => b.level + b.stats.agility - a.level - a.stats.agility);
    if (free.length - 2 < Math.max(1, portersWanted(s) - 1)) return;
    const party = free.slice(0, 2);
    const skill = party.reduce((n, v) => n + v.level + v.stats.agility, 0) / 2;
    const site = [...EXPEDITION_IDS].reverse().find((e) => EXPEDITIONS[e].rank <= rankOf(s.renown) && EXPEDITIONS[e].danger - skill * 0.008 < 0.2);
    if (site) d.do(command.sendExpedition(s, site, party.map((v) => v.id)), `${party.map(called).join(' and ')} left for ${EXPEDITIONS[site].name}.`);
  },
  festival(d) {
    const price = command.festivalPrice(d.s);
    if (d.affords(price, 2) && daysOfFood(d.s) > 3) d.do(command.holdFestival(d.s), 'Held a festival.');
  },
};

// ---------------------------------------------------------------- people

/** Which posts matter most when hands are short. */
const PRIORITY: Partial<Record<BuildingId, number>> = {
  paddy: 0, lumberCamp: 1, teaShop: 2, mill: 3, inn: 3, field: 4, studyHall: 4, sawmill: 4, brewery: 5, market: 6, smithy: 6, mine: 6, armory: 7, shrine: 8, stable: 9,
};

/** People without a post beyond the porters a village needs. */
export const spareHands = (s: GameState): number => Math.max(0, s.villagers.filter((v) => v.workId === null && atHome(v)).length - portersWanted(s));

/** Posts nobody has taken. The dojo is left out: captains are sent there separately. */
export function openPosts(s: GameState): number {
  const crew = new Map<number, number>();
  for (const v of s.villagers) if (v.workId !== null) crew.set(v.workId, (crew.get(v.workId) ?? 0) + 1);
  return s.buildings.reduce((n, b) => n + (b.kind === 'dojo' ? 0 : Math.max(0, BUILDINGS[b.kind].workers - (crew.get(b.id) ?? 0))), 0);
}

/** Give every spare villager a post, the most useful posts first. */
export function employ(state: GameState): Result {
  const before = spareHands(state);
  if (!before) return { ok: false, why: 'Nobody is idle. The rest are porters, who carry goods.' };
  if (!openPosts(state)) return { ok: false, why: 'Every post is taken. Build more farms, workshops or shops.' };
  const d = new Desk(state);
  for (let left = before; left > 0;) {
    fillPosts(d);
    const now = spareHands(d.s);
    if (now === left) break;
    left = now;
  }
  const n = before - spareHands(d.s);
  return { ok: true, state: d.s, text: `${n} ${n === 1 ? 'person' : 'people'} went to work.` };
}

function fillPosts(d: Desk): void {
  const crew = new Map<number, number>();
  for (const v of d.s.villagers) if (v.workId !== null) crew.set(v.workId, (crew.get(v.workId) ?? 0) + 1);
  const hungry = d.s.hungry || daysOfFood(d.s) < 2;
  // One of each trade before a second of any: a small village cannot staff everything it has.
  const running = new Map<BuildingId, number>();
  for (const b of d.s.buildings) if (crew.has(b.id)) running.set(b.kind, (running.get(b.kind) ?? 0) + 1);
  const open = d.s.buildings.flatMap((b) => {
    const { workers } = BUILDINGS[b.kind];
    const have = crew.get(b.id) ?? 0;
    // The dojo is for captains, who are sent there separately.
    if (b.kind === 'dojo' || have >= workers) return [];
    return [{ b, need: (PRIORITY[b.kind] ?? 5) + have * 10 + (running.get(b.kind) ?? 0) * (b.kind === 'paddy' ? 1 : 4) - (hungry && b.crop ? 20 : 0) }];
  }).sort((x, y) => x.need - y.need || x.b.id - y.b.id);
  let free = d.s.villagers.filter((v) => v.workId === null && atHome(v));
  // Goods pile up when too few carry them, so the least useful post gives somebody back.
  if (free.length < Math.floor(portersWanted(d.s) * 0.75)) {
    const least = d.s.buildings.filter((b) => crew.has(b.id) && b.kind !== 'dojo' && !(hungry && b.crop) && ((running.get(b.kind) ?? 0) > 1))
      .sort((a, b) => (running.get(b.kind) ?? 0) - (running.get(a.kind) ?? 0) || a.level - b.level || b.id - a.id)[0];
    const v = least && d.s.villagers.find((o) => o.workId === least.id && atHome(o));
    if (v) d.do(command.assign(d.s, v.id, null), `${called(v)} left the ${lower(BUILDINGS[least.kind].name)} to carry goods.`);
    return;
  }
  for (const { b } of open.slice(0, 4)) {
    if (free.length <= portersWanted(d.s)) return;
    const { stat, name } = BUILDINGS[b.kind];
    const worth = (v: Villager): number => workPower(atPost(v, b.kind), stat);
    const best = free.reduce((a, v) => (worth(v) > worth(a) ? v : a));
    if (d.do(command.assign(d.s, best.id, b.id), `${called(best)} works at the ${lower(name)}.`)) free = free.filter((v) => v.id !== best.id);
  }
}

/** A captain for every squad allowed, once the village can spare the thought. */
function muster(d: Desk): void {
  const { s } = d;
  const led = s.villagers.filter((v) => v.squad).length;
  if (led >= maxSquads(s) || s.villagers.length < 7 + led) return;
  const pick = s.villagers.filter((v) => !v.calling && !v.squad && atHome(v)).sort((a, b) => squadPower(heroSpecOf(s, b)) - squadPower(heroSpecOf(s, a)))[0];
  if (pick && armoury(d, pick, 'weapon')) d.do(command.setSquad(d.s, pick.id, true), `${pick.name} leads a squad.`);
}

function arm(d: Desk): void {
  const bare = d.s.villagers.filter((v) => v.squad && atHome(v)).flatMap((v) => (['weapon', 'armor'] as const).filter((k) => !v.gear[k]).map((k) => ({ v, k })))[0];
  if (bare) armoury(d, bare.v, bare.k);
}

/** Fill an empty slot with the best thing in the store, or the best that a quarter of the purse will make. */
function armoury(d: Desk, v: Villager, slot: GearSlot): boolean {
  if (v.gear[slot]) return true;
  const worth = (id: string): number => (GEAR[id].attack ?? 0) + (GEAR[id].defence ?? 0);
  const all = GEAR_IDS.filter((id) => GEAR[id].slot === slot).sort((a, b) => worth(b) - worth(a));
  let id = all.find((g) => d.s.gear[g] > 0);
  if (!id) {
    id = all.find((g) => command.gearLock(d.s, g) === null && d.affords(GEAR[g].cost, 4));
    if (!id || !d.do(command.makeGear(d.s, id))) return false;
  }
  return d.do(command.equip(d.s, v.id, slot, id), `${v.name} was given a ${lower(GEAR[id].name)}.`);
}

// ---------------------------------------------------------------- building

/** The order a young village grows in. Whatever the player has already built counts towards it. */
const OPENING: BuildingId[] = [
  'paddy', 'lumberCamp', 'paddy', 'mill', 'teaShop', 'house', 'studyHall', 'paddy', 'field', 'house', 'sawmill', 'lantern', 'market', 'paddy', 'house', 'storehouse',
  'mine', 'smithy', 'sakura', 'house', 'field', 'paddy', 'teaShop', 'house', 'brewery', 'inn', 'paddy', 'house', 'pine', 'mill', 'paddy', 'house', 'armory', 'dojo', 'watchtower',
  'house', 'paddy', 'field', 'house', 'shrine', 'brewery', 'inn', 'paddy', 'house', 'lumberCamp', 'stable', 'house', 'paddy',
];
/** And what it adds, over and over, from then on. */
const GROWTH: BuildingId[] = [
  'house', 'paddy', 'house', 'field', 'teaShop', 'lantern', 'house', 'paddy', 'mill', 'house', 'sawmill', 'paddy', 'inn', 'house', 'storehouse', 'sakura', 'paddy', 'house',
  'brewery', 'field', 'house', 'studyHall', 'paddy', 'house', 'market', 'smithy', 'pine', 'paddy', 'house', 'armory', 'mine', 'house', 'dojo', 'lumberCamp', 'paddy', 'watchtower',
];
const MOST_BUILDINGS = 600;

function* wishes(): Generator<BuildingId> {
  yield* OPENING;
  for (;;) yield* GROWTH;
}

/** Kinds worth putting up next, most wanted first. */
function wanted(s: GameState): BuildingId[] {
  const have = new Map<BuildingId, number>();
  let posts = 0;
  for (const b of s.buildings) {
    have.set(b.kind, (have.get(b.kind) ?? 0) + 1);
    if (BUILDINGS[b.kind].workers && b.kind !== 'dojo') posts++;
  }
  const people = s.villagers.length;
  const spareBeds = bedCount(s) - people;
  if ((s.hungry || daysOfFood(s) < 2) && (have.get('paddy') ?? 0) < Math.ceil(people / 3)) return ['paddy'];
  // Captains come first, however few hands there are: a mat for each of them, arms and horses.
  const first: BuildingId[] = [];
  const captains = s.villagers.filter((v) => v.squad).length;
  if (captains > (have.get('dojo') ?? 0) * BUILDINGS.dojo.workers && command.lockedReason(s, 'dojo') === null) first.push('dojo');
  if (captains >= 4) for (const kind of ['armory', 'stable'] as const) if (!have.get(kind) && command.lockedReason(s, kind) === null) first.push(kind);
  // Empty buildings help nobody: find people for them before adding more.
  const bedsEnough = bedCount(s) >= roomFor(s) + (s.visitor ? 1 : 0);
  if (posts >= (people - captains) * 0.8 + 1) return spareBeds > 1 || bedsEnough ? first : [...first, 'house'];
  const out: BuildingId[] = [];
  let looked = 0;
  const enoughDojos = (have.get('dojo') ?? 0) * BUILDINGS.dojo.workers >= maxSquads(s);
  for (const kind of wishes()) {
    if (++looked > 1500 || out.length >= 5) break;
    const left = have.get(kind) ?? 0;
    if (left > 0) have.set(kind, left - 1);
    // Leave homes for later while there are beds standing empty.
    else if (!out.includes(kind) && !first.includes(kind) && command.lockedReason(s, kind) === null && !(kind === 'house' && (spareBeds > 3 || bedsEnough)) && !(kind === 'dojo' && enoughDojos)) out.push(kind);
  }
  return [...first, ...out];
}

function raise(d: Desk): void {
  if (d.s.buildings.length >= MOST_BUILDINGS) return;
  // The first side street, before the highway fills up.
  if (!hasSideStreet(d.s) && d.purse > 60) {
    const street = streets(d.s)[0];
    if (street && d.do(command.layRoad(d.s, street), 'Laid a road.')) return;
  }
  for (const kind of wanted(d.s)) {
    const price = command.buildPrice(d.s, kind);
    // Save up for a dear building, but do not wait on goods that something cheaper may help to make.
    if (d.purse < price.coins) return;
    if (command.shortfall(d.s, price)) continue;
    const site = closeSite(d, kind);
    if (!site) continue;
    if (d.purse < command.buildPrice(d.s, kind, ...site).coins) return;
    if (!d.do(command.build(d.s, kind, ...site, command.facesLeft(d.s, kind, ...site)), `Built a ${lower(BUILDINGS[kind].name)}.`)) continue;
    if (kind === 'field') plantField(d);
    return;
  }
}

function plantField(d: Desk): void {
  const field = d.s.buildings[d.s.buildings.length - 1];
  const crops: CropId[] = ['buckwheat', ...(d.s.techs.includes('teaCraft') ? ['tea' as const] : []), ...(d.s.techs.includes('fermenting') ? ['soy' as const] : [])];
  const grown = (c: CropId): number => d.s.buildings.filter((b) => b.crop === c && b.id !== field.id).length;
  const crop = crops.reduce((a, c) => (grown(c) < grown(a) ? c : a));
  if (crop !== field.crop) d.do(command.setCrop(d.s, field.id, crop));
}

/** Side streets run in every fifth column, which leaves room for two rows of buildings between them. */
const isStreet = (x: number): boolean => x % 5 === 1;

const hasSideStreet = (s: GameState): boolean => {
  for (let i = 0; i < s.tiles.length; i++) if (s.tiles[i] === Overlay.road && Math.floor(i / WORLD) !== HIGHWAY_Y) return true;
  return false;
};

/** The best free spot beside a road, or any spot at all for work that needs no customers. */
export function findSite(s: GameState, kind: BuildingId, within: number, roadless = false): [number, number] | null {
  const layout = layoutOf(s);
  const size = sizeOf(kind);
  const home = s.buildings.find((b) => b.kind === 'manor') as Building;
  const partners = COMBOS.flatMap((c) => (c.target === kind ? [{ kind: c.partner, radius: c.radius }] : c.partner === kind ? [{ kind: c.target, radius: c.radius }] : []));
  const friends = partners.flatMap((p) => s.buildings.filter((b) => b.kind === p.kind).map((b) => ({ b, radius: p.radius })));
  const likesWater = kind === 'paddy' || kind === 'mill';
  let best: [number, number] | null = null;
  let least = Infinity;
  for (let y = 0; y <= WORLD - size; y++) {
    for (let x = 0; x <= WORLD - size; x++) {
      if (!s.plots[plotOf(x, y)] || layout.occupied[tileAt(x, y)] || isStreet(x) || (size === 2 && isStreet(x + 1))) continue;
      const far = Math.abs(x - home.x) * 0.7 + Math.abs(y - home.y);
      if (far > within || far - 14 >= least) continue;
      let onRoad = false;
      for (let k = 0; k < size; k++) {
        if ((y > 0 && layout.road[tileAt(x + k, y - 1)]) || (y + size < WORLD && layout.road[tileAt(x + k, y + size)]) || (x > 0 && layout.road[tileAt(x - 1, y + k)]) || (x + size < WORLD && layout.road[tileAt(x + size, y + k)])) onRoad = true;
      }
      if (!onRoad && !roadless) continue;
      if (command.siteProblem(s, kind, x, y)) continue;
      const here = { id: -1, kind, x, y } as Building;
      let score = far;
      const met = new Set<BuildingId>();
      for (const f of friends) if (!met.has(f.b.kind) && gapBetween(here, f.b) <= f.radius) met.add(f.b.kind);
      score -= Math.min(2, met.size) * 4;
      if (likesWater && layout.terrain.ground[tileAt(x, y)] !== Ground.water && nearWater(s, x, y, size)) score -= 6;
      if (score < least) {
        least = score;
        best = [x, y];
      }
    }
  }
  return best;
}

function nearWater(s: GameState, x: number, y: number, size: number): boolean {
  const { ground } = layoutOf(s).terrain;
  for (let dy = -2; dy < size + 2; dy++) for (let dx = -2; dx < size + 2; dx++) if (inWorld(x + dx, y + dy) && ground[tileAt(x + dx, y + dy)] === Ground.water) return true;
  return false;
}

/** A side street close to the manor beats a spot far down the highway, so look near home first and widen the ring. */
function closeSite(d: Desk, kind: BuildingId): [number, number] | null {
  for (const within of [13, 20, Infinity]) {
    const site = findSite(d.s, kind, within) ?? openSite(d, kind, within);
    if (site) return site;
  }
  return null;
}

/** Make room by laying more road, then look again. */
function openSite(d: Desk, kind: BuildingId, within: number): [number, number] | null {
  const loose = BUILDINGS[kind].gathers ? findSite(d.s, kind, within, true) : null;
  if (loose) return loose;
  for (const line of streets(d.s).slice(0, 5)) {
    const coins = line.reduce((n, i) => n + command.roadPrice(d.s, i), 0);
    if (d.purse < coins + command.buildPrice(d.s, kind).coins) continue;
    const laid = command.layRoad(d.s, line);
    if (!laid.ok) continue;
    const site = findSite(laid.state, kind, within);
    if (!site) continue;
    d.do(laid, 'Laid a road.');
    return site;
  }
  return BUILDINGS[kind].sells ? null : findSite(d.s, kind, within, true);
}

/** Every way a side street could start or grow by one block, nearest and cheapest first. */
function streets(s: GameState): number[][] {
  const layout = layoutOf(s);
  const { ground, height } = layout.terrain;
  const home = s.buildings.find((b) => b.kind === 'manor') as Building;
  const out: { line: number[]; score: number }[] = [];
  for (let x = 0; x < WORLD; x++) {
    if (!isStreet(x) || !layout.road[tileAt(x, HIGHWAY_Y)]) continue;
    for (const step of [-1, 1]) {
      let y = HIGHWAY_Y;
      while (inWorld(x, y + step) && layout.road[tileAt(x, y + step)]) y += step;
      const line: number[] = [];
      let dry = 0;
      // A block is four dry tiles; a river in the way is bridged.
      while (dry < 4 && line.length < 10 && inWorld(x, y + step)) {
        const i = tileAt(x, y + step);
        if (command.roadProblem(s, i) || Math.abs(height[i] - height[tileAt(x, y)]) > 1) break;
        line.push(i);
        if (ground[i] !== Ground.water) dry++;
        y += step;
      }
      while (line.length && ground[line[line.length - 1]] === Ground.water) line.pop();
      if (line.length < 2) continue;
      const coins = line.reduce((n, i) => n + command.roadPrice(s, i), 0);
      out.push({ line, score: Math.abs(x - home.x) * 0.7 + Math.abs(y - home.y) + coins / 12 });
    }
  }
  return out.sort((a, b) => a.score - b.score).map((o) => o.line);
}
