/** People with names who come to live here: from provinces won, foes beaten and a growing reputation. */
import { asCommon, called, named, retrain } from './callings';
import { CHALLENGES } from './challenges';
import { BUILDINGS, CLAN_IDS, CLANS, LEADERS, RANKS } from './data';
import { rand, randInt } from './rng';
import { rankOf, roomFor } from './rules';
import { draftOf, newVillager } from './state';
import type { Bent, ChallengeId, GameState, Result, StatId, Villager } from './types';
import { layoutOf, tileX, tileY } from './world';

export const nameRoom = (s: GameState): number => RANKS[rankOf(s.renown)].names;

/** The first bed with nobody in it, or null. */
function freeBed(s: GameState): number | null {
  const taken = new Map<number, number>();
  for (const v of s.villagers) taken.set(v.homeId, (taken.get(v.homeId) ?? 0) + 1);
  return s.buildings.find((b) => (BUILDINGS[b.kind].beds ?? 0) > (taken.get(b.id) ?? 0))?.id ?? null;
}

/** Who gives up their place when the village is full: a porter before a worker, the least practised first. */
export const makesWay = (s: GameState): Villager | undefined =>
  s.villagers.filter((v) => v.calling && v.task.kind !== 'away').sort((a, b) => Number(a.workId !== null) - Number(b.workId !== null) || a.level - b.level || b.id - a.id)[0];

/** True when somebody with a name could move in now, if need be in place of one of the common folk. */
export const canMoveIn = (s: GameState): boolean => s.villagers.length < roomFor(s) || makesWay(s) !== undefined;

/** Move somebody in through the west gate. They sleep at the manor until there is a bed. In a full village one of the common folk moves on. `s` is a draft. */
export function moveIn(s: GameState, dress: (v: Villager) => Villager): { who: Villager; left: Villager | null } {
  let left: Villager | null = null;
  if (s.villagers.length >= roomFor(s)) {
    left = makesWay(s) ?? null;
    if (left) {
      const { id, gear, task } = left;
      for (const g of Object.values(gear)) if (g) s.gear[g] = (s.gear[g] ?? 0) + 1;
      if (task.kind === 'deliver') s.stock[task.good] += task.qty;
      s.villagers = s.villagers.filter((v) => v.id !== id);
    }
  }
  const gate = layoutOf(s).gates[0];
  const home = freeBed(s) ?? (s.buildings.find((b) => b.kind === 'manor') as { id: number }).id;
  const who = dress(newVillager(s, home, tileX(gate), tileY(gate)));
  s.villagers.push(who);
  return { who, left };
}

const BENTS: Record<Bent, { say: string; main: StatId; second: StatId }> = {
  fighter: { say: 'a fighter', main: 'might', second: 'agility' },
  runner: { say: 'a fast runner', main: 'agility', second: 'might' },
  scholar: { say: 'a scholar', main: 'wit', second: 'craft' },
  maker: { say: 'a fine craft worker', main: 'craft', second: 'wit' },
  farmhand: { say: 'as strong as an ox', main: 'might', second: 'craft' },
};

/** Somebody new with a name and strengths of their own, not yet living here. Edits only the dice and ids of the draft. */
function stranger(s: GameState, from: string, level: number, martial: number, known?: Bent): { who: Villager; say: string } {
  const bent: Bent = known ?? rand(s) < martial ? (rand(s) < 0.7 ? 'fighter' : 'runner') : (['scholar', 'maker', 'farmhand', 'runner'] as const)[randInt(s, 0, 3)];
  const { main, second, say } = BENTS[bent];
  const at = Math.max(1, Math.min(30, Math.round(level)));
  const v = newVillager(s, -1, 0, 0);
  v.stats[main] += 4 + randInt(s, 0, 4) + Math.floor((at - 1) * 1.2);
  v.stats[second] += 2 + randInt(s, 0, 3) + Math.floor((at - 1) * 0.5);
  return { who: { ...v, level: at, from }, say };
}

const settle = (s: GameState, who: Villager): Villager | null =>
  moveIn(s, ({ id, x, y, homeId }) => ({ ...who, stats: { ...who.stats }, gear: { ...who.gear }, deeds: { ...who.deeds }, id, x, y, homeId })).left;

/**
 * Somebody with a name asks to join. Returns a line for the player.
 * When every name is taken they wait at the gate until one is free.
 */
export const joinNamed = (s: GameState, from: string, level: number, martial: number): string => arrive(s, stranger(s, from, level, martial));

/** The leader of a province just won, or somebody else from there when the leader is with you already. */
export const joinLeader = (s: GameState, clan: string, level: number): string =>
  arrive(s, hasLeader(s, clan) ? stranger(s, CLANS[clan].province, level, 0.6) : leader(s, clan, level));

const GENERALS = new Set(CLAN_IDS.map((c) => CLANS[c].general));
/** True for somebody history remembers. */
export const isLeader = (v: Pick<Villager, 'name'>): boolean => GENERALS.has(v.name);
export const hasLeader = (s: GameState, clan: string): boolean => [...s.villagers, ...s.waiting].some((v) => v.name === CLANS[clan].general);

