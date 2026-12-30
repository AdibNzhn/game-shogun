import { giftValue, trainCaptains, upgradePrice } from '../game/commands';
import { priceAt } from '../game/villageSim';
import { BUILDINGS, COMBOS, CROP_IDS, CROPS, GOODS, MAX_LEVEL, RECIPES } from '../game/data';
import { bedCount, recipeOpen, recipesAt, seasonOf, storageCap } from '../game/rules';
import type { Building, ComboEffect, GameState, GoodId, GoodsMap, StatId, TechId } from '../game/types';
import { atPost, called } from '../game/callings';
import { TECHS } from '../game/data';
import { techSum, workPower } from '../game/villagers';
import { layoutOf } from '../game/world';
import { button, each, esc, good, icon, many, meter, num, price, when } from './html';
import { thumb } from './buildPanel';
import type { Page } from './view';

export const STAT_NAMES: Record<StatId, string> = { might: 'Might', agility: 'Agility', wit: 'Wit', craft: 'Craft' };
const EFFECTS: Record<ComboEffect, string> = { sale: 'sale prices', recovery: 'rest', speed: 'work speed', yield: 'harvest', insight: 'insight', training: 'training' };
const techName = (id: TechId): string => TECHS[id].name.toLowerCase();

const shelf = (goods: GoodsMap): string => {
  const list = (Object.keys(goods) as GoodId[]).filter((g) => Math.floor(goods[g] as number) > 0);
  return list.length ? each(list, (g) => `<span class="cost">${good(g)}${Math.floor(goods[g] as number)}</span>`) : '<span class="none">Nothing</span>';
};

/** One line on what the building is doing, or what stops it. */
export function statusOf(s: GameState, b: Building): { text: string; bad: boolean } {
  const def = BUILDINGS[b.kind];
  const link = layoutOf(s).links.get(b.id);
  const crew = s.villagers.filter((v) => v.workId === b.id);
  if (link && link.door < 0 && def.role !== 'decor') return { text: 'Boxed in. Leave a free tile beside it.', bad: true };
  if (def.sells && link && !link.onRoad) return { text: 'No road reaches it, so no customers will come.', bad: true };
  if (def.workers && !crew.length) return { text: 'Nobody works here yet.', bad: true };
  const here = crew.filter((v) => v.task.kind === 'work').length;
  if (def.workers && !here) return { text: `${called(crew[0])} is ${crew[0].task.kind === 'rest' || crew[0].task.kind === 'toHome' ? 'resting' : crew[0].task.kind === 'away' ? 'away' : 'on the way'}.`, bad: false };
  if (b.crop) {
    const off = !CROPS[b.crop].seasons.includes(seasonOf(s.day));
    return { text: off ? `${CROPS[b.crop].name} grows slowly in winter.` : `${CROPS[b.crop].name} is growing.`, bad: off };
  }
  if (def.role === 'workshop') return b.making ? { text: `${RECIPES[b.making].name} under way.`, bad: false } : { text: 'Waiting for porters to bring materials.', bad: true };
  if (def.sells) return Object.values(b.input).some((n) => (n as number) >= 1) ? { text: 'Open for business.', bad: false } : { text: 'The shelves are empty.', bad: true };
  if (def.gathers) return { text: `Gathering ${GOODS[def.gathers.good].name.toLowerCase()}.`, bad: false };
  if (b.kind === 'studyHall') return { text: 'Quiet, apart from the pages.', bad: false };
  if (def.beds) return { text: `${many(s.villagers.filter((v) => v.homeId === b.id).length, 'person', 'people')} sleep here.`, bad: false };
  return { text: 'In good order.', bad: false };
}

