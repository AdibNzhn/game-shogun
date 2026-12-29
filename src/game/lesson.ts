/**
 * The lessons: a small village with three neighbours, played before the real game.
 * Each step says what to do, knows when it has been done, and hands over whatever it needs
 * so that nobody has to wait for coins.
 */
import { progressOf } from './dailyLife';
import { GEAR } from './data';
import { ownedProvinces } from './rules';
import { draftOf, newGame } from './state';
import type { BuildingId, GameState, GoodId } from './types';

/** What the interface is showing, for steps that ask the player to look at something. */
export interface Looking { panel: string | null; clan: string | null }

export interface LessonStep {
  title: string;
  text: string;
  /** Page elements to light up, the most particular first. */
  point: string[] | ((s: GameState) => string[]);
  done: (s: GameState, look: Looking) => boolean;
  /** Give the village what this step needs. Edits the draft. */
  start?: (s: GameState) => void;
  /** The only province that may be marched on, or talked round, in this step. */
  target?: string;
}

const staffed = (s: GameState, kind: BuildingId): boolean => s.buildings.some((b) => b.kind === kind && s.villagers.some((v) => v.workId === b.id));
const built = (s: GameState, kind: BuildingId): number => s.buildings.filter((b) => b.kind === kind).length;
const weapons = (s: GameState): number => Object.entries(s.gear).reduce((n, [g, q]) => n + (GEAR[g].slot === 'weapon' ? q : 0), 0) + s.villagers.filter((v) => v.gear.weapon).length;
const armed = (s: GameState): number => s.villagers.filter((v) => v.squad && v.gear.weapon).length;
const atLeast = (s: GameState, coins: number, stock: Partial<Record<GoodId, number>> = {}): void => {
  s.coins = Math.max(s.coins, coins);
  s.stock.rice = Math.max(s.stock.rice, 50);
  for (const g in stock) s.stock[g as GoodId] = Math.max(s.stock[g as GoodId], stock[g as GoodId] as number);
};
/** Captains below this level are brought up to it. */
const drill = (s: GameState, level: number): void => { for (const v of s.villagers) if (v.squad && v.level < level) { v.level = level; v.xp = 0; } };
const panel = (id: string): string => `#dock [data-a="${id}"]`;
const card = (id: string): string => `.card[data-a="${id}"]`;
const tab = (act: string, id: string): string => `[data-act="${act}"][data-a="${id}"][aria-pressed="false"]`;
const place = '#tool [data-act="confirmPlace"]';

