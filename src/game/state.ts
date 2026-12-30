/** Creating, copying, saving, loading and migrating a game. */
import {
  BUILDINGS, CLAN_COLOURS, CLAN_IDS, CLANS, CROPS, EXPEDITIONS, FAMILY_NAMES, FORMATIONS, GEAR, GIVEN_NAMES, GOOD_IDS, GOODS, RANKS, RECIPES, TECHS, TRAIT_IDS, TRAITS, MAX_LEVEL,
} from './data';
import { CHALLENGE_IDS, CHALLENGES } from './challenges';
import { OLD_PLACES } from './atlas';
import { callBack, callLeaders } from './arrivals';
import { asCommon, CALLINGS, retrain } from './callings';
import { HEROES, OLD_NAMES } from './heroes';
import { rankOf } from './rules';
import { pick, rand, randInt } from './rng';
import type { Building, BuildingId, ChallengeId, ExpeditionId, GameState, GearSlot, GoodId, HeroId, ProvinceState, StatId, Villager } from './types';
import { HOME_PLOT, TILES, startingTiles, WORLD } from './world';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'shogun-hamlet:save';
const LESSON_KEY = 'shogun-hamlet:lesson';
const BEFORE_KEY = 'shogun-hamlet:before-refit';

// ---------------------------------------------------------------- new game

export function newBuilding(id: number, kind: BuildingId, x: number, y: number): Building {
  const crop = kind === 'paddy' ? 'rice' : kind === 'field' ? 'buckwheat' : null;
  return { id, kind, x, y, level: 1, input: {}, output: {}, progress: 0, crop, recipe: null, making: null, earned: 0, flip: false };
}

export function newVillager(state: GameState, homeId: number, x: number, y: number, skilled = 0): Villager {
  const taken = new Set([...state.villagers, ...state.waiting].map((v) => v.name));
  const free = GIVEN_NAMES.filter((n) => !taken.has(n));
  let name = pick(state, free.length ? free : GIVEN_NAMES);
  // Once the short names run out people go by both, and only a crowd needs numbers.
  if (taken.has(name)) name = `${pick(state, FAMILY_NAMES)} ${name}`;
  const base = name;
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
  const stat = (): number => randInt(state, 3, 7) + randInt(state, 0, skilled);
  const first = pick(state, TRAIT_IDS);
  const traits = [first];
  if (rand(state) < 0.35) {
    const second = pick(state, TRAIT_IDS);
    if (second !== first) traits.push(second);
  }
  return {
    id: state.nextId++, name, calling: null, from: null, look: randInt(state, 0, 1 << 24), x, y, path: [], leg: 0, dir: 1, homeId, workId: null,
    stats: { might: stat(), agility: stat(), wit: stat(), craft: stat() },
    level: 1, xp: 0, stamina: 100, traits, hero: null,
    gear: { weapon: null, armor: null, mount: null, pet: null },
    squad: false, gifts: 0, deeds: { hours: 0, hauled: 0, sold: 0, wins: 0 }, task: { kind: 'idle', wait: rand(state) * 2 },
  };
}

export function newProvinces(): Record<string, ProvinceState> {
  const out: Record<string, ProvinceState> = {};
  for (const id of CLAN_IDS) {
    out[id] = { owned: false, relation: Math.round(10 - CLANS[id].temper * 50), tribute: 0, gifted: -99, truceUntil: 0, weakened: 0, sent: false };
  }
  return out;
}

const emptyStock = (): Record<GoodId, number> => Object.fromEntries(GOOD_IDS.map((g) => [g, 0])) as Record<GoodId, number>;

