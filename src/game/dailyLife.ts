/** What happens once a day: meals, tribute, orders, caravans, homecomings and luck. */
import { joinNamed } from './arrivals';
import { called, named } from './callings';
import { joinHero, rollChallenge } from './challenges';
import { isAlly, rollRaid, tributeFrom } from './campaign';
import {
  CLAN_IDS, CLANS, DAYS_PER_SEASON, DAYS_PER_YEAR, EXPEDITIONS, FINAL_YEAR, GEAR, GEAR_IDS, GOALS, GOOD_IDS, GOODS, MELAYU_IDS, PATRONS,
} from './data';
import { HEROES } from './heroes';
import { pick, rand, randInt, randRange } from './rng';
import { ownedProvinces, rankOf, scoreOf, seasonOf, settled, storageCap, yearOf } from './rules';
import type { CaravanOffer, GameState, GoalCheck, GoodId, SimEvent, VillageEvent } from './types';
import { appetite, lootBonus, techSum } from './villagers';
import { layoutOf, startingTiles, tileX, tileY } from './world';

const LOG_LENGTH = 60;

/** `s` is a draft and is edited in place. */
export function startDay(s: GameState, events: SimEvent[]): void {
  const say = (text: string, tone: VillageEvent['tone']): void => {
    s.log.unshift({ day: s.day, text, tone });
    events.push({ kind: 'notice', text, tone });
  };
  feed(s, say);
  collectTribute(s);
  bringHome(s, say);
  welcomeFriends(s, say);
  // Nothing unexpected happens during the lessons.
  if (s.lesson === null) {
    updateRequests(s, say);
    updateCaravan(s, say);
    if (s.day > 4 && rand(s) < 0.12) chance(s, say);
    // Word gets round when a village rises, and somebody comes to see for themselves.
    while (s.famed < rankOf(s.renown)) {
      s.famed++;
      say(joinNamed(s, 'far away', 1 + s.famed * 3, 0.5), 'good');
    }
    rollRaid(s, events);
    rollChallenge(s, events);
  }
  if (s.day % DAYS_PER_YEAR === 0) closeYear(s, say);
  for (const id of CLAN_IDS) {
    const p = s.provinces[id];
    // Old grudges and old favours both fade.
    const rest = Math.round(10 - CLANS[id].temper * 50);
    if (s.day % 5 === 0 && p.relation !== rest && p.relation < 60) p.relation += Math.sign(rest - p.relation);
  }
  if (s.log.length > LOG_LENGTH) s.log.length = LOG_LENGTH;
}

type Say = (text: string, tone: VillageEvent['tone']) => void;

function feed(s: GameState, say: Say): void {
  let hungry = 0;
  for (const v of s.villagers) if (v.task.kind !== 'away') hungry += appetite(v);
  // Plain food first; fine food only when the rice is gone.
  const larder = GOOD_IDS.filter((g) => GOODS[g].food > 0).sort((a, b) => GOODS[a].price / GOODS[a].food - GOODS[b].price / GOODS[b].food);
  for (const g of larder) {
    if (hungry <= 0) break;
    const eat = Math.min(s.stock[g], Math.ceil(hungry / GOODS[g].food));
    s.stock[g] -= eat;
    hungry -= eat * GOODS[g].food;
  }
  const was = s.hungry;
  // A bowl or two short is shared round; a real shortage slows everyone.
  s.hungry = hungry > Math.max(1, s.villagers.length * 0.15);
  if (s.hungry) {
    for (const v of s.villagers) v.stamina = Math.max(0, v.stamina - 25);
    if (!was) say('There was not enough food today. Everyone works slowly until the store fills.', 'bad');
  }
}

function collectTribute(s: GameState): void {
  for (const id of CLAN_IDS) {
    const p = s.provinces[id];
    s.coins += p.owned ? tributeFrom(id) : p.tribute;
    if (isAlly(s, id) && s.day % DAYS_PER_SEASON === 3) {
      const good = pick(s, ['rice', 'wood', 'ore', 'tea', 'planks'] as GoodId[]);
      s.stock[good] += 12;
      s.log.unshift({ day: s.day, text: `${CLANS[id].name} sends a cart of ${GOODS[good].name.toLowerCase()} as a friend.`, tone: 'good' });
    }
  }
}

