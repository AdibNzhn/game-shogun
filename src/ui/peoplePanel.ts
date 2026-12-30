import { crowd, farewellProblem, gearLock, settlerCost, settlerProblem, trainCaptain, trainCaptains } from '../game/commands';
import { isLeader, nameRoom, retireProblem, stepsAside, worth } from '../game/arrivals';
import { called, CALLING_IDS, CALLINGS, COMMON_LEVEL, named } from '../game/callings';
import { armyPower, maxSquads, musterable } from '../game/campaign';
import { BUILDINGS, GEAR, GEAR_IDS, GOOD_IDS, RANKS, SKILLS, TRAITS, UNITS } from '../game/data';
import { giftText, giftTier, HEROES, TIER_LEVELS } from '../game/heroes';
import { beatenBy } from '../game/scouting';
import { bedCount, rankOf, roomFor } from '../game/rules';
import { openPosts, portersWanted, spareHands } from '../game/steward';
import { honours, ranking, RANKING_IDS, RANKINGS } from '../game/rankings';
import type { GameState, GearDef, GearSlot, StatId, Villager } from '../game/types';
import { carryLimit, GEAR_SLOTS, heroSpecOf, squadPower, unitClassOf, xpToNext } from '../game/villagers';
import { kitOf, villagerLook } from '../render/villageRenderer';
import { giftLine, STAT_NAMES } from './buildingPanel';
import { button, each, esc, good, icon, many, meter, num, price, tabs, when } from './html';
import { kindName } from './scoutUi';
import { captainPicture, itemPicture, picture } from './view';
import type { Page } from './view';

const SLOT_NAMES: Record<GearSlot, string> = { weapon: 'Weapon', armor: 'Armour', mount: 'Mount', pet: 'Companion' };
const TABS = [['all', 'Named'], ['free', 'Workers'], ['captains', 'Captains'], ['ranking', 'Ranking'], ['gear', 'Gear']] as const;

export const face = ({ art }: Page, v: Villager, scale = 1): string => {
  const look = villagerLook(v, 'stand');
  look.load = null;
  return picture(art, `v:${Object.values(look).join(':')}`, art.walker(look), scale);
};

export function doing(s: GameState, v: Villager): string {
  const post = v.workId === null ? undefined : s.buildings.find((b) => b.id === v.workId);
  switch (v.task.kind) {
    case 'away': return 'Away on a journey';
    case 'rest': return 'Asleep at home';
    case 'toHome': return 'Going home to rest';
    case 'fetch': return `Fetching ${good(v.task.good)}`;
    case 'deliver': return `Carrying ${v.task.qty}${good(v.task.good)}`;
    default: return post ? `${v.task.kind === 'work' ? 'At' : 'Walking to'} the ${esc(BUILDINGS[post.kind].name.toLowerCase())}` : v.task.kind === 'idle' ? 'Porter, waiting for a load' : 'Porter';
  }
}

/** What a piece of gear does, in a few words. */
export function gearFacts(g: GearDef): string {
  const pct = (n: number): string => `${n > 0 ? '+' : ''}${Math.round(n * 100)}%`;
  const out: string[] = [];
  if (g.unit) out.push(UNITS[g.unit].name);
  if (g.attack) out.push(`+${g.attack} attack`);
  if (g.defence) out.push(`+${g.defence} defence`);
  if (g.speed) out.push(`${pct(g.speed)} speed`);
  if (g.haul) out.push(`carries ${g.haul} more`);
  if (g.workSpeed) out.push(`${pct(g.workSpeed)} work`);
  if (g.antiCavalry) out.push(`${pct(g.antiCavalry)} against cavalry`);
  if (g.morale) out.push(`+${g.morale} morale`);
  if (g.loot) out.push(`${pct(g.loot)} finds`);
  if (g.beast) out.push('fights beside its owner');
  return out.join(', ');
}

