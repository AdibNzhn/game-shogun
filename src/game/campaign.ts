/** Provinces, diplomacy, raids, and turning a quarrel into a BattleSetup. */
import { joinLeader } from './arrivals';
import { BEASTS, BUILDINGS, CLANS, farUnit, GEAR, ISLE_IDS, MELAYU_IDS, MELAYU_WEATHER, NEIGHBOURS, RANKS, ROYAL_CITY, SEASON_WEATHER, WEATHER_IDS } from './data';
import { challengeLevel, challengeReward, CHALLENGES } from './challenges';
import { pick, pickWeighted, rand, randInt } from './rng';
import { rankOf, seasonOf, settled } from './rules';
import { draftOf } from './state';
import type { Battle, BattleCause, BattleSetup, GameState, BeastId, ChallengeId, FormationId, HeroSpec, Land, Perks, ProvinceTerrain, Result, SimEvent, UnitClass, WeatherId } from './types';
import { heroSpecOf, squadPower, techSum } from './villagers';

const HARDER_EACH_CYCLE = 10;
/** What the states of Tanah Melayu add to Melaka's strength while none is settled, shared out among them. */
const ROYAL_AID = 16;
/** How many of the others must be settled before Melaka receives a friend. */
export const ROYAL_FRIENDS = 6;
/** Only a town of this rank is received as a friend across the sea. */
const ENVOY_RANK = 3;

export const landOf = (clan: string): Land => CLANS[clan].land ?? 'isles';

/** The houses that would still come running if the royal city were attacked. */
export const defenders = (state: GameState): string[] => MELAYU_IDS.filter((c) => c !== ROYAL_CITY && !settled(state, c));

export const royalAid = (state: GameState): number => Math.round((ROYAL_AID * defenders(state).length) / (MELAYU_IDS.length - 1));

export const threat = (state: GameState, clan: string): number =>
  Math.max(1, CLANS[clan].level + (state.cycle - 1) * HARDER_EACH_CYCLE - state.provinces[clan].weakened + (clan === ROYAL_CITY ? royalAid(state) : 0));

/** A province can be marched on when it borders your land or a province you hold. Ships reach every shore of Tanah Melayu. */
export const inReach = (state: GameState, clan: string): boolean =>
  !state.provinces[clan].owned && (landOf(clan) === 'melayu' || NEIGHBOURS[clan].some((n) => n === 'home' || state.provinces[n].owned));

export const isAlly = (state: GameState, clan: string): boolean => !state.provinces[clan].owned && state.provinces[clan].relation >= 60;
export const tributeFrom = (clan: string): number => 14 + CLANS[clan].level * 7;
export const watchtowers = (state: GameState): number => state.buildings.filter((b) => b.kind === 'watchtower').length;
export const maxSquads = (state: GameState): number => RANKS[rankOf(state.renown)].squads;

export const musterable = (state: GameState): HeroSpec[] =>
  state.villagers.filter((v) => v.squad && v.task.kind !== 'away').slice(0, maxSquads(state)).map((v) => heroSpecOf(state, v));

export const armyPower = (heroes: HeroSpec[]): number => heroes.reduce((n, h) => n + squadPower(h), 0);

// ---------------------------------------------------------------- enemy armies

function captain(level: number, cls: UnitClass, name: string, boss: boolean, fewer = 0, beast: BeastId | null = null, dress: HeroSpec['dress'] = 'isles'): HeroSpec {
  const elephants = dress === 'melayu' && cls === 'cavalry';
  const perks: Perks = dress !== 'isles' && cls !== 'beast' ? { ...farUnit(dress, cls).perks } : {};
  if (elephants) Object.assign(perks, GEAR.gajah.perks);
  return {
    name, villagerId: null, cls, boss,
    level: Math.max(1, Math.round(level * 1.5) + (boss ? 6 : 0)),
    attack: Math.round(level * 0.95) + (boss ? 8 : 0),
    defence: Math.round(level * 0.6) + (boss ? 6 : 0),
    speed: 0,
    might: 5 + level,
    morale: boss ? 30 : level,
    antiCavalry: cls === 'militia' ? Math.min(0.8, 0.3 + level * 0.03) : 0,
    troops: Math.max(4, Math.min(48, 16 + level) - fewer * 3),
    armour: boss ? 'stormPlate' : level > 8 ? 'lacedArmour' : null,
    mount: elephants ? 'gajah' : cls === 'cavalry' ? (dress === 'sabah' ? 'kudaBajau' : 'bayHorse') : null,
    perks,
    beast,
    companion: null,
    dress,
  };
}

