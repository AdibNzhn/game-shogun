/** Provinces, diplomacy, raids, and turning a quarrel into a BattleSetup. */
import { BUILDINGS, CLAN_IDS, CLANS, NEIGHBOURS, RANKS, SEASON_WEATHER, WEATHER_IDS } from './data';
import { pick, pickWeighted, rand, randInt } from './rng';
import { rankOf, seasonOf } from './rules';
import { draftOf } from './state';
import type { Battle, BattleCause, BattleSetup, GameState, HeroSpec, Result, SimEvent, UnitClass, WeatherId } from './types';
import { heroSpecOf, squadPower, techSum } from './villagers';

const HARDER_EACH_CYCLE = 10;

export const threat = (state: GameState, clan: string): number =>
  Math.max(1, CLANS[clan].level + (state.cycle - 1) * HARDER_EACH_CYCLE - state.provinces[clan].weakened);

/** A province can be marched on when it borders your land or a province you hold. */
export const inReach = (state: GameState, clan: string): boolean =>
  !state.provinces[clan].owned && NEIGHBOURS[clan].some((n) => n === 'home' || state.provinces[n].owned);

export const isAlly = (state: GameState, clan: string): boolean => !state.provinces[clan].owned && state.provinces[clan].relation >= 60;
export const tributeFrom = (clan: string): number => 14 + CLANS[clan].level * 7;
export const watchtowers = (state: GameState): number => state.buildings.filter((b) => b.kind === 'watchtower').length;
export const maxSquads = (state: GameState): number => RANKS[rankOf(state.renown)].squads;

export const musterable = (state: GameState): HeroSpec[] =>
  state.villagers.filter((v) => v.squad && v.task.kind !== 'away').slice(0, maxSquads(state)).map((v) => heroSpecOf(state, v));

export const armyPower = (heroes: HeroSpec[]): number => heroes.reduce((n, h) => n + squadPower(h), 0);

// ---------------------------------------------------------------- enemy armies

function captain(level: number, cls: UnitClass, name: string, boss: boolean, fewer = 0): HeroSpec {
  return {
    name, villagerId: null, cls, boss,
    level: Math.max(1, Math.round(level * 1.5) + (boss ? 6 : 0)),
    attack: Math.round(level * 0.95) + (boss ? 8 : 0),
    defence: Math.round(level * 0.6) + (boss ? 6 : 0),
    speed: 0,
    might: 5 + level,
    morale: boss ? 30 : level,
    antiCavalry: cls === 'militia' ? Math.min(0.8, 0.3 + level * 0.03) : 0,
    troops: Math.max(2, Math.min(9, 3 + Math.floor(level / 4)) - fewer),
    armour: boss ? 'stormPlate' : level > 8 ? 'lacedArmour' : null,
    mount: cls === 'cavalry' ? 'bayHorse' : null,
  };
}

/** One wave per wall plus the field; the general stands with the last. */
export function enemyWaves(state: GameState, clan: string): HeroSpec[][] {
  const def = CLANS[clan];
  const level = threat(state, clan);
  const stages = def.walls + 1;
  const waves: HeroSpec[][] = [];
  for (let stage = 0; stage < stages; stage++) {
    const last = stage === stages - 1;
    // Garrisons are split between the walls, so a siege is long rather than hopeless.
    const share = stages === 1 ? def.army : def.army.filter((_, i) => last || i % 2 === stage % 2 || i === 0);
    const wave = share.map((cls, i) => captain(level - (last ? 0 : 1), cls, `${def.name} captain`, false, stages > 1 && i > 2 ? 1 : 0));
    if (last) wave[0] = captain(level, def.army[0], def.general, def.boss === true);
    waves.push(wave);
  }
  return waves;
}

export const enemyPower = (state: GameState, clan: string): number => Math.max(...enemyWaves(state, clan).map(armyPower));

// ---------------------------------------------------------------- battles

export function forecast(state: GameState): WeatherId {
  const odds = SEASON_WEATHER[seasonOf(state.day)];
  // The same all day, so the player can wait for better weather.
  const dice = { rng: (state.seed + state.day * 7919) | 0 };
  rand(dice);
  return pickWeighted(dice, WEATHER_IDS, (w) => odds[WEATHER_IDS.indexOf(w)]) ?? 'clear';
}