export function peoplePanel(p: Page): string {
  const { s, v } = p;
  const captains = s.villagers.filter((o) => o.squad).length;
  const list = v.peopleTab === 'captains' ? s.villagers.filter((o) => o.squad) : named(s);
  const beds = bedCount(s);
  const full = settlerProblem(s);
  const leaving = s.lesson === null ? crowd(s).length : 0;
  const about = v.peopleTab === 'ranking' ? '' : `
    <p>${many(s.villagers.length, 'villager')} in ${many(beds, 'bed')}. A ${RANKS[rankOf(s.renown)].name.toLowerCase()} has room for ${roomFor(s)}. ${captains} of ${maxSquads(s)} squads mustered, strength ${armyPower(musterable(s))}.</p>
    ${button('settle', `${icon('people')}Welcome a porter<span class="costs">${price(s, { coins: settlerCost(s), goods: {} })}</span>`, { cls: 'btn main', off: full })}
    ${when(full, () => `<p class="hint">${full}</p>`)}
    ${when(leaving, () => button('thinOut', p.v.sure === 'thinOut' ? `Tap again: ${many(leaving, 'person', 'people')} will leave for good` : `Let ${many(leaving, 'person', 'people')} move on`))}
    ${when(leaving, () => `<p class="hint">The village has more people than it needs. Common folk with no post and the least experience go first. Captains and heroes stay.</p>`)}`;
  const spare = spareHands(s), posts = openPosts(s);
  const give = spare && posts ? button('employ', `${icon('hammer')}Give ${many(spare, 'spare villager')} work`) : '';
  const idle = v.peopleTab === 'all' ? `${give}<p class="hint">${list.length} of ${nameRoom(s)} people with names. More come when you win a province, beat a troublemaker for the first time, or rise in rank. In a full village a porter makes way for them.</p>${waitingList(p)}` : v.peopleTab !== 'free' ? '' : `${give}
    <p class="hint">${s.villagers.filter((o) => o.workId === null).length} without a post carry goods between buildings. About ${portersWanted(s)} are enough here.${spare && !posts ? ' <b>There are more than you need, but every post is taken. Build more farms, workshops or shops.</b>' : ''}</p>`;
  return `${about}
    ${tabs('peopleTab', TABS, v.peopleTab)}
    ${idle}
    ${v.peopleTab === 'gear' ? gearStore(p) : v.peopleTab === 'ranking' ? rankingList(p) : v.peopleTab === 'free' ? workersList(p) : `${when(v.peopleTab === 'captains' && captains, () => {
        const all = trainCaptains(s);
        return button('trainAll', `${icon('renown')}Send captains to the dojo`, { off: all.ok ? null : all.why });
      })}
      <div class="cards">${each(list.slice(0, v.shown), (o) => button('villager', `<span class="pic">${face(p, o, 1.5)}</span><span class="txt"><b>${esc(o.name)}${o.hero ? '<i class="star" title="Hero">★</i>' : ''}${o.squad ? icon('renown', 'Captain') : ''}</b><small>Level ${o.level}. ${doing(s, o)}</small>${meter(o.stamina / 100, o.stamina < 25 ? 'red' : 'green', `Stamina ${Math.round(o.stamina)}`)}</span>`, { a: o.id, cls: `card${o.squad ? ' cap' : ''}` }))}</div>
      ${when(!list.length, () => '<p class="hint">No captains yet. Open somebody with a name and give them a squad.</p>')}
      ${when(list.length > v.shown, () => button('more', `Show more (${list.length - v.shown} left)`))}`}`;
}

/** Newcomers who found every name taken. */
function waitingList({ s, v, ...rest }: Page): string {
  if (!s.waiting.length) return '';
  const p = { s, v, ...rest };
  const aside = named(s).length >= nameRoom(s) ? stepsAside(s) : null;
  const queue = [...s.waiting].sort((a, b) => Number(isLeader(b)) - Number(isLeader(a)) || worth(b) - worth(a));
  return `<h3>Waiting at the gate: ${queue.length}</h3>
    <p class="hint">${aside === null ? 'There is room, so let them in.' : aside ? `Every name is taken. ${esc(aside.name)}, level ${aside.level}, would give theirs up and stay as one of the common folk.` : 'Only heroes and captains have names here. Take somebody off their squad to make room.'} Newcomers wait as long as it takes.</p>
    <div class="cards">${each(queue.slice(0, v.allWaiting ? queue.length : 4), (o) => button('letIn', `<span class="pic">${face(p, o, 1.5)}</span><span class="txt"><b>${v.sure === `letIn${o.id}` && aside ? `Tap again: ${esc(aside.name)} gives up their name` : esc(o.name)}</b><small>Level ${o.level}, from ${esc(o.from ?? 'far away')}. ${(Object.keys(STAT_NAMES) as StatId[]).map((k) => `${STAT_NAMES[k]} ${o.stats[k]}`).join(', ')}.</small></span>`, { a: o.id, cls: 'card', off: aside === undefined ? 'Take somebody off their squad first.' : null }))}</div>
    ${when(queue.length > 4, () => button('allWaiting', v.allWaiting ? 'Show fewer' : `Show all ${queue.length}`))}
    <h3>Living here</h3>`;
}

