/**
 * Challengers: bands and beasts that turn up at the village and can be fought or left alone.
 * Beating one the first time wins a companion: a hero, or an animal that fights beside its owner.
 */
import type { ChallengeDef, ChallengeId, GameState, GearDef, HeroId, Result, SimEvent, Villager } from './types';
import { BUILDINGS, GEAR, GEAR_IDS } from './data';
import { becomeHero, HEROES } from './heroes';
import { pick, rand } from './rng';
import { bedCount, rankOf, seasonOf } from './rules';
import { draftOf, newVillager } from './state';
import { layoutOf, tileX, tileY } from './world';

export const CHALLENGES: Record<ChallengeId, ChallengeDef> = {
  boars: { name: 'The Trampling', foe: 'Wild boars', colour: '#7a5238', rank: 0, text: 'A sounder of boars has found the paddies and does not mean to share.', beast: 'boar', army: ['beast', 'beast'], boss: 'Old Splinter-Tusk', formation: 'arrowhead', terrain: 'plain',
    ignore: 'Crops lose some of their growth.', gear: 'boarPiglet' },
  umbrellas: { name: 'The Red Umbrella Gang', foe: 'Red Umbrellas', colour: '#b5313a', rank: 0, text: 'Highway robbers with matching parasols. They are very proud of the parasols.', army: ['militia', 'ninja', 'militia'], boss: 'Boss Karakasa', formation: 'looseLeaves', terrain: 'plain',
    ignore: 'They rob the road and take some of your coins.', hero: 'akane' },
  wolves: { name: 'The Moonless Pack', foe: 'Grey wolves', colour: '#5f6675', rank: 1, text: 'Something has been counting the villagers after dark.', beast: 'wolf', army: ['beast', 'beast', 'beast'], boss: 'White-Ear', formation: 'craneWing', terrain: 'forest', season: 'winter',
    ignore: 'They break into the store and eat some of the food.', gear: 'wolfPup' },
  bannerless: { name: 'The Man with No Banner', foe: 'Bannerless men', colour: '#4c4a58', rank: 1, text: 'A swordsman is sitting in the middle of the highway. He says he is waiting for somebody better than him.', army: ['samurai', 'militia', 'samurai'], boss: 'Raizo the Bannerless', formation: 'arrowhead', terrain: 'plain',
    ignore: 'He shrugs and walks on.', hero: 'raizo' },
  monkeys: { name: 'The Hot-Spring Troop', foe: 'Hot-spring monkeys', colour: '#a8674a', rank: 1, text: 'Forty monkeys want the bathhouse. There is no bathhouse. They do not believe you.', beast: 'monkey', army: ['beast', 'beast', 'beast'], boss: 'Grandfather Steam', formation: 'looseLeaves', terrain: 'mountain',
    ignore: 'They help themselves to timber and planks.', gear: 'springMonkey' },
  ironDrum: { name: 'Deserters of the Iron Drum', foe: 'Iron Drum', colour: '#6b5a2e', rank: 2, text: 'A regiment without a war has pitched its tents in your millet and is beating a drum about it.', army: ['samurai', 'archer', 'militia', 'archer'], boss: 'Captain Dorobei', formation: 'stoneWall', terrain: 'plain',
    ignore: 'They eat for a week and send no payment.', hero: 'genji' },
  lanterns: { name: 'The Paper Lantern Walk', foe: 'Lantern ghosts', colour: '#d9cfa8', rank: 2, text: 'A line of lanterns crosses the hill every night. Nobody is carrying them.', army: ['ninja', 'archer', 'ninja', 'archer'], boss: 'The Lady at the End', formation: 'craneWing', terrain: 'forest', weather: 'fog',
    ignore: 'Nobody sleeps well, and everyone is tired.', hero: 'yumeji' },
  oldScar: { name: 'Old Scar', foe: 'Mountain bears', colour: '#4a3428', rank: 3, text: 'The bear that the other bears move aside for.', beast: 'bear', army: ['beast', 'beast', 'beast'], boss: 'Old Scar', formation: 'stoneWall', terrain: 'mountain',
    ignore: 'Nobody dares go out for timber or ore for days.', gear: 'bearCub' },
  pirates: { name: 'The Broken Oar', foe: 'River pirates', colour: '#2f6f7a', rank: 3, text: 'They lost their boat in a card game and are walking until they win another.', army: ['gunner', 'militia', 'gunner', 'samurai'], boss: 'One-Oar Tamaki', formation: 'looseLeaves', terrain: 'coast',
    ignore: 'They charge you a toll for your own river.', hero: 'homura' },
};
export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[];