export function battleFor(state: GameState, cause: BattleCause): BattleSetup {
  const def = CLANS[cause.clan];
  const allies = musterable(state);
  const raid = cause.kind === 'raid';
  if (!raid) {
    const friend = NEIGHBOURS[cause.clan].find((n) => n !== 'home' && isAlly(state, n));
    if (friend) allies.push(captain(threat(state, friend), CLANS[friend].army[0], `${CLANS[friend].name} allies`, false));
  }
  const towers = watchtowers(state);
  const waves = raid
    ? [def.army.slice(0, 4).map((cls, i) => captain(Math.max(1, threat(state, cause.clan) - 1), cls, i ? `${def.name} raider` : `${def.name} raid leader`, false, Math.min(3, Math.floor(towers / 2))))]
    : enemyWaves(state, cause.clan);
  return {
    seed: (state.rng ^ (state.day * 2654435761)) | 0,
    title: raid ? `${def.name} raid on ${state.clanName}` : `Battle for ${def.province}`,
    weather: forecast(state),
    terrain: raid ? 'plain' : def.terrain,
    walls: raid ? 0 : def.walls,
    siege: 1 + techSum(state, 'siege'),
    allies,
    waves,
    formations: [state.formation, def.formation],
    colours: [state.clanColour, def.colour],
    names: [state.clanName, def.name],
  };
}

export interface Spoils {
  won: boolean;
  coins: number;
  renown: number;
  finds: string[];
  lines: string[];
}

/** Bring the result of a battle home. */
export function settleBattle(state: GameState, cause: BattleCause, battle: Battle): { state: GameState; spoils: Spoils } {
  const s = draftOf(state);
  const def = CLANS[cause.clan];
  const p = s.provinces[cause.clan];
  const won = battle.outcome === 'win';
  const spoils: Spoils = { won, coins: 0, renown: 0, finds: [], lines: [] };
  const level = threat(state, cause.clan);

  for (const squad of battle.squads) {
    if (squad.side !== 0 || squad.villagerId === null) continue;
    const v = s.villagers.find((w) => w.id === squad.villagerId);
    if (!v) continue;
    const gained = Math.round((won ? 55 : 28) * (1 + level * 0.18));
    v.xp += gained;
    if (won) v.deeds.wins++;
    v.stamina = Math.min(v.stamina, squad.alive === 0 ? 5 : 45);
    if (squad.alive === 0) spoils.lines.push(`${v.name} was carried home and needs rest.`);
  }

  if (cause.kind === 'conquest') {
    if (won) {
      p.owned = true;
      p.tribute = 0;
      spoils.coins = 120 + level * 70 + def.walls * 150;
      spoils.renown = 12 + level * 6 + (def.boss ? 80 : 0);
      if (def.boss) {
        const prize = pick(s, ['moonCleaver', 'galeBow', 'mistStag', 'stormPlate']);
        s.gear[prize] = (s.gear[prize] ?? 0) + 1;
        spoils.finds.push(prize);
      }
      spoils.lines.unshift(`${def.province} is yours and pays ${tributeFrom(cause.clan)} coins a day.`);
      for (const n of NEIGHBOURS[cause.clan]) if (n !== 'home' && !s.provinces[n].owned) s.provinces[n].relation = Math.max(-100, s.provinces[n].relation - 8);
      s.log.unshift({ day: s.day, text: `${def.province} taken from the ${def.name} clan.`, tone: 'good' });
    } else {
      p.relation = Math.max(-100, p.relation - 20);
      p.weakened = Math.min(3, p.weakened + 1);
      spoils.lines.unshift(`${def.name} lost good soldiers too. They will be a little weaker next time.`);
      s.log.unshift({ day: s.day, text: `The march on ${def.province} failed.`, tone: 'bad' });
    }
  } else {
    s.raid = null;
    if (won) {
      spoils.coins = 60 + level * 30;
      spoils.renown = 8 + level * 2;
      p.weakened = Math.min(3, p.weakened + 1);
      p.truceUntil = s.day + 12;
      spoils.lines.unshift(`${def.name} will not try that again soon.`);
      s.log.unshift({ day: s.day, text: `The ${def.name} raid was driven off.`, tone: 'good' });
    } else {
      const loss = Math.min(s.coins, Math.round((state.raid?.payoff ?? 100) * 1.4));
      spoils.coins = -loss;
      p.truceUntil = s.day + 12;
      spoils.lines.unshift('The raiders took what they came for.');
      s.log.unshift({ day: s.day, text: `${def.name} raiders took ${loss} coins.`, tone: 'bad' });
    }
  }
  s.coins += spoils.coins;
  s.renown += spoils.renown;
  if (won) s.totals.battlesWon++;
  else s.totals.battlesLost++;
  return { state: s, spoils };
}

// ---------------------------------------------------------------- raids

export function rollRaid(s: GameState, events: SimEvent[]): void {
  if (s.raid && s.day > s.raid.day) {
    const loss = Math.min(s.coins, Math.round(s.raid.payoff * 1.4));
    s.coins -= loss;
    const text = `${CLANS[s.raid.clan].name} raiders met no answer and took ${loss} coins.`;
    s.log.unshift({ day: s.day, text, tone: 'bad' });
    events.push({ kind: 'notice', text, tone: 'bad' });
    s.provinces[s.raid.clan].truceUntil = s.day + 10;
    s.raid = null;
  }
  if (s.raid || s.day < 30) return;
  const angry = CLAN_IDS.filter((c) => inReach(s, c) && s.provinces[c].relation < 0 && s.provinces[c].truceUntil <= s.day);
  if (!angry.length || rand(s) > 0.07) return;
  const clan = pickWeighted(s, angry, (c) => CLANS[c].temper);
  if (!clan) return;
  const payoff = Math.round((60 + threat(s, clan) * 28) * Math.max(0.4, 1 - watchtowers(s) * 0.1));
  s.raid = { clan, day: s.day + 1, payoff };
  events.push({ kind: 'notice', text: `${CLANS[clan].name} raiders are on the road. They want ${payoff} coins.`, tone: 'bad' });
}