/** One wave per wall plus the field; the general stands with the last. */
export function enemyWaves(state: GameState, clan: string): HeroSpec[][] {
  const def = CLANS[clan];
  const level = threat(state, clan);
  const stages = def.walls + 1;
  const waves: HeroSpec[][] = [];
  const folk = def.land ? def.folk ?? 'melayu' : 'isles';
  for (let stage = 0; stage < stages; stage++) {
    const last = stage === stages - 1;
    // Garrisons are split between the walls, so a siege is long rather than hopeless.
    const share = stages === 1 ? def.army : def.army.filter((_, i) => last || i % 2 === stage % 2 || i === 0);
    const wave = share.map((cls, i) => captain(level - (last ? 0 : 1), cls, `${def.name} captain`, false, stages > 1 && i > 2 ? 1 : 0, null, folk));
    if (last) wave[0] = captain(level, def.army[0], def.general, def.boss === true || landOf(clan) === 'melayu', 0, null, folk);
    waves.push(wave);
  }
  return waves;
}

export const enemyPower = (state: GameState, clan: string): number => Math.max(...enemyWaves(state, clan).map(armyPower));

function raidWave(state: GameState, clan: string): HeroSpec[] {
  const def = CLANS[clan];
  const held = Math.min(3, Math.floor(watchtowers(state) / 2));
  return def.army.slice(0, 4).map((cls, i) => captain(Math.max(1, threat(state, clan) - 1), cls, i ? `${def.name} raider` : `${def.name} raid leader`, false, held));
}

function challengeWave(state: GameState, id: ChallengeId): HeroSpec[] {
  const def = CHALLENGES[id];
  const level = challengeLevel(state, id);
  return def.army.map((cls, i) => captain(Math.max(1, level - (i ? 1 : 0)), cls, i ? (def.beast ? `Lead ${BEASTS[def.beast].name.toLowerCase()}` : 'Their captain') : def.boss, false, i ? 1 : 0, def.beast ?? null));
}

export const houseOf = (clan: string): string => (landOf(clan) === 'melayu' ? CLANS[clan].general : `the ${CLANS[clan].name} clan`);

/** Everything about the other side of a quarrel, whoever they are. */
export interface Foe {
  name: string;
  colour: string;
  title: string;
  level: number;
  terrain: ProvinceTerrain;
  weather: WeatherId;
  walls: 0 | 1 | 2 | 3;
  formation: FormationId;
  waves: HeroSpec[][];
  land: Land;
}

export function foeOf(state: GameState, cause: BattleCause): Foe {
  if (cause.kind === 'challenge') {
    const id = cause.clan as ChallengeId;
    const def = CHALLENGES[id];
    return {
      name: def.foe, colour: def.colour, title: def.name, level: challengeLevel(state, id), terrain: def.terrain,
      weather: def.weather ?? forecast(state), walls: 0, formation: def.formation, waves: [challengeWave(state, id)], land: 'isles',
    };
  }
  const def = CLANS[cause.clan];
  const raid = cause.kind === 'raid';
  return {
    name: def.name, colour: def.colour, title: raid ? `${def.name} raid on ${state.clanName}` : `Battle for ${def.province}`, level: threat(state, cause.clan),
    terrain: raid ? 'plain' : def.terrain, weather: forecast(state, 0, landOf(cause.clan)), walls: raid ? 0 : def.walls, formation: def.formation,
    waves: raid ? [raidWave(state, cause.clan)] : enemyWaves(state, cause.clan), land: landOf(cause.clan),
  };
}

export const foePower = (foe: Foe): number => Math.max(...foe.waves.map(armyPower));

// ---------------------------------------------------------------- battles

/** The weather today, or `ahead` days from now. */
export function forecast(state: GameState, ahead = 0, land: Land = 'isles'): WeatherId {
  // Lessons are given in good weather.
  if (state.lesson !== null) return 'clear';
  const day = state.day + ahead;
  const odds = land === 'melayu' ? MELAYU_WEATHER : SEASON_WEATHER[seasonOf(day)];
  // The same all day, so the player can wait for better weather.
  const dice = { rng: (state.seed + day * 7919) | 0 };
  rand(dice);
  return pickWeighted(dice, WEATHER_IDS, (w) => odds[WEATHER_IDS.indexOf(w)]) ?? 'clear';
}