export function newGame(seed: number, clanName = 'Hinata', clanColour = CLAN_COLOURS[0]): GameState {
  const state: GameState = {
    version: SAVE_VERSION, seed, rng: seed | 0, nextId: 1, cycle: 1, clanName, clanColour,
    day: 0, hour: 7, coins: 700, renown: 0, insight: 0,
    stock: { ...emptyStock(), rice: 40, wood: 50, planks: 8 },
    tiles: startingTiles(), layoutRev: 1,
    plots: Array.from({ length: 9 }, (_, i) => i === HOME_PLOT),
    buildings: [], villagers: [], travellers: [], techs: [], gear: { bambooSpear: 1 },
    requests: [], caravan: null, expeditions: [], provinces: newProvinces(), raid: null,
    festivalUntil: -1, lastFestival: -99, hungry: false, goal: 0, formation: 'arrowhead',
    log: [{ day: 0, text: 'You arrive with five villagers, a cart of rice and a letter of title.', tone: 'plain' }],
    records: [],
    totals: { sales: 0, earned: 0, made: {}, expeditions: 0, requests: 0, battlesWon: 0, battlesLost: 0 },
    challenge: null, beaten: {}, visitor: null, lesson: null,
    settings: { sfx: true, music: false, sheetArt: true, autoSkills: false },
    auto: { on: false, reserve: 100, work: true, captains: true, settle: true, trade: true, study: true, build: true, upgrade: true, land: true, trips: true, festival: true, raids: false },
    asIs: false, famed: 0, waiting: [], atlas: 2,
  };
  const manor = newBuilding(state.nextId++, 'manor', 38, 40);
  const house = newBuilding(state.nextId++, 'house', 35, 40);
  state.buildings.push(manor, house);
  // Three people with names, and two pairs of hands.
  for (let i = 0; i < 5; i++) {
    const v = newVillager(state, i < 4 ? manor.id : house.id, 36 + i, 42);
    state.villagers.push(i < 3 ? v : asCommon(v));
  }
  return state;
}

/** Start over in the same islands with veterans, techniques and harder rivals. */
export function newGamePlus(old: GameState): GameState {
  const next = newGame((old.seed * 31 + 17) & 0x7fffffff, old.clanName, old.clanColour);
  next.cycle = old.cycle + 1;
  next.coins += 600 * old.cycle;
  next.techs = old.techs.filter((t) => TECHS[t].requires.length === 0);
  next.settings = { ...old.settings };
  next.auto = { ...old.auto };
  next.records = old.records;
  const veterans = old.villagers.filter((v) => !v.calling).sort((a, b) => b.level - a.level).slice(0, 2);
  veterans.forEach((v, i) => {
    const slot = next.villagers[i];
    next.villagers[i] = { ...slot, name: v.name, from: v.from, look: v.look, stats: { ...v.stats }, level: Math.max(1, Math.floor(v.level / 2)), traits: [...v.traits], hero: v.hero, gear: { ...v.gear } };
  });
  next.log = [{ day: 0, text: `Cycle ${next.cycle}. Two veterans walk beside you, and the rival clans have grown.`, tone: 'plain' }];
  return next;
}

// ---------------------------------------------------------------- drafts

/**
 * A copy whose entities can be edited without touching the original.
 * Tiles, tasks, paths and traits are shared, so replace those rather than editing them.
 */
export function draftOf(state: GameState): GameState {
  return {
    ...state,
    stock: { ...state.stock },
    plots: state.plots.slice(),
    buildings: state.buildings.map((b) => ({ ...b, input: { ...b.input }, output: { ...b.output } })),
    villagers: state.villagers.map((v) => ({ ...v, stats: { ...v.stats }, gear: { ...v.gear }, deeds: { ...v.deeds } })),
    travellers: state.travellers.map((t) => ({ ...t })),
    techs: state.techs.slice(),
    gear: { ...state.gear },
    waiting: state.waiting.slice(),
    requests: state.requests.slice(),
    caravan: state.caravan && { ...state.caravan, offers: state.caravan.offers.map((o) => ({ ...o })) },
    expeditions: state.expeditions.slice(),
    provinces: Object.fromEntries(Object.entries(state.provinces).map(([k, p]) => [k, { ...p }])),
    log: state.log.slice(),
    records: state.records.slice(),
    totals: { ...state.totals, made: { ...state.totals.made } },
    beaten: { ...state.beaten },
    settings: { ...state.settings },
    auto: { ...state.auto },
  };
}