/** A house across the sea sends its best to a friend, once. */
function welcomeFriends(s: GameState, say: Say): void {
  for (const id of MELAYU_IDS) {
    const p = s.provinces[id];
    const hero = CLANS[id].sends;
    if (!hero || p.sent || !isAlly(s, id)) continue;
    p.sent = true;
    const { name, title } = HEROES[hero];
    if (s.villagers.some((v) => v.hero === hero)) {
      const gift = CLANS[id].prize as string;
      s.gear[gift] = (s.gear[gift] ?? 0) + 1;
      say(`A ship from ${CLANS[id].province}. ${name} is already with you, so they send a ${GEAR[gift].name} instead.`, 'good');
      continue;
    }
    joinHero(s, hero);
    say(`A ship from ${CLANS[id].province} brings ${name} ${title}, who has come to live with you.`, 'good');
  }
}

/** Goods the village could plausibly deliver soon. */
function orderable(s: GameState): GoodId[] {
  const made = GOOD_IDS.filter((g) => (s.totals.made[g] ?? 0) > 0);
  return made.length ? made : ['rice', 'wood'];
}

function updateRequests(s: GameState, say: Say): void {
  s.requests = s.requests.filter((r) => r.due >= s.day);
  if (s.day < 3 || s.requests.length >= 3 || rand(s) > 0.4) return;
  const good = pick(s, orderable(s));
  const rank = rankOf(s.renown);
  const qty = Math.round((randRange(s, 90, 170) * (1 + rank * 0.7)) / GOODS[good].price / 2) + 2;
  const patron = pick(s, PATRONS);
  s.requests.push({
    id: s.nextId++, patron, good, qty,
    coins: Math.round(qty * GOODS[good].price * randRange(s, 1.7, 2.3)), renown: 6 + rank * 5, due: s.day + randInt(s, 6, 10),
  });
  say(`${patron} orders ${qty} ${GOODS[good].name.toLowerCase()}.`, 'plain');
}

function updateCaravan(s: GameState, say: Say): void {
  if (s.caravan && s.day > s.caravan.until) s.caravan = null;
  if (s.caravan || s.day % 9 !== 5) return;
  const rank = rankOf(s.renown);
  const offers: CaravanOffer[] = [];
  const rare = GEAR_IDS.filter((g) => !GEAR[g].forged && !GEAR[g].land && GEAR[g].cost.coins <= 350 + rank * 450);
  for (let i = 0; i < 2 && rare.length; i++) {
    const gear = rare.splice(Math.floor(rand(s) * rare.length), 1)[0];
    offers.push({ gear, good: null, qty: 1, coins: Math.round(GEAR[gear].cost.coins * randRange(s, 0.9, 1.25)), sold: false });
  }
  const bulk = [...GOOD_IDS];
  for (let i = 0; i < 3; i++) {
    const good = bulk.splice(Math.floor(rand(s) * bulk.length), 1)[0];
    const qty = Math.max(3, Math.round((80 + rank * 60) / GOODS[good].price));
    offers.push({ gear: null, good, qty, coins: Math.round(qty * GOODS[good].price * randRange(s, 1.0, 1.5)), sold: false });
  }
  s.caravan = { until: s.day + 2, offers };
  say('A caravan has stopped by the gate. It leaves in three days.', 'good');
}

function bringHome(s: GameState, say: Say): void {
  const back = s.expeditions.filter((e) => e.returnDay <= s.day);
  if (!back.length) return;
  s.expeditions = s.expeditions.filter((e) => e.returnDay > s.day);
  const gate = layoutOf(s).gates[0];
  for (const run of back) {
    const site = EXPEDITIONS[run.site];
    const party = s.villagers.filter((v) => run.members.includes(v.id));
    const luck = 1 + party.reduce((n, v) => n + lootBonus(v), 0) + techSum(s, 'expedition') + (party.length - 1) * 0.25;
    const skill = party.reduce((n, v) => n + v.stats.agility + v.level, 0) / Math.max(1, party.length);
    const trouble = rand(s) < Math.max(0.02, site.danger - skill * 0.008);
    const cut = trouble ? 0.4 : 1;
    const found: string[] = [];
    for (const key in site.loot) {
      const good = key as GoodId;
      const qty = Math.round((site.loot[good] as number) * luck * cut * randRange(s, 0.7, 1.2));
      if (qty <= 0) continue;
      s.stock[good] = Math.min(Math.max(s.stock[good], storageCap(s)), s.stock[good] + qty);
      found.push(`${qty} ${GOODS[good].name.toLowerCase()}`);
    }
    const coins = Math.round(randInt(s, site.coins[0], site.coins[1]) * luck * cut);
    s.coins += coins;
    if (!trouble && rand(s) < 0.28 * luck) {
      const gear = pick(s, site.finds);
      s.gear[gear] = (s.gear[gear] ?? 0) + 1;
      found.push(GEAR[gear].name.toLowerCase());
    }
    for (const v of party) {
      v.task = { kind: 'idle', wait: 0 };
      v.x = tileX(gate);
      v.y = tileY(gate);
      v.path = [];
      v.leg = 0;
      v.stamina = trouble ? 10 : 50;
      v.xp += 12 * site.days;
      v.stats.agility += rand(s) < 0.3 ? 1 : 0;
    }
    s.totals.expeditions++;
    s.renown += site.days * 2;
    const names = party.map(called).join(' and ') || 'The party';
    say(`${names} returned from ${site.name}${trouble ? ' bruised' : ''} with ${coins} coins, ${found.join(', ')}.`, trouble ? 'plain' : 'good');
  }
}