export const LESSON: LessonStep[] = [
  { title: 'Lay a road', text: 'Travellers bring the money and they keep to roads. Open Build, choose Road, and drag four tiles away from the wide highway.',
    point: ['[data-act="road"]', panel('build')], done: (s) => progressOf(s, { kind: 'roads', count: 4 }) >= 4 },
  { title: 'Grow rice', text: 'Everyone eats every day. Build a rice paddy, then tap it and send somebody to work there.',
    point: ['[data-act="assignBest"]', place, card('paddy'), tab('buildTab', 'farm'), panel('build')], start: (s) => atLeast(s, 500, { planks: 20 }), done: (s) => staffed(s, 'paddy') },
  { title: 'Cut timber', text: 'Every building needs timber. Put a lumber camp close to the woods and give it a worker.',
    point: ['[data-act="assignBest"]', place, card('lumberCamp'), tab('buildTab', 'farm'), panel('build')], start: (s) => atLeast(s, 500, { planks: 20 }), done: (s) => staffed(s, 'lumberCamp') },
  { title: 'Open a tea shop', text: 'Shops turn goods into coins. Build a tea shop touching your road and give it a worker. A mill can make polished rice for it later; here is some to begin with.',
    point: ['[data-act="assignBest"]', place, card('teaShop'), tab('buildTab', 'shop'), panel('build')], start: (s) => atLeast(s, 600, { wood: 50, planks: 20, polishedRice: 30 }), done: (s) => staffed(s, 'teaShop') },
  { title: 'Make three sales', text: 'Villagers without a post carry goods to the shop by themselves. Press 4× and watch the coins come in. No sales? The shop needs a road to the highway.',
    point: ['[data-act="speed"][data-a="4"]'], start: (s) => atLeast(s, 300, { polishedRice: 30 }), done: (s) => s.totals.sales >= 3 },
  { title: 'Welcome a new family', text: 'More people means more hands. Build a farmhouse for the beds, then open People and welcome a settler.',
    point: (s) => (built(s, 'house') >= 2 ? ['[data-act="settle"]:not(.off)', panel('people')] : [place, card('house'), tab('buildTab', 'town'), panel('build')]), start: (s) => atLeast(s, 700, { wood: 50, planks: 20 }), done: (s) => s.villagers.length >= 6 && built(s, 'house') >= 2 },
  { title: 'Study a technique', text: 'A study hall gathers insight, and insight buys techniques: better tools, new weapons, new shops. This time the insight is a gift. Open Study and learn joinery.',
    point: ['[data-act="study"]', '[data-act="tech"][data-a="joinery"]', panel('study')], start: (s) => { atLeast(s, 500); s.insight = Math.max(s.insight, 40); }, done: (s) => s.techs.length > 0 },
  { title: 'Make weapons', text: 'The weapon decides the soldier: spears stop cavalry, bows wear down spears, swords cut down spears and ninja. Open People, then Gear, and make a short bow.',
    point: ['[data-act="makeGear"][data-a="shortBow"]', tab('peopleTab', 'gear'), panel('people')], start: (s) => { atLeast(s, 500, { planks: 20 }); s.gear.bambooSpear = Math.max(s.gear.bambooSpear ?? 0, 1); }, done: (s) => weapons(s) >= 2 && (s.gear.shortBow > 0 || s.villagers.some((v) => v.gear.weapon === 'shortBow')) },
  { title: 'Name two captains', text: 'Open a villager, tap Weapon and equip one, then press Lead a squad. Do it twice: one with the spear, one with the bow.',
    point: ['.slot.empty[data-a="weapon"][aria-pressed="false"]', '#body:has(.slot.empty[data-a="weapon"]) [data-act="equip"]', '[data-act="squad"][aria-pressed="false"]', '.card[data-act="villager"]:not(.cap)', tab('peopleTab', 'all'), panel('people')], done: (s) => armed(s) >= 2 },
  { title: 'Read the scout’s report', text: 'Open Clans and choose Reedmere. The report shows who they are, who beats them, what the weather does, and which formation wins.',
    point: ['.prov[data-a="sagiri"]', panel('clans')], start: (s) => drill(s, 5), target: 'sagiri', done: (_, l) => l.panel === 'clans' && l.clan === 'sagiri' },
  { title: 'Take Reedmere', text: 'An old soldier has drilled your captains for you. March, place your squads, and press Fight.',
    point: ['[data-act="march"]', '.prov[data-a="sagiri"]', panel('clans')], start: (s) => drill(s, 5), target: 'sagiri', done: (s) => s.provinces.sagiri.owned },
  { title: 'Send a gift', text: 'Not every province needs a war. Choose Fernhollow and send a gift to warm them up.',
    point: ['[data-act="envoy"]', '.prov[data-a="tobikuma"]', panel('clans')], start: (s) => atLeast(s, 600), target: 'tobikuma', done: (s) => s.provinces.tobikuma.gifted >= 0 || s.provinces.tobikuma.owned },
  { title: 'Agree a truce', text: 'Friendly clans will agree to a truce, and nobody raids during one. Ask Fernhollow for it.',
    point: ['[data-act="truce"]', '.prov[data-a="tobikuma"]', panel('clans')], start: (s) => atLeast(s, 600), target: 'tobikuma', done: (s) => s.provinces.tobikuma.truceUntil > s.day || s.provinces.tobikuma.owned },
  { title: 'Win them over', text: 'Send one more gift. When relations reach 85, ask Fernhollow to join you. In the real game this takes longer, and renown.',
    point: ['[data-act="pledge"]:not(.off)', '[data-act="envoy"]', '.prov[data-a="tobikuma"]', panel('clans')], start: (s) => atLeast(s, 600), target: 'tobikuma', done: (s) => s.provinces.tobikuma.owned },
  { title: 'Welcome a hero', text: 'Heroes have one gift that grows with their level, and one flaw that never leaves. Tetsuba is waiting: arrows hardly hurt his squad, but he walks slowly.',
    point: ['[data-act="welcomeHero"]', '#panel .close'], start: (s) => { s.visitor = { hero: 'tetsuba', until: s.day + 9999, coins: 0 }; }, done: (s) => s.villagers.some((v) => v.hero) },
  { title: 'Train at the dojo', text: 'Captains learn fastest in a dojo. Build one, then open People, Captains and send them to train.',
    point: (s) => (built(s, 'dojo') ? ['[data-act="trainAll"]:not(.off)', '[data-act="assignBest"]', tab('peopleTab', 'captains'), panel('people')] : [place, card('dojo'), tab('buildTab', 'town'), panel('build')]),
    start: (s) => { atLeast(s, 700, { wood: 60, planks: 30 }); for (const t of ['joinery', 'drill'] as const) if (!s.techs.includes(t)) s.techs.push(t); for (const v of s.villagers) if (v.hero) v.squad = true; }, done: (s) => staffed(s, 'dojo') },
  { title: 'Meet the steward', text: 'When there is too much to do, Auto does it for you. Press it, look at what it can take over, and turn it on.',
    point: ['[data-act="autoOn"]', '#panel .close', '#auto [data-a="auto"]'], start: (s) => atLeast(s, 500), done: (s) => s.auto.on },
  { title: 'Choose the right formation', text: 'Each formation beats one other. Shellstrand fights in crane wing. Open Clans, choose Shellstrand and pick the formation marked “Beats theirs”.',
    point: ['[data-act="formation"][data-a="stoneWall"]', '.prov[data-a="isohama"]', panel('clans')], start: (s) => drill(s, 8), target: 'isohama', done: (s) => s.formation === 'stoneWall' },
  { title: 'Take Shellstrand', text: 'The last one. In the battle, tap a captain and then an enemy to attack, or press Control and lead them yourself.',
    point: ['[data-act="march"]', '.prov[data-a="isohama"]', panel('clans')], start: (s) => drill(s, 8), target: 'isohama', done: (s) => ownedProvinces(s) >= 3 },
];