export function buildingPanel(p: Page): string {
  const { s, v } = p;
  const b = s.buildings.find((o) => o.id === v.building);
  if (!b) return '<p>That building is gone.</p>';
  const def = BUILDINGS[b.kind];
  const link = layoutOf(s).links.get(b.id);
  const crew = s.villagers.filter((o) => o.workId === b.id);
  // Common folk are all much alike, so one of them stands for the rest.
  let common = false;
  const free = s.villagers.filter((o) => o.workId === null && o.task.kind !== 'away' && (b.kind !== 'dojo' || !o.calling)).map((o) => atPost(o, b.kind))
    .sort((x, y) => workPower(y, def.stat) - workPower(x, def.stat)).filter((o) => !o.calling || (!common && (common = true)));
  const status = statusOf(s, b);
  const combos = COMBOS.filter((c) => c.target === b.kind || c.partner === b.kind);
  const active = new Set(link?.combos ?? []);
  const recipes = recipesAt(b.kind);
  const bonus = techSum(s, 'sale');

  return `
    <div class="lead"><span class="pic big">${thumb(p, b.kind)}</span><div>
      ${when(def.role !== 'decor', () => `<p class="lv">Level ${b.level} of ${MAX_LEVEL}</p>`)}
      <p>${esc(def.note)}</p>
      <p class="${status.bad ? 'warn' : 'ok'}">${esc(status.text)}</p>
      ${when(b.crop || b.making, () => meter(b.progress, 'gold', 'Progress'))}
    </div></div>

    ${when(def.workers, () => `<h3>Workers <small>${crew.length} of ${def.workers}, best with ${STAT_NAMES[def.stat].toLowerCase()}</small></h3>
      <ul class="rows">${each(crew, (o) => `<li>${button('villager', esc(o.name), { a: o.id, cls: 'link' })}<span>${STAT_NAMES[def.stat]} ${o.stats[def.stat]}</span>${button('assign', 'Release', { a: o.id, b: '', cls: 'btn small' })}</li>`)}</ul>
      ${when(crew.length < def.workers, () => `<div class="pair">${button('assignBest', `${icon('people')}Send best free villager`, { a: b.id, off: free.length ? null : 'Nobody is free.' })}</div>
        ${when(free.length, () => `<div class="chips">${each(free.slice(0, 6), (o) => button('assign', `${esc(o.name)} <small>${o.stats[def.stat]}</small>`, { a: o.id, b: b.id, cls: 'chip' }))}</div>`)}`)}`)}

    ${when(b.kind === 'dojo', () => {
      const waiting = s.villagers.filter((o) => o.squad && o.workId !== b.id && o.task.kind !== 'away');
      const all = trainCaptains(s);
      return `<h3>Captains</h3>${button('trainAll', `${icon('renown')}Send captains to train`, { off: all.ok ? null : all.why })}
        ${when(waiting.length, () => `<div class="chips">${each(waiting, (o) => button('train', `${esc(o.name)} <small>level ${o.level}</small>`, { a: o.id, cls: 'chip' }))}</div>`)}
        <p class="hint">Training here teaches five times as fast as other work. A captain’s old post goes to someone who is free.</p>`;
    })}

    ${when(b.kind === 'field', () => `<h3>Crop</h3><div class="chips">${each(CROP_IDS.filter((c) => !CROPS[c].wet), (c) => {
      const tech = CROPS[c].tech;
      const lock = tech && !s.techs.includes(tech) ? `Study ${techName(tech)} first.` : null;
      return button('crop', `${good(CROPS[c].good)}${esc(CROPS[c].name)}`, { a: b.id, b: c, cls: 'chip', on: b.crop === c, off: lock });
    })}</div>`)}

    ${when(recipes.length, () => `<h3>Orders</h3><div class="chips">
      ${button('recipe', 'Whatever is needed', { a: b.id, b: '', cls: 'chip', on: !b.recipe })}
      ${each(recipes, (r) => {
        const def2 = RECIPES[r];
        const from = (Object.keys(def2.inputs) as GoodId[]).map((g) => `${def2.inputs[g]}${good(g)}`).join(' ');
        return button('recipe', `${from}<span aria-label="makes">→</span>${def2.qty}${good(def2.output)}`, { a: b.id, b: r, cls: 'chip', on: b.recipe === r, off: recipeOpen(s, r) ? null : `Study ${techName(def2.tech as TechId)} first.`, label: def2.name });
      })}</div>`)}

    ${when(def.sells, () => `<h3>Sells <small>earned ${num(b.earned)} coins</small></h3><ul class="rows">${each(def.sells ?? [], (g) =>
      `<li><span>${good(g)}${esc(GOODS[g].name)}</span><span>${Math.floor(b.input[g] ?? 0)} on the shelf</span><b>${link ? priceAt(s, b, link, g, crew[0], bonus) : GOODS[g].price}</b></li>`)}</ul>`)}
    ${when(def.role === 'workshop', () => `<h3>On the bench</h3><p class="costs">${shelf(b.input)}<span aria-hidden="true">→</span>${shelf(b.output)}</p>`)}
    ${when(def.role === 'raw', () => `<h3>Ready to carry</h3><p class="costs">${shelf(b.output)}</p>`)}
    ${when(def.storage, () => `<h3>Storage</h3><p>The village can keep ${storageCap(s)} of each good.</p>`)}
    ${when(def.beds, () => `<h3>Beds</h3><p>${s.villagers.length} of ${bedCount(s)} beds in the village are taken.</p>`)}

    ${when(combos.length, () => `<h3>Combinations</h3><ul class="rows">${each(combos, (c) => {
      const mine = c.target === b.kind;
      const on = mine && active.has(c);
      return `<li class="${on ? 'done' : ''}"><span><b>${esc(c.name)}</b><small>${mine ? `${esc(BUILDINGS[c.partner].name)} within ${c.radius}` : `Helps a ${esc(BUILDINGS[c.target].name.toLowerCase())} within ${c.radius}`}</small></span><b>+${Math.round(c.value * 100)}% ${EFFECTS[c.effect]}</b></li>`;
    })}</ul>`)}
    ${when(link && def.role !== 'decor', () => `<p class="hint">Charm here is ${(link?.charm ?? 0).toFixed(1)}. Trees and lanterns raise it, and with it prices and rest.</p>`)}

    <div class="foot">
      ${when(def.role !== 'decor' && b.level < MAX_LEVEL, () => button('upgrade', `Improve to level ${b.level + 1}<span class="costs">${price(s, upgradePrice(b))}</span>`, { a: b.id, cls: 'btn main' }))}
      ${button('move', 'Move', { a: b.id })}
      ${when(def.role !== 'decor' && !b.crop, () => button('turn', 'Turn round', { a: b.id }))}
      ${when(b.kind !== 'manor', () => button('demolish', v.sure === `demolish${b.id}` ? 'Tap again to pull down' : 'Pull down', { a: b.id, cls: 'btn danger' }))}
    </div>`;
}

export const giftLine = (g: GoodId): string => `+${giftValue(g)} xp`;
