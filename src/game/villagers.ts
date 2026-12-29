/** What a villager is worth: at work, on the road and in the field. */
import { GEAR, TECHS, TRAITS, UNITS } from './data';
import { heroTrait, perksOf } from './heroes';
import type { GameState, GearDef, GearSlot, HeroSpec, StatId, TechEffect, TraitDef, UnitClass, Villager } from './types';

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
export const carryLimit = (v: Villager): number => 6 + Math.floor(v.stats.might / 5) + traitSum(v, 'haul') + gearSum(v, 'haul');
/** Tiles a second on a road. */
export const walkSpeed = (v: Villager): number => 2.1 * (1 + traitSum(v, 'walk') + v.stats.agility * 0.012 + Math.max(0, gearSum(v, 'speed')) * 0.8);
export const tiring = (v: Villager): number => Math.max(0.4, 1 - traitSum(v, 'stamina'));
export const appetite = (v: Villager): number => 1 + traitSum(v, 'appetite');
export const lootBonus = (v: Villager): number => traitSum(v, 'loot') + gearSum(v, 'loot');

export const xpToNext = (level: number): number => Math.round(32 * Math.pow(level, 1.1));

export function unitClassOf(v: Villager): UnitClass {
  const mount = v.gear.mount ? GEAR[v.gear.mount] : null;
  if (mount?.attack) return 'cavalry';
  return (v.gear.weapon && GEAR[v.gear.weapon].unit) || 'militia';
}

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
    troops: 18 + Math.floor(v.level * 0.6) + techSum(state, 'troops') * 4,
    boss: false,
    armour: v.gear.armor,
    mount: v.gear.mount,
    perks: perksOf(v),
    beast: null,
    companion: (v.gear.pet && GEAR[v.gear.pet].beast) || null,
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