function chance(s: GameState, say: Say): void {
  const season = seasonOf(s.day);
  const rank = rankOf(s.renown);
  const purse = 30 + rank * 40;
  const options: (() => void)[] = [
    () => { s.coins += purse; say(`A lost courier is grateful for directions: ${purse} coins.`, 'good'); },
    () => { s.stock.wood += 15; say('The river left a tangle of driftwood on the bank: 15 timber.', 'good'); },
    () => { s.insight += 8 + rank * 4; say('A travelling scholar stayed up all night talking. Insight gained.', 'good'); },
    () => { const v = pick(s, named(s)); v.xp += 30; say(`An old fencing master corrected ${v.name}’s stance for an hour.`, 'good'); },
    () => { const v = pick(s, s.villagers); v.stamina = 0; say(`${called(v)} caught a cold and needs a day in bed.`, 'bad'); },
    () => { const lost = Math.round(s.stock.rice * 0.15); s.stock.rice -= lost; if (lost > 0) say(`Mice got into the store and ate ${lost} rice.`, 'bad'); },
  ];
  if (season === 'autumn') options.push(() => {
    for (const b of s.buildings) if (b.crop && b.progress > 0.3) b.progress = Math.min(0.99, b.progress + 0.4);
    say('A run of golden days. Every crop leaps ahead.', 'good');
  });
  if (season === 'summer') options.push(() => {
    for (const b of s.buildings) if (b.crop) b.progress *= 0.6;
    say('A typhoon flattened the fields. Crops lost some growth.', 'bad');
  });
  if (season === 'spring') options.push(() => { s.renown += 5 + rank * 3; say('Poets came for the blossom and wrote kindly about you.', 'good'); });
  if (season === 'winter') options.push(() => { const lost = Math.min(s.stock.wood, 10); s.stock.wood -= lost; say(`A bitter night. ${lost} timber went on the fires.`, 'bad'); });
  pick(s, options)();
}

function closeYear(s: GameState, say: Say): void {
  const year = yearOf(s.day) - 1;
  const score = scoreOf(s);
  s.records.push({ year, coins: s.coins, renown: Math.floor(s.renown), villagers: s.villagers.length, provinces: ownedProvinces(s), score });
  say(year === FINAL_YEAR ? `Year ${year} ends and the chronicle is judged: ${score} points. Your story goes on.` : `Year ${year} ends with a chronicle score of ${score}.`, 'good');
}

// ---------------------------------------------------------------- goals

const HIGHWAY_TILES = startingTiles().reduce((n, t) => n + t, 0);

export function progressOf(s: GameState, check: GoalCheck): number {
  switch (check.kind) {
    case 'building': return s.buildings.filter((b) => b.kind === check.id).length;
    case 'made': return s.totals.made[check.id] ?? 0;
    case 'roads': return s.tiles.reduce((n, t) => n + (t === 1 ? 1 : 0), 0) - HIGHWAY_TILES;
    case 'villagers': return s.villagers.length;
    case 'sales': return s.totals.sales;
    case 'provinces': return ownedProvinces(s);
    case 'melayu': return MELAYU_IDS.filter((c) => settled(s, c)).length;
    case 'techs': return s.techs.length;
    case 'plots': return s.plots.filter(Boolean).length - 1;
    case 'squads': return s.villagers.filter((v) => v.squad).length;
    case 'expeditions': return s.totals.expeditions + s.expeditions.length;
    case 'requests': return s.totals.requests;
    case 'combos': {
      let n = 0;
      for (const link of layoutOf(s).links.values()) n += link.combos.length;
      return n;
    }
  }
}

export function checkGoal(s: GameState, events: SimEvent[]): void {
  if (s.lesson !== null) return;
  const goal = GOALS[s.goal];
  if (!goal || progressOf(s, goal.check) < goal.check.count) return;
  s.goal++;
  s.coins += goal.coins;
  s.renown += goal.renown;
  events.push({ kind: 'goal', text: `${goal.title}: done. ${goal.coins} coins, ${goal.renown} renown.` });
}