/** The common folk, gathered by what they do. */
function workersList(p: Page): string {
  const { s, v } = p;
  const groups = CALLING_IDS.map((id) => ({ id, folk: s.villagers.filter((o) => o.calling === id) })).filter((g) => g.folk.length);
  if (!groups.length) return '<p class="hint">Nobody yet. Welcome a porter, then give them a post in a building.</p>';
  return `<div class="cards">${each(groups, ({ id, folk }) => {
    const def = CALLINGS[id];
    const level = Math.round(folk.reduce((n, o) => n + o.level, 0) / folk.length);
    const open = v.folk === id;
    const main = (Object.keys(STAT_NAMES) as StatId[]).reduce((a, k) => (folk[0].stats[k] > folk[0].stats[a] ? k : a));
    return `${button('folk', `<span class="pic">${face(p, folk[0], 1.5)}</span><span class="txt"><b>${def.name} × ${folk.length}</b><small>Level ${level} on average. Best at ${STAT_NAMES[main].toLowerCase()}.</small></span>`, { a: id, cls: 'card', on: open })}
      ${when(open, () => `<ul class="rows folk">${each(folk, (o) => `<li><span>Level ${o.level}. ${doing(s, o)}</span>${button('villager', 'Open', { a: o.id, cls: 'btn small' })}</li>`)}</ul>`)}`;
  })}</div>`;
}

function rankingList(p: Page): string {
  const { s, v } = p;
  const def = RANKINGS[v.rankBy];
  const rows = ranking(s, v.rankBy);
  return `
    <div class="chips rankby" role="group" aria-label="Rank by">${each(RANKING_IDS, (id) => button('rankBy', RANKINGS[id].name, { a: id, cls: 'chip', on: id === v.rankBy }))}</div>
    <p class="hint">${def.note}</p>
    ${rows.length ? `<ol class="cards ranks">${each(rows.slice(0, v.shown), (r) => `<li>${button('villager', `<b class="place${r.place <= 3 ? ` p${r.place}` : ''}">${r.place}</b><span class="pic">${face(p, r.villager)}</span><span class="txt"><b>${esc(r.villager.name)}</b><small>${def.say(def.digits ? r.value.toFixed(def.digits) : num(r.value))}</small>${meter(r.value / rows[0].value, 'gold', `${Math.round((r.value / rows[0].value) * 100)}% of the best`)}</span>`, { a: r.villager.id, cls: 'card' })}</li>`)}</ol>` : `<p>${def.none ?? ''}</p>`}
    ${when(rows.length > v.shown, () => button('more', `Show more (${rows.length - v.shown} left)`))}`;
}

function gearStore({ s, art }: Page): string {
  const owned = GEAR_IDS.filter((id) => s.gear[id] > 0);
  const row = (id: string, tail: string): string => `<li>${itemPicture(art, id)}<span class="txt"><b>${esc(GEAR[id].name)}</b><small>${esc(gearFacts(GEAR[id]))}</small></span>${tail}</li>`;
  return `
    <h3>In the store</h3>
    ${owned.length ? `<ul class="rows">${each(owned, (id) => row(id, `<b>${s.gear[id]}</b>`))}</ul>` : '<p class="hint">Nothing spare. Make something below, then open a villager to equip it.</p>'}
    ${each(GEAR_SLOTS.filter((x) => x !== 'pet'), (slot) => `<h3>${SLOT_NAMES[slot]}s</h3><ul class="rows">${each(GEAR_IDS.filter((id) => GEAR[id].slot === slot && GEAR[id].forged), (id) => {
      const lock = gearLock(s, id);
      return row(id, lock ? `<em>${esc(lock)}</em>` : button('makeGear', `Make<span class="costs">${price(s, GEAR[id].cost)}</span>`, { a: id, cls: 'btn small' }));
    })}</ul>`)}`;
}

