/** Everything the village owns, on one page. Opened from the bar along the top. */
import { BUILDING_IDS, BUILDINGS, CROP_IDS, CROPS, GOODS, RECIPE_IDS, RECIPES } from '../game/data';
import { mealsInStock, storageCap } from '../game/rules';
import type { GoodId } from '../game/types';
import { appetite } from '../game/villagers';
import { button, each, esc, good, icon, many, meter, num, when } from './html';
import type { Page } from './view';

/** Where a good comes from and where it goes. */
export function goodFacts(g: GoodId): string {
  const recipe = RECIPE_IDS.find((r) => RECIPES[r].output === g);
  const crop = CROP_IDS.find((c) => CROPS[c].good === g);
  const sold = BUILDING_IDS.filter((b) => BUILDINGS[b].sells?.includes(g)).map((b) => BUILDINGS[b].name.toLowerCase());
  const from = recipe ? `Made at the ${BUILDINGS[RECIPES[recipe].at].name.toLowerCase()} from ${(Object.keys(RECIPES[recipe].inputs) as GoodId[]).map((x) => `${RECIPES[recipe].inputs[x]} ${GOODS[x].name.toLowerCase()}`).join(' and ')}.` : crop ? `Grown in a ${CROPS[crop].wet ? 'rice paddy' : 'dry field'}.` : '';
  return [GOODS[g].note, from, sold.length ? `Sold at the ${sold.join(', ')}.` : ''].filter(Boolean).join(' ');
}

const SHELVES: [string, GoodId[]][] = [
  ['Food and drink', ['rice', 'polishedRice', 'buckwheat', 'soba', 'soy', 'miso', 'tea', 'sake']],
  ['Building and forge', ['wood', 'planks', 'ore', 'iron', 'tools', 'blades', 'plates']],
];

export function storesPanel({ s, v }: Page): string {
  const cap = storageCap(s);
  const meals = mealsInStock(s);
  const eats = s.villagers.reduce((n, o) => n + appetite(o), 0);
  const days = Math.floor(meals / Math.max(1, eats));
  const spare = Object.values(s.gear).reduce((n, k) => n + k, 0);
  const full = SHELVES.flatMap(([, list]) => list).filter((g) => s.stock[g] >= cap).length;
  return `
    <ul class="purse">
      <li>${icon('coins')}<b>${num(s.coins)}</b><small>coins</small></li>
      <li>${icon('insight')}<b>${num(s.insight)}</b><small>insight</small></li>
      <li>${icon('renown')}<b>${num(s.renown)}</b><small>renown</small></li>
    </ul>
    <p class="${s.hungry || days < 1 ? 'warn' : ''}">${icon('food')} ${many(meals, 'meal')} stored. The village eats ${num(Math.ceil(eats))} a day, so that is ${days < 1 ? 'less than a day' : `about ${many(days, 'day')}`}.</p>
    <p class="hint">Room for ${num(cap)} of each good. ${full ? `${many(full, 'good is', 'goods are')} full: sell some, or add a storehouse.` : 'Tap one to see where it comes from.'}</p>
    ${each(SHELVES, ([name, list]) => `<h3>${name}</h3><ul class="shelf">${each(list, (g) => {
      const have = s.stock[g], brim = have >= cap;
      return `<li>${button('good', `${good(g)}<span>${esc(GOODS[g].name)}</span><b>${num(have)}</b>${meter(have / cap, brim ? 'red' : 'gold', `${Math.floor(have)} of ${cap}${brim ? ', full' : ''}`)}`, { a: g, cls: `ware${have < 1 ? ' none' : ''}`, on: v.good === g })}</li>${when(v.good === g, () => `<li class="about">${esc(goodFacts(g))} Worth about ${GOODS[g].price} coins each.</li>`)}`;
    })}</ul>`)}
    <div class="foot">${button('armoury', `${icon('sword')}Gear <small>${spare ? `${num(spare)} spare` : 'none spare'}</small>`)}${button('panel', `${icon('trade')}Trade`, { a: 'trade' })}</div>`;
}
