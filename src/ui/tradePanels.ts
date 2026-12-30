/** Trade, study and journeys. */
import { festivalPrice, studyProblem } from '../game/commands';
import { BUILDINGS, EXPEDITION_IDS, EXPEDITIONS, GEAR, GOOD_IDS, GOODS, RANKS, TECH_IDS, TECHS } from '../game/data';
import { mealsInStock, rankOf, storageCap } from '../game/rules';
import type { GoodId, TechId } from '../game/types';
import { appetite } from '../game/villagers';
import { button, each, esc, good, icon, many, meter, num, price, when } from './html';
import { face, gearFacts } from './peoplePanel';
import { itemPicture } from './view';
import type { Page } from './view';

export function tradePanel({ s, art }: Page): string {
  const cap = storageCap(s);
  const eats = s.villagers.reduce((n, v) => n + appetite(v), 0);
  const rest = 10 - (s.day - s.lastFestival);
  return `
    ${when(s.caravan, () => `<h3>Caravan at the gate <small>${s.caravan && s.caravan.until > s.day ? `leaves in ${many(s.caravan.until - s.day + 1, 'day')}` : 'leaves tonight'}</small></h3>
      <ul class="rows">${each(s.caravan?.offers ?? [], (o, i) => `<li>${o.gear ? itemPicture(art, o.gear) : ''}<span class="txt">${o.gear ? `<b>${esc(GEAR[o.gear].name)}</b><small>${esc(gearFacts(GEAR[o.gear]))}</small>` : `${good(o.good as GoodId)}${o.qty} ${esc(GOODS[o.good as GoodId].name.toLowerCase())}`}</span>${o.sold ? '<em>Sold</em>' : button('offer', price(s, { coins: o.coins, goods: {} }), { a: i, cls: 'btn small', label: `Buy for ${o.coins} coins` })}</li>`)}</ul>`)}
    <h3>Orders from patrons</h3>
    ${s.requests.length ? `<ul class="rows">${each(s.requests, (r) => {
      const have = Math.floor(s.stock[r.good]);
      return `<li><span><b>${esc(r.patron)}</b><small>wants ${r.qty}${good(r.good)}, ${r.due === s.day ? 'today' : `within ${many(r.due - s.day + 1, 'day')}`}. Pays ${r.coins}${icon('coins', 'coins')} and ${r.renown}${icon('renown', 'renown')}</small></span>${button('request', have >= r.qty ? 'Deliver' : `${have} of ${r.qty}`, { a: r.id, cls: 'btn small', off: have >= r.qty ? null : 'Not enough in the store yet.' })}</li>`;
    })}</ul>` : '<p class="hint">No orders today. New ones arrive every few days and pay about double.</p>'}
    <h3>Festival</h3>
    <p>${s.festivalUntil >= s.day ? 'Drums on the road! Crowds are more than doubled and prices are up 15%.' : 'Two days of crowds, better prices and rested villagers.'}</p>
    ${when(s.festivalUntil < s.day, () => button('festival', `Hold a festival<span class="costs">${price(s, festivalPrice(s))}</span>`, { cls: 'btn main', off: rest > 0 ? `People need a rest. Try again in ${many(rest, 'day')}.` : null }))}
    <h3>Storehouse <small>room for ${num(cap)} of each</small></h3>
    <p class="${s.hungry ? 'warn' : ''}">${many(mealsInStock(s), 'meal')} stored; the village eats ${eats} a day.</p>
    <ul class="goods">${each(GOOD_IDS, (g) => `<li>${good(g)}<span>${esc(GOODS[g].name)}</span><b>${num(s.stock[g])}</b>${meter(s.stock[g] / cap, s.stock[g] >= cap ? 'red' : 'gold', `${Math.floor(s.stock[g])} of ${cap}`)}</li>`)}</ul>`;
}