function leader(s: GameState, clan: string, level: number): { who: Villager; say: string } {
  const { general, province } = CLANS[clan];
  const { who, say } = stranger(s, province, level, 1, LEADERS[clan].bent);
  return { who: { ...who, name: general }, say };
}

function arrive(s: GameState, { who, say }: { who: Villager; say: string }): string {
  const { from } = who;
  if (named(s).length >= nameRoom(s) || !canMoveIn(s)) {
    s.waiting.push(who);
    return `${who.name} from ${from}, ${say}, waits at the gate. Every name here is taken, so open People to let them in.`;
  }
  const left = settle(s, who);
  return `${who.name} from ${from}, ${say}, joins you.${left ? ` ${called(left)} moves on to make room.` : ''}`;
}

/** How much somebody has to offer, all told. */
export const worth = (v: Villager): number => v.stats.might + v.stats.agility + v.stats.wit + v.stats.craft;

/** Who would give up their name for a newcomer: never a hero or a captain, and the plainest first. */
export const stepsAside = (s: GameState): Villager | undefined =>
  s.villagers.filter((v) => retireProblem(s, v.id) === null).sort((a, b) => worth(a) - worth(b) || a.id - b.id)[0];

export function retireProblem(s: GameState, id: number): string | null {
  const v = s.villagers.find((o) => o.id === id);
  if (!v) return 'That villager is gone.';
  if (v.calling) return 'They are one of the common folk already.';
  if (v.hero) return 'Heroes keep their names.';
  if (v.squad) return 'Captains keep their names. Take them off their squad first.';
  if (v.task.kind === 'away') return 'They are away on a journey.';
  return s.lesson !== null ? 'Not during the lessons.' : null;
}

/** Give up a name and live as one of the common folk, at the same post and level. `v` belongs to a draft. */
function toCommon(s: GameState, v: Villager): void {
  for (const g of Object.values(v.gear)) if (g) s.gear[g] = (s.gear[g] ?? 0) + 1;
  Object.assign(v, { calling: 'porter', traits: [], from: null, gear: { weapon: null, armor: null, mount: null, pet: null } });
  if (s.buildings.find((b) => b.id === v.workId)?.kind === 'dojo') v.workId = null;
  retrain(s, v);
}

export function retire(state: GameState, id: number): Result {
  const why = retireProblem(state, id);
  if (why) return { ok: false, why };
  const s = draftOf(state);
  const v = s.villagers.find((o) => o.id === id) as Villager;
  const { name } = v;
  toCommon(s, v);
  return { ok: true, state: s, text: `${name} is happy with a quiet life as a ${v.name.toLowerCase()}.` };
}

/** Let in somebody who waits. When every name is taken the plainest villager with one gives it up. */
export function letIn(state: GameState, id: number): Result {
  const who = state.waiting.find((v) => v.id === id);
  if (!who) return { ok: false, why: 'They are not at the gate.' };
  const s = draftOf(state);
  let text = `${who.name} joins you.`;
  if (named(s).length >= nameRoom(s)) {
    const v = stepsAside(s);
    if (!v) return { ok: false, why: 'Only heroes and captains have names here, and they keep them. Take somebody off their squad first.' };
    const { name } = v;
    toCommon(s, v);
    text = `${who.name} joins you, and ${name} lives on as one of the common folk.`;
  }
  if (!canMoveIn(s)) return { ok: false, why: 'The village is full, and nobody can make way just now.' };
  s.waiting = s.waiting.filter((v) => v.id !== id);
  settle(s, who);
  return { ok: true, state: s, text };
}

const callLeader = (s: GameState, id: string): number => s.waiting.push(leader(s, id, CLANS[id].level * 0.6).who);

/** For saves from before the provinces were real: the leaders of those already won now wait at the gate. `s` is a draft. */
export function callLeaders(s: GameState): void {
  for (const id of CLAN_IDS) if (s.provinces[id].owned && !hasLeader(s, id)) callLeader(s, id);
}

/** For older saves: whoever should have come from each victory and rank, and did not, now waits. `s` is a draft. */
export function callBack(s: GameState): void {
  const from = (place: string): number => s.villagers.filter((v) => v.from === place).length;
  for (const id of CLAN_IDS) if (s.provinces[id].owned && !from(CLANS[id].province)) callLeader(s, id);
  const road = (Object.keys(CHALLENGES) as ChallengeId[]).filter((c) => s.beaten[c] && !CHALLENGES[c].hero).length;
  for (let n = from('the road'); n < road; n++) s.waiting.push(stranger(s, 'the road', 8, 0.7).who);
  for (let n = from('far away'); n < rankOf(s.renown); n++) s.waiting.push(stranger(s, 'far away', 4 + n * 3, 0.5).who);
}

/** One of the common folk, ready to carry. `s` is a draft. */
export function newCommon(s: GameState, homeId: number, x: number, y: number): Villager {
  return asCommon(newVillager(s, homeId, x, y));
}