export function payRaiders(state: GameState): Result {
  if (!state.raid) return { ok: false, why: 'There are no raiders.' };
  if (state.coins < state.raid.payoff) return { ok: false, why: 'You cannot afford their price.' };
  const s = draftOf(state);
  s.coins -= state.raid.payoff;
  s.provinces[state.raid.clan].truceUntil = s.day + 10;
  s.log.unshift({ day: s.day, text: `Paid ${CLANS[state.raid.clan].name} raiders ${state.raid.payoff} coins to leave.`, tone: 'plain' });
  s.raid = null;
  return { ok: true, state: s };
}

// ---------------------------------------------------------------- diplomacy

export const giftCost = (state: GameState, clan: string): number => 50 + threat(state, clan) * 22;
export const pledgeRenown = (state: GameState, clan: string): number => 100 + threat(state, clan) * 90;

export function sendGift(state: GameState, clan: string): Result {
  const cost = giftCost(state, clan);
  if (state.provinces[clan].gifted > state.day - 3) return { ok: false, why: 'Your last gift is still being unwrapped. Wait three days between gifts.' };
  if (state.coins < cost) return { ok: false, why: `A fitting gift costs ${cost} coins.` };
  const s = draftOf(state);
  const p = s.provinces[clan];
  const warmth = randInt(s, 14, 22) - Math.round(CLANS[clan].temper * 6);
  s.coins -= cost;
  p.relation = Math.min(100, p.relation + warmth);
  p.gifted = s.day;
  return { ok: true, state: s, text: `${CLANS[clan].name} accepts your gift. Relations rise by ${warmth}.` };
}

export function askTruce(state: GameState, clan: string): Result {
  const p = state.provinces[clan];
  if (p.truceUntil > state.day) return { ok: false, why: `A truce already holds until day ${p.truceUntil + 1}.` };
  if (p.relation < 15) return { ok: false, why: 'They do not trust you yet. Relations must reach 15.' };
  const s = draftOf(state);
  s.provinces[clan].truceUntil = s.day + 40;
  return { ok: true, state: s, text: `${CLANS[clan].name} agrees to a truce of forty days.` };
}

/** Chance that a clan bows to a demand for tribute. */
export function tributeOdds(state: GameState, clan: string): number {
  const mine = armyPower(musterable(state));
  const theirs = enemyPower(state, clan);
  return Math.max(0, Math.min(0.95, (mine / Math.max(1, theirs) - 0.7) * 0.7));
}

export function demandTribute(state: GameState, clan: string): Result {
  if (state.provinces[clan].tribute > 0) return { ok: false, why: 'They already pay tribute.' };
  if (CLANS[clan].boss) return { ok: false, why: 'A general of that standing pays no one.' };
  const odds = tributeOdds(state, clan);
  if (odds <= 0) return { ok: false, why: 'They would laugh. Muster a stronger army first.' };
  const s = draftOf(state);
  const p = s.provinces[clan];
  if (rand(s) < odds) {
    p.tribute = Math.round(tributeFrom(clan) * 0.5);
    p.relation = Math.max(-100, p.relation - 12);
    return { ok: true, state: s, text: `${CLANS[clan].name} will pay ${p.tribute} coins a day.` };
  }
  p.relation = Math.max(-100, p.relation - 30);
  return { ok: true, state: s, text: `${CLANS[clan].name} sends back an empty box. Relations fall by 30.` };
}

/** Friends of a famous domain may join it without a fight. */
export function askPledge(state: GameState, clan: string): Result {
  const need = pledgeRenown(state, clan);
  if (CLANS[clan].boss) return { ok: false, why: 'This general will only yield to a sword.' };
  if (!inReach(state, clan)) return { ok: false, why: 'Your lands do not touch.' };
  if (state.provinces[clan].relation < 85) return { ok: false, why: 'Relations must reach 85 before they will pledge.' };
  if (state.renown < need) return { ok: false, why: `You need ${need} renown to be worth following.` };
  const s = draftOf(state);
  s.provinces[clan].owned = true;
  s.renown += 10 + threat(state, clan) * 3;
  const text = `${CLANS[clan].name} pledges ${CLANS[clan].province} to you.`;
  s.log.unshift({ day: s.day, text, tone: 'good' });
  return { ok: true, state: s, text };
}

export const canForge = (state: GameState): boolean => state.buildings.some((b) => BUILDINGS[b.kind].sells?.includes('blades'));