// ---------------------------------------------------------------- saving

/** Run-length text for the tile overlay: "0x120 1x84 …". */
export function packTiles(tiles: Uint8Array): string {
  const runs: string[] = [];
  for (let i = 0; i < tiles.length; ) {
    let j = i + 1;
    while (j < tiles.length && tiles[j] === tiles[i]) j++;
    runs.push(`${tiles[i]}x${j - i}`);
    i = j;
  }
  return runs.join(' ');
}

export function unpackTiles(text: string): Uint8Array {
  const tiles = new Uint8Array(TILES);
  let at = 0;
  for (const run of text.split(' ')) {
    const [value, count] = run.split('x').map(Number);
    if (!Number.isInteger(value) || !Number.isInteger(count) || value < 0 || value > 2 || count < 1) throw new Error('The map in this save is damaged.');
    tiles.fill(value, at, at + count);
    at += count;
  }
  if (at !== TILES) throw new Error('The map in this save is the wrong size.');
  return tiles;
}

export const serialise = (state: GameState): string => JSON.stringify({ ...state, tiles: packTiles(state.tiles), travellers: [] });

type RawSave = Record<string, unknown>;
export type Migration = (save: RawSave) => RawSave;

/**
 * MIGRATIONS[n] turns a version-n save into version n+1. When the save format
 * changes, raise SAVE_VERSION and add the step here; older saves climb one at a time.
 */
export const MIGRATIONS: Record<number, Migration> = {};

export function migrate(save: RawSave, steps: Record<number, Migration> = MIGRATIONS, target = SAVE_VERSION): RawSave {
  let current = save;
  let version = typeof current.version === 'number' ? current.version : 0;
  if (version > target) throw new Error('This save comes from a newer version of the game.');
  while (version < target) {
    const step = steps[version];
    if (!step) throw new Error(`No way to upgrade a version ${version} save.`);
    current = { ...step(current), version: version + 1 };
    version++;
  }
  return current;
}

const isObject = (v: unknown): v is RawSave => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const list = (v: unknown): RawSave[] => (Array.isArray(v) ? v.filter(isObject) : []);

function readGoods(v: unknown): Partial<Record<GoodId, number>> {
  const out: Partial<Record<GoodId, number>> = {};
  if (isObject(v)) for (const g of GOOD_IDS) if (num(v[g], 0) > 0) out[g] = num(v[g], 0);
  return out;
}

/** Copy only fields the current game knows, keeping defaults for missing or mistyped ones. */
function overlay<T extends object>(base: T, raw: RawSave): T {
  const out = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(base)) {
    const mine = out[key];
    const theirs = raw[key];
    if (theirs === undefined || mine === null) {
      if (theirs !== undefined) out[key] = theirs;
    } else if (theirs === null) {
      // Nothing where something belongs: keep what a new game has.
    } else if (typeof theirs === typeof mine && Array.isArray(theirs) === Array.isArray(mine) && (typeof theirs !== 'number' || Number.isFinite(theirs))) {
      out[key] = theirs;
    }
  }
  return out as T;
}