/** A hero's gift, how far it has come, and the flaw that comes with it. */
function heroNote(o: Villager): string {
  const id = o.hero as NonNullable<Villager['hero']>;
  const def = HEROES[id];
  const tier = giftTier(o.level);
  const next = TIER_LEVELS[tier];
  return `<p class="lv">★ ${esc(def.title)}</p><p class="hint">${esc(def.story)}</p>
    <ul class="gifts"><li class="up"><b>${esc(def.gift.name)}</b> ${esc(giftText(id, o.level))}<small>Tier ${tier} of ${TIER_LEVELS.length}.${next ? ` At level ${next}: ${esc(giftText(id, next))}` : ' It can grow no further.'}</small></li>
    <li class="down"><b>${esc(def.flaw.name)}</b> ${esc(def.flaw.say)}</li></ul>
    <p class="hint">Leads ${UNITS[def.suits].name.toLowerCase()} best.</p>`;
}

const JOBS: Record<StatId, string> = { might: 'fields, timber and mines', agility: 'walking and journeys', wit: 'shops and the study hall', craft: 'workshops' };
/** What anyone else is best and worst at. */
function plainNote(o: Villager): string {
  const order = (Object.keys(STAT_NAMES) as StatId[]).sort((a, b) => o.stats[b] - o.stats[a]);
  const [top] = order;
  const low = order[order.length - 1];
  return `<ul class="gifts"><li class="up"><b>${STAT_NAMES[top]}</b> Best at ${JOBS[top]}.</li><li class="down"><b>${STAT_NAMES[low]}</b> Weakest at ${JOBS[low]}.</li></ul>`;
}

function matchNote(cls: ReturnType<typeof unitClassOf>): string {
  const good = (Object.keys(UNITS[cls].beats) as (keyof typeof UNITS)[]).map(kindName);
  const bad = beatenBy(cls).map(kindName);
  return `<ul class="gifts"><li class="up">Beats ${good.join(', ').toLowerCase()}.</li><li class="down">Weak to ${bad.join(', ').toLowerCase() || 'nobody in particular'}.</li></ul>`;
}

