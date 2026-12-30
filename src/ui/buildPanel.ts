import { buildPrice, landLeft, lockedReason, plotCost } from '../game/commands';
import { BRIDGE_COST, BUILDING_IDS, BUILDINGS, CLEAR_COST, ROAD_COST, ROCK_COST } from '../game/data';
import type { BuildingId } from '../game/types';
import { button, each, esc, icon, price, tabs } from './html';
import { picture } from './view';
import type { BuildTab, Page } from './view';

const TABS: [BuildTab, string][] = [['farm', 'Land'], ['work', 'Workshops'], ['shop', 'Shops'], ['town', 'Town'], ['garden', 'Garden']];
const tabOf = (id: BuildingId): BuildTab => {
  const { role } = BUILDINGS[id];
  return role === 'raw' ? 'farm' : role === 'workshop' ? 'work' : role === 'shop' ? 'shop' : role === 'decor' ? 'garden' : 'town';
};

export const thumb = ({ art }: Page, id: BuildingId): string => {
  const sprite = art.building(id, 'spring', 2, id === 'field' ? 'buckwheat' : 'rice');
  return picture(art, `b:${id}`, sprite, Math.min(1, 72 / sprite.w, 76 / sprite.h));
};

export function buildPanel(p: Page): string {
  const { s, v } = p;
  const list = BUILDING_IDS.filter((id) => id !== 'manor' && tabOf(id) === v.buildTab);
  return `
    <div class="pair">
      ${button('road', `${icon('road')}<b>Road</b><small>${ROAD_COST} coins a tile, bridges ${BRIDGE_COST}. Drag to draw.</small>`, { cls: 'btn tool' })}
      ${button('clear', `${icon('hammer')}<b>Clear</b><small>Trees ${CLEAR_COST} coins, rocks ${ROCK_COST}. Drag over an area.</small>`, { cls: 'btn tool' })}
      ${button('move', `${icon('map')}<b>Move</b><small>Free. Pick a building up and set it down elsewhere.</small>`, { cls: 'btn tool' })}
    </div>
    ${tabs('buildTab', TABS, v.buildTab)}
    <div class="cards">${each(list, (id) => {
      const def = BUILDINGS[id];
      const lock = lockedReason(s, id);
      return button('place', `<span class="pic">${thumb(p, id)}</span><span class="txt"><b>${esc(def.name)}</b><small>${esc(def.note)}</small>${
        lock ? `<em>${esc(lock)}</em>` : `<span class="costs">${price(s, buildPrice(s, id))}</span>`}</span>`, { a: id, cls: 'card', off: lock });
    })}</div>
    <p class="hint">${landLeft(s) ? `New land costs ${plotCost(s)} coins. Tap a misty plot at the edge of the village to claim it.` : 'You have all the land a village this size can look after.'}</p>`;
}