export function battleFor(state: GameState, cause: BattleCause): BattleSetup {
  const foe = foeOf(state, cause);
  const allies = musterable(state);
  if (cause.kind === 'conquest' && foe.land === 'isles') {
    const friend = NEIGHBOURS[cause.clan].find((n) => n !== 'home' && isAlly(state, n));
    if (friend) allies.push(captain(threat(state, friend), CLANS[friend].army[0], `${CLANS[friend].name} allies`, false));
  }
  return {
    seed: (state.rng ^ (state.day * 2654435761)) | 0,
    title: foe.title,
    land: foe.land,
    weather: foe.weather,
    terrain: foe.terrain,
    walls: foe.walls,
    siege: 1 + techSum(state, 'siege'),
    allies,
    waves: foe.waves,
    formations: [state.formation, foe.formation],
    colours: [state.clanColour, foe.colour],
    names: [state.clanName, foe.name],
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
  const won = battle.outcome === 'win';
  // Turning back at once teaches nobody anything: a lost battle is worth what it cost them.
  const theirs = battle.units.filter((u) => u.side === 1);
  const fought = battle.stage > 0 ? 1 : Math.min(1, (theirs.filter((u) => u.state === 'dead').length / Math.max(1, theirs.length)) * 2);
  const spoils: Spoils = { won, coins: 0, renown: 0, finds: [], lines: [] };
  const { level } = foeOf(state, cause);

  for (const squad of battle.squads) {
    if (squad.side !== 0 || squad.villagerId === null) continue;
    const v = s.villagers.find((w) => w.id === squad.villagerId);
    if (!v) continue;
    const gained = Math.round((won ? 55 : 28 * fought) * (1 + level * 0.18));
    v.xp += gained;
    if (won) v.deeds.wins++;
    v.stamina = Math.min(v.stamina, squad.alive === 0 ? 5 : 45);
    if (squad.alive === 0) spoils.lines.push(`${v.name} was carried home and needs rest.`);
  }

  if (cause.kind === 'challenge') {
    const id = cause.clan as ChallengeId;
    s.challenge = null;
    if (won) {
      const prize = challengeReward(s, id);
      spoils.coins = prize.coins;
      spoils.renown = prize.renown;
      spoils.finds.push(...prize.finds);
      spoils.lines.unshift(...prize.lines);
      s.log.unshift({ day: s.day, text: `${CHALLENGES[id].name} beaten.`, tone: 'good' });
    } else {
      spoils.lines.unshift('They laugh about it all the way home. They may be back.');
      s.log.unshift({ day: s.day, text: `${CHALLENGES[id].name} got the better of us.`, tone: 'bad' });
    }
    return bring(s, spoils);
  }
  const def = CLANS[cause.clan];
  const p = s.provinces[cause.clan];
  if (cause.kind === 'conquest') {
    if (won) {
      p.owned = true;
      p.tribute = 0;
      const abroad = landOf(cause.clan) === 'melayu';
      spoils.coins = (120 + level * 70 + def.walls * 150) * (abroad ? 5 : 1);
      spoils.renown = 12 + level * 6 + (def.boss ? 80 : 0);
      if (def.prize) {
        s.gear[def.prize] = (s.gear[def.prize] ?? 0) + 1;
        spoils.finds.push(def.prize);
      } else if (def.boss) {
        const prize = pick(s, ['moonCleaver', 'galeBow', 'mistStag', 'stormPlate']);
        s.gear[prize] = (s.gear[prize] ?? 0) + 1;
        spoils.finds.push(prize);
      }
      spoils.lines.unshift(`${def.province} is yours and pays ${tributeFrom(cause.clan)} coins a day.`);
      // Nobody across the sea forgets who turned on a friend.
      const betrayed = abroad && isAlly(state, cause.clan);
      for (const n of betrayed ? MELAYU_IDS : NEIGHBOURS[cause.clan]) if (n !== 'home' && !s.provinces[n].owned) s.provinces[n].relation = Math.max(-100, s.provinces[n].relation - (betrayed ? 60 : 8));
      if (betrayed) spoils.lines.push('They called you a friend. The other states have heard.');
      if (s.lesson === null) spoils.lines.push(joinLeader(s, cause.clan, level * 0.6));
      s.log.unshift({ day: s.day, text: `${def.province} taken from ${houseOf(cause.clan)}.`, tone: 'good' });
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
  return bring(s, spoils);
}

/** Bank the winnings. Edits the draft. */
function bring(s: GameState, spoils: Spoils): { state: GameState; spoils: Spoils } {
  s.coins += spoils.coins;
  s.renown += spoils.renown;
  if (spoils.won) s.totals.battlesWon++;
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
  const angry = ISLE_IDS.filter((c) => inReach(s, c) && s.provinces[c].relation < 0 && s.provinces[c].truceUntil <= s.day);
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

export const giftCost = (state: GameState, clan: string): number => (landOf(clan) === 'melayu' ? threat(state, clan) * 160 : 50 + threat(state, clan) * 22);
/** Days between gifts to one house. */
export const giftWait = (clan: string): number => (landOf(clan) === 'melayu' ? 6 : 3);

/** Why an envoy would be turned away. */
export function envoyProblem(state: GameState, clan: string): string | null {
  if (landOf(clan) === 'melayu') {
    if (rankOf(state.renown) < ENVOY_RANK) return `They receive envoys from a ${RANKS[ENVOY_RANK].name.toLowerCase()} or better.`;
    const short = ROYAL_FRIENDS - (MELAYU_IDS.length - 1 - defenders(state).length);
    if (clan === ROYAL_CITY && short > 0) return `Melaka receives you once ${ROYAL_FRIENDS} other states are won or your friends. ${short} to go.`;
  }
  if (state.lesson === null && state.provinces[clan].gifted > state.day - giftWait(clan)) return `Your last gift is still being unwrapped. Wait ${giftWait(clan)} days between gifts.`;
  return null;
}
export const pledgeRenown = (state: GameState, clan: string): number => (state.lesson === null ? 100 + threat(state, clan) * 90 : 0);

export function sendGift(state: GameState, clan: string): Result {
  const cost = giftCost(state, clan);
  const why = envoyProblem(state, clan);
  if (why) return { ok: false, why };
  if (state.coins < cost) return { ok: false, why: `A fitting gift costs ${cost} coins.` };
  const s = draftOf(state);
  const p = s.provinces[clan];
  const warmth = s.lesson !== null ? 48 : landOf(clan) === 'melayu' ? randInt(s, 5, 9) : randInt(s, 14, 22) - Math.round(CLANS[clan].temper * 6);
  s.coins -= cost;
  p.relation = Math.min(100, p.relation + warmth);
  p.gifted = s.day;
  const sworn = landOf(clan) === 'melayu' && p.relation >= 60 && p.relation - warmth < 60;
  return { ok: true, state: s, text: `${CLANS[clan].name} accepts your gift. Relations rise by ${warmth}.${sworn ? ' You are sworn friends. Watch for their ship in the morning.' : ''}` };
}

export function askTruce(state: GameState, clan: string): Result {
  const p = state.provinces[clan];
  if (p.truceUntil > state.day) return { ok: false, why: `A truce already holds until day ${p.truceUntil + 1}.` };
  if (p.relation < 15) return { ok: false, why: 'They do not trust you yet. Relations must reach 15.' };
  const s = draftOf(state);
  s.provinces[clan].truceUntil = s.day + 40;
  return { ok: true, state: s, text: `${CLANS[clan].name} agrees to a truce of forty days.` };
}

/** Why a clan would never pay tribute, whatever your army. */
export const tributeBar = (clan: string): string | null =>
  landOf(clan) === 'melayu' ? 'Tanah Melayu pays tribute to no one.' : CLANS[clan].boss ? 'A general of that standing pays no one.' : null;

/** Why a clan would never join you with words alone. */
export const pledgeBar = (clan: string): string | null =>
  landOf(clan) === 'melayu' ? 'They will be your friends, not your vassals.' : CLANS[clan].boss ? 'This general will only yield to a sword.' : null;

/** Chance that a clan bows to a demand for tribute. */
export function tributeOdds(state: GameState, clan: string): number {
  const mine = armyPower(musterable(state));
  const theirs = enemyPower(state, clan);
  return Math.max(0, Math.min(0.95, (mine / Math.max(1, theirs) - 0.7) * 0.7));
}

export function demandTribute(state: GameState, clan: string): Result {
  if (state.provinces[clan].tribute > 0) return { ok: false, why: 'They already pay tribute.' };
  const bar = tributeBar(clan);
  if (bar) return { ok: false, why: bar };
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
  const bar = pledgeBar(clan);
  if (bar) return { ok: false, why: bar };
  if (!inReach(state, clan)) return { ok: false, why: 'Your lands do not touch.' };
  if (state.provinces[clan].relation < 85) return { ok: false, why: 'Relations must reach 85 before they will pledge.' };
  if (state.renown < need) return { ok: false, why: `You need ${need} renown to be worth following.` };
  const s = draftOf(state);
  s.provinces[clan].owned = true;
  s.renown += 10 + threat(state, clan) * 3;
  const text = `${CLANS[clan].name} pledges ${CLANS[clan].province} to you.${s.lesson === null ? ` ${joinLeader(s, clan, threat(state, clan) * 0.6)}` : ''}`;
  s.log.unshift({ day: s.day, text, tone: 'good' });
  return { ok: true, state: s, text };
}

export const canForge = (state: GameState): boolean => state.buildings.some((b) => BUILDINGS[b.kind].sells?.includes('blades'));
