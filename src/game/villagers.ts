/** What a villager is worth: at work, on the road and in the field. */
import { GEAR, TECHS, TRAITS, UNITS } from './data';
import { HEROES, heroTrait, perksOf } from './heroes';
import type { Dress, GameState, GearDef, GearSlot, HeroSpec, Perks, StatId, TechEffect, TraitDef, UnitClass, Villager } from './types';

export const GEAR_SLOTS: GearSlot[] = ['weapon', 'armor', 'mount', 'pet'];

const traitSum = (v: Villager, key: keyof TraitDef): number => v.traits.reduce((n, t) => n + ((TRAITS[t][key] as number | undefined) ?? 0), 0) + heroTrait(v, key);

export const gearOf = (v: Villager): GearDef[] => GEAR_SLOTS.flatMap((s) => (v.gear[s] ? [GEAR[v.gear[s] as string]] : []));

const gearSum = (v: Villager, key: 'attack' | 'defence' | 'speed' | 'haul' | 'workSpeed' | 'antiCavalry' | 'morale' | 'loot'): number =>
  gearOf(v).reduce((n, g) => n + (g[key] ?? 0), 0);

/** Sum of a numeric technique effect over everything studied. */
export function techSum(state: GameState, kind: Exclude<TechEffect['kind'], 'building' | 'recipe' | 'crop'>): number {
  let total = 0;
  for (const id of state.techs) for (const e of TECHS[id].effects) if (e.kind === kind) total += (e as { value: number }).value;
  return total;
}

/** 1.0 is an average newcomer; 2.0 works twice as fast. */
export const workPower = (v: Villager, stat: StatId): number => (0.7 + v.stats[stat] * 0.06 + (v.level - 1) * 0.02) * (1 + traitSum(v, 'workSpeed') + gearSum(v, 'workSpeed'));
export const farmPower = (v: Villager): number => workPower(v, 'might') * (1 + traitSum(v, 'farm'));
export const insightPower = (v: Villager): number => workPower(v, 'wit') * (1 + traitSum(v, 'wit'));
export const saleBonus = (v: Villager): number => traitSum(v, 'sale') + v.stats.wit * 0.008;
export const carryLimit = (v: Villager): number => 10 + Math.floor(v.stats.might / 4) + traitSum(v, 'haul') + gearSum(v, 'haul');
/** Tiles a second on a road. */
export const walkSpeed = (v: Villager): number => 2.1 * (1 + traitSum(v, 'walk') + v.stats.agility * 0.012 + Math.max(0, gearSum(v, 'speed')) * 0.8);
export const tiring = (v: Villager): number => Math.max(0.4, 1 - traitSum(v, 'stamina'));
export const appetite = (v: Villager): number => 1 + traitSum(v, 'appetite');
export const lootBonus = (v: Villager): number => traitSum(v, 'loot') + gearSum(v, 'loot');

export const MAX_LEVEL = 99;
/** Past fifty every level is harder won than the last. */
export const xpToNext = (level: number): number => Math.round(32 * Math.pow(level, 1.1) * (1 + Math.max(0, level - 50) * 0.06));

export function unitClassOf(v: Villager): UnitClass {
  const mount = v.gear.mount ? GEAR[v.gear.mount] : null;
  if (mount?.attack) return 'cavalry';
  return (v.gear.weapon && GEAR[v.gear.weapon].unit) || 'militia';
}

/** What a captain and their gear do for the squad. */
export function perksFor(v: Villager): Perks {
  const out = perksOf(v);
  for (const g of gearOf(v)) for (const k in g.perks) out[k as keyof Perks] = (out[k as keyof Perks] ?? 0) + (g.perks[k as keyof Perks] as number);
  return out;
}

/** How a squad is drawn: elephants whoever rides them, otherwise by its captain's homeland. */
export const dressOf = (h: Pick<HeroSpec, 'mount' | 'land'>): Dress => (h.mount === 'gajah' ? 'gajah' : h.land);

/** A villager as a squad captain. */
export function heroSpecOf(state: GameState, v: Villager): HeroSpec {
  return {
    name: v.name,
    villagerId: v.id,
    cls: unitClassOf(v),
    level: v.level,
    attack: gearSum(v, 'attack') + traitSum(v, 'attack'),
    defence: gearSum(v, 'defence'),
    speed: gearSum(v, 'speed') + v.stats.agility * 0.006,
    might: v.stats.might,
    morale: gearSum(v, 'morale') + traitSum(v, 'morale'),
    antiCavalry: gearSum(v, 'antiCavalry'),
    troops: 18 + Math.floor(Math.min(50, v.level) * 0.6) + techSum(state, 'troops') * 4,
    boss: false,
    armour: v.gear.armor,
    mount: v.gear.mount,
    perks: perksFor(v),
    beast: null,
    companion: (v.gear.pet && GEAR[v.gear.pet].beast) || null,
    land: (v.hero && HEROES[v.hero].land) || 'isles',
  };
}

/** One number to compare squads by. Rough on purpose; the battle decides. */
export function squadPower(h: HeroSpec): number {
  const u = UNITS[h.cls];
  const hit = (u.attack + h.attack * 0.6 + h.level * 0.7) / u.reload;
  const last = u.hp + h.level * 3 + (u.defence + h.defence) * 4;
  const p = h.perks;
  const knack = 1 + (p.power ?? 0) * 0.5 + (p.vigour ?? 0) * 0.5 + (p.reload ?? 0) * 0.5 + (p.missile ?? 0) * 0.25;
  return Math.round((Math.sqrt(hit * last) * (h.troops * (1 + (p.men ?? 0)) + 4 + (h.companion ? 2 : 0)) * knack) / 10);
}