export const lessonStep = (s: GameState): LessonStep | null => (s.lesson === null ? null : LESSON[s.lesson] ?? null);

export function newLesson(clanName: string, clanColour: string): GameState {
  // The same map every time, so the text can rely on it.
  const s = newGame(LESSON_SEED, clanName, clanColour);
  s.lesson = 0;
  s.coins = 900;
  s.stock.planks = 24;
  s.log = [{ day: 0, text: 'An old steward offers to show you how a village is run.', tone: 'plain' }];
  return s;
}
const LESSON_SEED = 77;

/** Move on past every step already done. Null when nothing changed. */
export function advanceLesson(state: GameState, look: Looking): GameState | null {
  if (state.lesson === null || !LESSON[state.lesson]?.done(state, look)) return null;
  const s = draftOf(state);
  s.lesson = state.lesson + 1;
  LESSON[s.lesson]?.start?.(s);
  return s;
}

/** Why a province is closed to the player in this step, or null. */
export function lessonBars(s: GameState, clan: string, how: 'march' | 'pledge'): string | null {
  if (s.lesson === null) return null;
  if (lessonStep(s)?.target !== clan) return 'Follow the lesson first.';
  if (how === 'march' && clan === 'tobikuma') return 'Win this one with words.';
  if (how === 'pledge' && clan !== 'tobikuma') return 'This one has to be taken by the sword.';
  return null;
}

export const lessonOver = (s: GameState): boolean => s.lesson !== null && s.lesson >= LESSON.length;