export function villagerPanel(p: Page): string {
  const { s, v, art } = p;
  const o = s.villagers.find((x) => x.id === v.villager);
  if (!o) return '<p>That villager is gone.</p>';
  const cls = unitClassOf(o);
  const hero = heroSpecOf(s, o);
  const post = o.workId === null ? undefined : s.buildings.find((b) => b.id === o.workId);
  const next = xpToNext(o.level);
  const gifts = GOOD_IDS.filter((g) => s.stock[g] >= 3);
  const slot = v.slot;
  const best = honours(s, o);
  const training = trainCaptain(s, o.id);
  return `
    <div class="lead"><span class="pic big">${o.squad || o.gear.mount ? captainPicture(art, kitOf(o), s.clanColour, 116) : face(p, o, 2)}${when(o.gear.pet, () => itemPicture(art, o.gear.pet as string, 44))}</span><div>
      <p class="lv">Level ${o.level}</p>
      <p>${doing(s, o)}</p>
      <label>Experience ${Math.floor(o.xp)} of ${next}</label>${meter(o.xp / next, 'gold')}
      <label>Stamina ${Math.round(o.stamina)}</label>${meter(o.stamina / 100, o.stamina < 25 ? 'red' : 'green')}
    </div></div>
    ${o.hero ? heroNote(o) : o.calling ? `<p class="hint">One of the common folk. They become whatever their post needs, up to level ${COMMON_LEVEL}. Give them another post and they learn that trade instead.</p>` : plainNote(o)}
    ${when(o.from, () => `<p class="hint">Came here from ${esc(o.from as string)}.</p>`)}
    <ul class="traits">${each(o.traits, (t) => `<li><b>${esc(TRAITS[t].name)}</b><small>${esc(TRAITS[t].note)}</small></li>`)}</ul>
    ${when(best.length, () => `<div class="honours">${each(best, (h) => button('honour', `<b class="place p${h.place}">${h.place}</b>${RANKINGS[h.id].name}`, { a: h.id, cls: 'chip', label: `Number ${h.place}, ${RANKINGS[h.id].name}` }))}</div>`)}
    <div class="stats">${each(Object.keys(STAT_NAMES) as StatId[], (k) => `<div><span>${STAT_NAMES[k]}</span><b>${o.stats[k]}</b>${meter(o.stats[k] / Math.max(40, ...Object.values(o.stats)), 'blue')}</div>`)}</div>
    <h3>Post</h3>
    <div class="pair">${post ? `${button('building', esc(BUILDINGS[post.kind].name), { a: post.id })}${button('assign', 'Release', { a: o.id, b: '' })}` : `<p class="hint">Free to carry up to ${carryLimit(o)} goods at a time. Open a building to give ${o.calling ? 'them' : esc(o.name)} a post.</p>`}${button('find', 'Show on map', { a: o.id })}</div>
    ${when(!o.calling, () => button('train', `${icon('renown')}Train at the dojo`, { a: o.id, off: training.ok ? null : training.why }))}

    <h3>Gear</h3>
    <div class="slots">${each(GEAR_SLOTS, (k) => button('slot', `${o.gear[k] ? itemPicture(art, o.gear[k] as string) : ''}<span><small>${SLOT_NAMES[k]}</small><b>${o.gear[k] ? esc(GEAR[o.gear[k] as string].name) : 'Empty'}</b></span>`, { a: k, cls: `slot${o.gear[k] ? '' : ' empty'}`, on: slot === k }))}</div>
    ${when(slot, () => {
      const k = slot as GearSlot;
      const spare = GEAR_IDS.filter((id) => GEAR[id].slot === k && s.gear[id] > 0);
      return `<ul class="rows">${when(o.gear[k], () => `<li>${itemPicture(art, o.gear[k] as string)}<span class="txt"><b>${esc(GEAR[o.gear[k] as string].name)}</b><small>${esc(gearFacts(GEAR[o.gear[k] as string]))}</small></span>${button('equip', 'Take off', { a: k, b: '', cls: 'btn small' })}</li>`)}
        ${each(spare, (id) => `<li>${itemPicture(art, id)}<span class="txt"><b>${esc(GEAR[id].name)}</b><small>${esc(gearFacts(GEAR[id]))}</small></span>${button('equip', 'Equip', { a: k, b: id, cls: 'btn small' })}</li>`)}</ul>
        ${when(!spare.length, () => `<p class="hint">${k === 'pet' ? 'Companions are found on expeditions or sold by caravans.' : 'None spare. Make some under People, Gear.'}</p>`)}`;
    })}

    ${when(!o.calling, () => `<h3>In battle</h3>
    <p>${esc(UNITS[cls].name)}, strength ${squadPower(hero)}, with ${many(hero.troops, 'soldier')}. <b>${esc(SKILLS[UNITS[cls].skill].name)}:</b> ${esc(SKILLS[UNITS[cls].skill].note)}</p>
    ${matchNote(cls)}
    ${button('squad', o.squad ? 'Leads a squad' : 'Lead a squad', { a: o.id, cls: 'btn toggle', on: o.squad })}`)}

    <h3>Gifts <small>three of anything; ${many(o.gifts, 'gift')} so far</small></h3>
    <div class="chips">${each(gifts, (g) => button('gift', `${good(g)}<small>${giftLine(g)}</small>`, { a: o.id, b: g, cls: 'chip', label: `Give three ${g}` }))}</div>
    ${when(!o.hero && !o.calling, () => `<h3>A quiet life</h3><p class="hint">Give up their name and stay as one of the common folk, at the same post. That frees a place for somebody who waits.</p>${button('retire', p.v.sure === `retire${o.id}` ? `Tap again: ${esc(o.name)} gives up their name` : 'Give up their name', { a: o.id, off: retireProblem(s, o.id) })}`)}
    ${when(!o.hero, () => `<h3>Moving on</h3><p class="hint">Say goodbye to make room for somebody else. Their gear goes back to the store.</p>${button('farewell', p.v.sure === `farewell${o.id}` ? `Tap again: ${esc(called(o))} will leave for good` : 'Say goodbye', { a: o.id, off: farewellProblem(s, o.id) })}`)}`;
}