/** How strong they are, on the same scale as a clan's threat. */
export const challengeLevel = (state: GameState, id: ChallengeId): number =>
  1 + CHALLENGES[id].rank * 3 + (state.beaten[id] ?? 0) * 3 + Math.max(0, rankOf(state.renown) - CHALLENGES[id].rank) + (state.cycle - 1) * 8;

const EVERY = 9;

type Say = (text: string, tone: 'good' | 'bad' | 'plain') => void;

/** Once a day: old challengers lose patience, new ones may arrive, and so may a wandering hero. */
export function rollChallenge(s: GameState, events: SimEvent[]): void {
  const say: Say = (text, tone) => {
    s.log.unshift({ day: s.day, text, tone });
    events.push({ kind: 'notice', text, tone });
  };
  if (s.challenge && s.day > s.challenge.until) {
    shrugOff(s, s.challenge.id, say);
    s.challenge = null;
  }
  if (s.visitor && s.day > s.visitor.until) {
    say(`${HEROES[s.visitor.hero].name} could not wait any longer and took the road north.`, 'plain');
    s.visitor = null;
  }
  if (s.day < 8 || s.raid) return;
  if (!s.challenge && s.day % EVERY === 4 && rand(s) < 0.75) {
    const rank = rankOf(s.renown);
    const season = seasonOf(s.day);
    const open = CHALLENGE_IDS.filter((c) => CHALLENGES[c].rank <= rank && (!CHALLENGES[c].season || CHALLENGES[c].season === season));
    // Those never beaten come first, so companions are not left to luck.
    const fresh = open.filter((c) => !s.beaten[c]);
    if (open.length) {
      const id = pick(s, fresh.length ? fresh : open);
      s.challenge = { id, until: s.day + 3 };
      say(`${CHALLENGES[id].name}: ${CHALLENGES[id].text}`, 'plain');
    }
  } else if (!s.visitor && s.day % EVERY === 8 && rand(s) < 0.6) {
    const here = new Set(s.villagers.map((v) => v.hero));
    const promised = new Set(CHALLENGE_IDS.map((c) => CHALLENGES[c].hero));
    const free = (Object.keys(HEROES) as (keyof typeof HEROES)[]).filter((h) => !here.has(h) && !promised.has(h));
    if (free.length) {
      const hero = pick(s, free);
      s.visitor = { hero, until: s.day + 4, coins: 150 + rankOf(s.renown) * 200 };
      say(`${HEROES[hero].name} ${HEROES[hero].title} is at the gate and is thinking of staying.`, 'good');
    }
  }
}

function shrugOff(s: GameState, id: ChallengeId, say: Say): void {
  const lose = (goods: ('rice' | 'polishedRice' | 'soba' | 'wood' | 'planks')[], share: number): void => { for (const g of goods) s.stock[g] = Math.floor(s.stock[g] * (1 - share)); };
  switch (id) {
    case 'boars': for (const b of s.buildings) if (b.crop) b.progress *= 0.5; break;
    case 'umbrellas': case 'pirates': s.coins -= Math.min(400, Math.round(s.coins * 0.1)); break;
    case 'wolves': case 'ironDrum': lose(['rice', 'polishedRice', 'soba'], 0.2); break;
    case 'monkeys': lose(['wood', 'planks'], 0.3); break;
    case 'lanterns': for (const v of s.villagers) v.stamina = Math.min(v.stamina, 35); break;
    case 'oldScar': lose(['wood'], 0.4); break;
    case 'bannerless': break;
  }
  say(`${CHALLENGES[id].name} went unanswered. ${CHALLENGES[id].ignore}`, id === 'bannerless' ? 'plain' : 'bad');
}