/** Text to a playable state. Throws a readable Error when the text is not a save. */
export function deserialise(text: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That text is not a Shogun Hamlet save.');
  }
  if (!isObject(parsed) || typeof parsed.tiles !== 'string') throw new Error('That text is not a Shogun Hamlet save.');
  const raw = migrate(parsed);
  const fresh = newGame(num(raw.seed, 1));
  const state = overlay(fresh, { ...raw, tiles: undefined });
  state.version = SAVE_VERSION;
  state.tiles = unpackTiles(raw.tiles as string);
  state.stock = { ...emptyStock(), ...readGoods(raw.stock) };
  state.settings = overlay(fresh.settings, isObject(raw.settings) ? raw.settings : {});
  state.auto = overlay(fresh.auto, isObject(raw.auto) ? raw.auto : {});
  const totals = isObject(raw.totals) ? raw.totals : {};
  state.totals = { ...overlay(fresh.totals, totals), made: readGoods(totals.made) };
  state.plots = fresh.plots.map((open, i) => open || (Array.isArray(raw.plots) && raw.plots[i] === true));
  state.clanColour = /^#[0-9a-f]{6}$/i.test(state.clanColour) ? state.clanColour : CLAN_COLOURS[0];

  state.buildings = list(raw.buildings)
    .filter((b) => typeof b.kind === 'string' && b.kind in BUILDINGS)
    .map((b) => {
      const made = overlay(newBuilding(num(b.id, 0), b.kind as BuildingId, num(b.x, 0), num(b.y, 0)), b);
      return {
        ...made,
        level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(made.level))),
        input: readGoods(b.input),
        output: readGoods(b.output),
        crop: made.crop && made.crop in CROPS ? made.crop : null,
        recipe: made.recipe && made.recipe in RECIPES ? made.recipe : null,
        making: made.making && made.making in RECIPES ? made.making : null,
      };
    })
    .filter((b) => b.id > 0 && b.x >= 0 && b.y >= 0 && b.x + BUILDINGS[b.kind].size <= WORLD && b.y + BUILDINGS[b.kind].size <= WORLD);
  if (!state.buildings.some((b) => b.kind === 'manor')) throw new Error('This save has no manor.');
  const ids = new Set(state.buildings.map((b) => b.id));
  const manor = state.buildings.find((b) => b.kind === 'manor') as Building;

  const blank = fresh.villagers[0];
  const slots: GearSlot[] = ['weapon', 'armor', 'mount', 'pet'];
  const person = (v: RawSave): Villager => {
    const made = overlay(blank, v);
    const gear = isObject(v.gear) ? v.gear : {};
    const stats = isObject(v.stats) ? v.stats : {};
    // Saves from before deeds were counted start everyone at nothing.
    const deeds = isObject(v.deeds) ? v.deeds : {};
    const away = isObject(v.task) && v.task.kind === 'away';
    const carrying = isObject(v.task) && v.task.kind === 'deliver' ? v.task : null;
    // Goods on someone's back go to the store, since errands restart after a load.
    if (carrying && typeof carrying.good === 'string' && carrying.good in GOODS) state.stock[carrying.good as GoodId] += num(carrying.qty, 0);
    return {
      ...made,
      id: num(v.id, 0),
      workId: typeof v.workId === 'number' && ids.has(v.workId) ? v.workId : null,
      homeId: ids.has(made.homeId) ? made.homeId : manor.id,
      stats: Object.fromEntries((['might', 'agility', 'wit', 'craft'] as StatId[]).map((s) => [s, num(stats[s], 4)])) as Record<StatId, number>,
      traits: made.traits.filter((t) => t in TRAITS),
      calling: typeof v.calling === 'string' && v.calling in CALLINGS ? (v.calling as Villager['calling']) : null,
      name: OLD_NAMES[made.name] !== undefined && OLD_NAMES[made.name] === v.hero ? HEROES[OLD_NAMES[made.name]].name : made.name,
      from: typeof v.from === 'string' ? CLANS[OLD_PLACES[v.from]]?.province ?? v.from : null,
      hero: typeof v.hero === 'string' && v.hero in HEROES ? (v.hero as Villager['hero']) : null,
      gear: Object.fromEntries(slots.map((s) => [s, typeof gear[s] === 'string' && GEAR[gear[s]]?.slot === s ? gear[s] : null])) as Villager['gear'],
      deeds: { hours: num(deeds.hours, 0), hauled: num(deeds.hauled, 0), sold: num(deeds.sold, 0), wins: num(deeds.wins, 0) },
      path: [],
      leg: 0,
      x: Math.min(WORLD - 1, Math.max(0, made.x)),
      y: Math.min(WORLD - 1, Math.max(0, made.y)),
      task: away ? { kind: 'away' as const } : { kind: 'idle' as const, wait: 0 },
    };
  };
  state.villagers = list(raw.villagers).map(person);
  state.waiting = list(raw.waiting).map(person);
  if (!state.villagers.length) throw new Error('This save has no villagers.');
  // Buildings once had room for more workers. The longest serving keep their posts.
  const crews = new Map<number, number>();
  for (const v of state.villagers) {
    if (v.workId === null) continue;
    const n = (crews.get(v.workId) ?? 0) + 1;
    crews.set(v.workId, n);
    if (n > BUILDINGS[(state.buildings.find((b) => b.id === v.workId) as Building).kind].workers) v.workId = null;
  }
  // Everybody had a name once. Heroes, captains and the most practised keep theirs.
  if (!list(raw.villagers).some((v) => 'calling' in v)) {
    const weight = (v: Villager): number => (v.hero ? 1e6 : 0) + (v.squad ? 1e5 : 0) + v.level * 10 + Object.values(v.gear).filter(Boolean).length;
    const keep = new Set([...state.villagers].sort((a, b) => weight(b) - weight(a) || a.id - b.id).slice(0, RANKS[rankOf(state.renown)].names).map((v) => v.id));
    state.villagers = state.villagers.map((v) => (keep.has(v.id) || v.hero || v.squad ? v : asCommon(v)));
  }
  for (const v of state.villagers) retrain(state, v);
  if (typeof raw.famed !== 'number') state.famed = rankOf(state.renown);
  state.travellers = [];
  state.techs = state.techs.filter((t) => t in TECHS);
  state.gear = Object.fromEntries(Object.entries(state.gear).filter(([g, n]) => g in GEAR && num(n, 0) > 0));
  const provinces = isObject(raw.provinces) ? raw.provinces : {};
  state.provinces = Object.fromEntries(
    Object.entries(newProvinces()).map(([id, p]) => [id, overlay(p, isObject(provinces[id]) ? (provinces[id] as RawSave) : {})]),
  );
  state.raid = isObject(raw.raid) && typeof raw.raid.clan === 'string' && raw.raid.clan in CLANS
    ? { clan: raw.raid.clan, day: num(raw.raid.day, state.day), payoff: num(raw.raid.payoff, 0) } : null;
  state.challenge = isObject(raw.challenge) && typeof raw.challenge.id === 'string' && raw.challenge.id in CHALLENGES
    ? { id: raw.challenge.id as ChallengeId, until: num(raw.challenge.until, state.day) } : null;
  const beaten = isObject(raw.beaten) ? raw.beaten : {};
  state.beaten = Object.fromEntries(CHALLENGE_IDS.filter((c) => num(beaten[c], 0) > 0).map((c) => [c, num(beaten[c], 0)]));
  state.visitor = isObject(raw.visitor) && typeof raw.visitor.hero === 'string' && raw.visitor.hero in HEROES
    ? { hero: raw.visitor.hero as HeroId, until: num(raw.visitor.until, state.day), coins: num(raw.visitor.coins, 0) } : null;
  state.lesson = typeof raw.lesson === 'number' && raw.lesson >= 0 ? Math.floor(raw.lesson) : null;
  state.requests = list(raw.requests).filter((r) => typeof r.good === 'string' && r.good in GOODS).map((r) => ({
    id: num(r.id, 0), patron: String(r.patron), good: r.good as GoodId, qty: num(r.qty, 1), coins: num(r.coins, 0), renown: num(r.renown, 0), due: num(r.due, 0),
  }));
  state.caravan = isObject(raw.caravan)
    ? {
        until: num(raw.caravan.until, 0),
        offers: list(raw.caravan.offers).map((o) => ({
          gear: typeof o.gear === 'string' && o.gear in GEAR ? o.gear : null,
          good: typeof o.good === 'string' && o.good in GOODS ? (o.good as GoodId) : null,
          qty: num(o.qty, 1), coins: num(o.coins, 0), sold: o.sold === true,
        })).filter((o) => o.gear || o.good),
      }
    : null;
  state.expeditions = list(raw.expeditions).filter((e) => typeof e.site === 'string' && e.site in EXPEDITIONS).map((e) => ({
    id: num(e.id, 0), site: e.site as ExpeditionId, members: Array.isArray(e.members) ? e.members.filter((m): m is number => typeof m === 'number') : [], returnDay: num(e.returnDay, 0),
  }));
  const travelling = new Set(state.expeditions.flatMap((e) => e.members));
  for (const v of state.villagers) if (v.task.kind === 'away' && !travelling.has(v.id)) v.task = { kind: 'idle', wait: 0 };
  state.log = list(raw.log).map((e) => ({ day: num(e.day, 0), text: String(e.text), tone: e.tone === 'good' || e.tone === 'bad' ? e.tone : 'plain' as const }));
  state.records = list(raw.records).map((r) => ({
    year: num(r.year, 1), coins: num(r.coins, 0), renown: num(r.renown, 0), villagers: num(r.villagers, 0), provinces: num(r.provinces, 0), score: num(r.score, 0),
  }));
  if (!(state.formation in FORMATIONS)) state.formation = 'arrowhead';
  state.nextId = Math.max(state.nextId, 1, ...state.buildings.map((b) => b.id + 1), ...state.villagers.map((v) => v.id + 1), ...state.waiting.map((v) => v.id + 1));
  // Newcomers were once turned away for good when every name was taken. They have come back.
  if (raw.waiting === undefined && state.lesson === null) callBack(state);
  const edition = num(raw.atlas, 0);
  if (edition < 1 && state.lesson === null) callLeaders(state);
  if (edition < 2) {
    // Kelantan and Sabah have somebody and something else to offer since the other states were drawn.
    if (!state.villagers.some((v) => v.hero === 'siti')) state.provinces.padangSeroja.sent = false;
    for (const v of state.villagers) if (v.hero === 'waja' && v.gear.weapon === 'keris') v.gear.weapon = 'barong';
  }
  state.atlas = 2;
  return state;
}