const COL = 232, ROW = 70, NODE_W = 158, NODE_H = 54;
export function studyPanel({ s, v }: Page): string {
  const chosen = v.tech ?? TECH_IDS.find((t) => !s.techs.includes(t) && TECHS[t].requires.every((r) => s.techs.includes(r))) ?? TECH_IDS[0];
  const def = TECHS[chosen];
  const why = studyProblem(s, chosen);
  const place = (id: TechId): [number, number] => [TECHS[id].at[0] * COL, TECHS[id].at[1] * ROW];
  const lines = TECH_IDS.flatMap((id) => TECHS[id].requires.map((r) => {
    const [ax, ay] = place(r), [bx, by] = place(id);
    const x0 = ax + NODE_W, y0 = ay + NODE_H / 2, x1 = bx, y1 = by + NODE_H / 2;
    // Each row of the tree bends in its own lane, so lines never run into one another.
    const mid = x1 - 14 - TECHS[r].at[1] * 8;
    return `<path d="M${x0} ${y0}H${mid}V${y1}H${x1}" class="${id === chosen ? 'need' : s.techs.includes(r) ? 'lit' : ''}"/>`;
  })).join('');
  const opens = def.effects.flatMap((e) => (e.kind === 'building' ? [BUILDINGS[e.id].name] : []));
  return `
    <p>${icon('insight')} <b>${num(s.insight)}</b> insight. Study halls and shrines gather more.</p>
    <section class="detail"><h3>${esc(def.name)}</h3><p>${esc(def.note)}${opens.length ? ` Opens: ${esc(opens.join(', ').toLowerCase())}.` : ''}</p>
      ${s.techs.includes(chosen) ? '<p class="ok">Your people know this.</p>' : button('study', `Study<span class="costs"><span class="cost${s.insight < def.insight ? ' lack' : ''}">${icon('insight', 'Insight')}${def.insight}</span>${price(s, { coins: def.coins, goods: {} })}</span>`, { a: chosen, cls: 'btn main', off: why })}
      ${when(why && !s.techs.includes(chosen), () => `<p class="hint">${esc(why as string)}</p>`)}</section>
    <div class="scroll" tabindex="0" role="region" aria-label="Technique tree"><div class="tree" style="width:${COL * 3 + NODE_W}px;height:${ROW * 6 + NODE_H}px">
      <svg width="100%" height="100%" aria-hidden="true">${lines}</svg>
      ${each(TECH_IDS, (id) => {
        const known = s.techs.includes(id);
        const open = !known && TECHS[id].requires.every((r) => s.techs.includes(r));
        const [x, y] = place(id);
        return `<button type="button" data-act="tech" data-a="${id}" aria-pressed="${id === chosen}" class="node ${known ? 'known' : open ? 'open' : ''}" style="left:${x}px;top:${y}px;width:${NODE_W}px;height:${NODE_H}px"><b>${esc(TECHS[id].name)}</b><small>${known ? 'Known' : `${icon('insight')}${TECHS[id].insight}`}</small></button>`;
      })}</div></div>`;
}

export function journeysPanel(p: Page): string {
  const { s, v } = p;
  const rank = rankOf(s.renown);
  const site = v.site ? EXPEDITIONS[v.site] : null;
  const ready = s.villagers.filter((o) => o.task.kind !== 'away').sort((a, b) => b.stats.agility + b.level - a.stats.agility - a.level);
  const nameOf = (id: number): string => s.villagers.find((o) => o.id === id)?.name ?? 'Someone';
  return `
    ${when(s.expeditions.length, () => `<h3>On the road</h3><ul class="rows">${each(s.expeditions, (e) => `<li><span><b>${esc(EXPEDITIONS[e.site].name)}</b><small>${esc(e.members.map(nameOf).join(', '))}</small></span><b>${e.returnDay - s.day <= 1 ? 'Back tomorrow' : `${e.returnDay - s.day} days`}</b></li>`)}</ul>`)}
    <h3>Where to?</h3>
    <div class="cards">${each(EXPEDITION_IDS, (id) => {
      const e = EXPEDITIONS[id];
      const lock = rank < e.rank ? `Opens when you are a ${RANKS[e.rank].name.toLowerCase()}.` : s.expeditions.some((r) => r.site === id) ? 'A party is already there.' : null;
      return button('site', `<span class="txt"><b>${esc(e.name)}</b><small>${esc(e.note)}</small>${lock ? `<em>${esc(lock)}</em>` : `<small>${many(e.days, 'day')}. Finds ${(Object.keys(e.loot) as GoodId[]).map(good).join('')}${icon('coins', 'coins')} and rare gear. ${e.danger < 0.15 ? 'Safe' : e.danger < 0.35 ? 'Risky' : 'Dangerous'}.</small>`}</span>`, { a: id, cls: 'card', off: lock, on: v.site === id });
    })}</div>
    ${when(site, () => `<h3>Who goes? <small>${v.party.length} of 3 chosen</small></h3>
      <div class="chips people">${each(ready.slice(0, 24), (o) => button('party', `${face(p, o)}<span>${esc(o.name)}<small>Agility ${o.stats.agility}, level ${o.level}</small></span>`, { a: o.id, cls: 'chip', on: v.party.includes(o.id) }))}</div>
      <div class="foot">${button('depart', `Set out for ${esc((site as { name: string }).name)}`, { cls: 'btn main', off: v.party.length ? null : 'Choose one to three villagers.' })}</div>`)}`;
}