/** What beating them brings home. Edits the draft and returns lines for the report. */
export function challengeReward(s: GameState, id: ChallengeId): { coins: number; renown: number; finds: string[]; lines: string[] } {
  const def = CHALLENGES[id];
  const level = challengeLevel(s, id);
  const first = !s.beaten[id];
  s.beaten[id] = (s.beaten[id] ?? 0) + 1;
  const finds: string[] = [];
  const lines: string[] = [];
  if (first && def.gear) {
    finds.push(def.gear);
    lines.push(`One of them follows you home. Give the ${GEAR[def.gear].name.toLowerCase()} to a captain and it will fight beside them.`);
  } else if (first && def.hero && !s.villagers.some((v) => v.hero === def.hero)) {
    joinHero(s, def.hero);
    lines.push(`${HEROES[def.hero].name} ${HEROES[def.hero].title} asks to join you.`);
  } else if (rand(s) < 0.5) finds.push(pick(s, GEAR_IDS.filter((g) => !GEAR[g].forged && !GEAR[g].land && GEAR[g].cost.coins <= 400 + level * 90)));
  for (const g of finds) s.gear[g] = (s.gear[g] ?? 0) + 1;
  return { coins: 60 + level * 45, renown: 8 + level * 3, finds, lines };
}

/** A hero moves in, bed or no bed. `s` is a draft. */
export function joinHero(s: GameState, hero: keyof typeof HEROES): number {
  const gate = layoutOf(s).gates[0];
  const home = { id: freeBed(s) };
  const v = becomeHero(newVillager(s, home.id, tileX(gate), tileY(gate)), hero);
  arm(v);
  s.villagers.push(v);
  return v.id;
}

/** Heroes bring the plainest weapon of their trade, or gear of their own. */
export function arm(v: Villager): void {
  const { suits, brings } = HEROES[v.hero as HeroId];
  if (brings) {
    v.gear = { ...v.gear, ...brings };
    return;
  }
  const cheapest = (test: (g: GearDef) => boolean): string | null => GEAR_IDS.filter((g) => GEAR[g].forged && test(GEAR[g])).sort((a, b) => GEAR[a].cost.coins - GEAR[b].cost.coins)[0] ?? null;
  v.gear.weapon = cheapest((g) => g.unit === (suits === 'cavalry' ? 'militia' : suits));
  if (suits === 'cavalry') v.gear.mount = cheapest((g) => g.slot === 'mount' && !!g.attack);
}

/** The first bed with nobody in it, else the manor floor. */
function freeBed(s: GameState): number {
  for (const b of s.buildings) {
    const { beds } = BUILDINGS[b.kind];
    if (beds && s.villagers.filter((v) => v.homeId === b.id).length < beds + b.level - 1) return b.id;
  }
  return (s.buildings.find((b) => b.kind === 'manor') as { id: number }).id;
}

export function welcomeVisitor(state: GameState): Result {
  const why = visitorProblem(state);
  if (why || !state.visitor) return { ok: false, why: why ?? 'Nobody is waiting.' };
  const s = draftOf(state);
  const { hero, coins } = state.visitor;
  s.coins -= coins;
  s.visitor = null;
  joinHero(s, hero);
  s.log.unshift({ day: s.day, text: `${HEROES[hero].name} ${HEROES[hero].title} moves in.`, tone: 'good' });
  return { ok: true, state: s, text: `${HEROES[hero].name} has joined you.` };
}

export const visitorProblem = (state: GameState): string | null => {
  if (!state.visitor) return 'Nobody is waiting at the gate.';
  if (state.lesson === null && state.villagers.length >= bedCount(state)) return 'Every bed is taken. Build a farmhouse first.';
  if (state.coins < state.visitor.coins) return `They ask ${state.visitor.coins} coins to settle in.`;
  return null;
};
