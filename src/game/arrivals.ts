/** People with names who come to live here: from provinces won, foes beaten and a growing reputation. */
import { asCommon, called, named } from './callings';
import { BUILDINGS, RANKS } from './data';
import { rand, randInt } from './rng';
import { rankOf, roomFor } from './rules';
import { newVillager } from './state';
import type { GameState, StatId, Villager } from './types';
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

type Bent = 'fighter' | 'runner' | 'scholar' | 'maker' | 'farmhand';
const BENTS: Record<Bent, { say: string; main: StatId; second: StatId }> = {
  fighter: { say: 'a fighter', main: 'might', second: 'agility' },
  runner: { say: 'a fast runner', main: 'agility', second: 'might' },
  scholar: { say: 'a scholar', main: 'wit', second: 'craft' },
  maker: { say: 'a fine craft worker', main: 'craft', second: 'wit' },
  farmhand: { say: 'as strong as an ox', main: 'might', second: 'craft' },
};

/**
 * Somebody with a name asks to join, with strengths of their own.
 * Returns a line for the player. Nobody comes when the village has all the names it has room for.
 */
export function joinNamed(s: GameState, from: string, level: number, martial: number): string {
  if (named(s).length >= nameRoom(s) || !canMoveIn(s)) {
    return `Somebody from ${from} would have joined you, but there is no room for another name here (${named(s).length} of ${nameRoom(s)}).`;
  }
  const bent: Bent = rand(s) < martial ? (rand(s) < 0.7 ? 'fighter' : 'runner') : (['scholar', 'maker', 'farmhand', 'runner'] as const)[randInt(s, 0, 3)];
  const { main, second, say } = BENTS[bent];
  const at = Math.max(1, Math.min(30, Math.round(level)));
  const { who, left } = moveIn(s, (v) => {
    const stats = { ...v.stats };
    stats[main] += 4 + randInt(s, 0, 4) + Math.floor((at - 1) * 1.2);
    stats[second] += 2 + randInt(s, 0, 3) + Math.floor((at - 1) * 0.5);
    return { ...v, stats, level: at, from };
  });
  return `${who.name} from ${from}, ${say}, joins you.${left ? ` ${called(left)} moves on to make room.` : ''}`;
}

/** One of the common folk, ready to carry. `s` is a draft. */
export function newCommon(s: GameState, homeId: number, x: number, y: number): Villager {
  return asCommon(newVillager(s, homeId, x, y));
}