/** False when the browser refuses storage, so the interface can say so. */
export function saveLocal(state: GameState): boolean {
  try {
    localStorage.setItem(state.lesson === null ? SAVE_KEY : LESSON_KEY, serialise(state));
    return true;
  } catch {
    return false;
  }
}

/** Null when there is no save; throws when there is one that cannot be read. */
export function loadLocal(key = SAVE_KEY): GameState | null {
  let text: string | null;
  try {
    text = localStorage.getItem(key);
  } catch {
    return null;
  }
  return text ? deserialise(text) : null;
}

/** The village as it was before it was made smaller, in case the player wants it back. False when it could not be stored. */
export function keepBefore(state: GameState | null): boolean {
  try {
    if (state) localStorage.setItem(BEFORE_KEY, serialise(state));
    else localStorage.removeItem(BEFORE_KEY);
    return true;
  } catch {
    return false;
  }
}
export const hasBefore = (): boolean => {
  try {
    return localStorage.getItem(BEFORE_KEY) !== null;
  } catch {
    return false;
  }
};
export const loadBefore = (): GameState | null => {
  try {
    return loadLocal(BEFORE_KEY);
  } catch {
    return null;
  }
};

/** The lessons are kept apart, so they can be played again without touching the real village. */
export const loadLesson = (): GameState | null => {
  try {
    return loadLocal(LESSON_KEY);
  } catch {
    return null;
  }
};
export function dropLesson(): void {
  try {
    localStorage.removeItem(LESSON_KEY);
  } catch { /* Nothing was stored. */ }
}

/** Forget the village, for somebody who starts over. */
export function dropSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch { /* Nothing was stored. */ }
}

/** Move a save that cannot be read out of the way instead of overwriting it. */
export function setAside(): void {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    if (text) localStorage.setItem(`${SAVE_KEY}:unread`, text);
  } catch {
    // Storage is refused, so there is nothing to keep.
  }
}
