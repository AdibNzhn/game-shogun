/** The campaign map, diplomacy and marching orders. */
import {
  armyPower, enemyPower, enemyWaves, forecast, giftCost, inReach, isAlly, musterable, pledgeRenown, threat, tributeFrom, tributeOdds,
} from '../game/campaign';
import { CLAN_IDS, CLANS, FORMATION_IDS, FORMATIONS, HOME_AT, UNITS, WEATHERS } from '../game/data';
import { ownedProvinces } from '../game/rules';
import type { GameState } from '../game/types';
import { campaignImage } from '../render/campaignMap';
import { crestUrl } from '../render/icons';
import { button, each, esc, icon, many, meter, num, price, when } from './html';
import { picture } from './view';
import type { Page } from './view';

const mood = (n: number): string => (n >= 60 ? 'Sworn friends' : n >= 25 ? 'Friendly' : n >= 0 ? 'Wary' : n >= -40 ? 'Hostile' : 'At war');
export const crest = (name: string, colour: string, size = 34): string => `<img class="px" src="${crestUrl(name, colour)}" width="${size}" height="${size}" alt="">`;

export function chances(mine: number, theirs: number): { text: string; tone: string } {
  const r = mine / Math.max(1, theirs);
  if (r > 1.6) return { text: 'You should win this comfortably.', tone: 'ok' };
  if (r > 1.1) return { text: 'You have the edge.', tone: 'ok' };
  if (r > 0.8) return { text: 'An even fight. Skills and formation will decide it.', tone: '' };
  if (r > 0.5) return { text: 'They are stronger. Expect heavy losses.', tone: 'warn' };
  return { text: 'This would be a massacre, and not of them.', tone: 'warn' };
}

const formationPicker = (s: GameState): string => `<div class="chips">${each(FORMATION_IDS, (f) => button('formation', `<b>${esc(FORMATIONS[f].name)}</b>`, { a: f, cls: 'chip', on: s.formation === f }))}</div>
  <p class="hint">${esc(FORMATIONS[s.formation].note)} Beats ${esc(FORMATIONS[FORMATIONS[s.formation].beats].name.toLowerCase())}.</p>`;

/** Your captains, their formation and how they compare. Shared by marches and raids. */
export function muster({ s, art }: Page, theirs: number): string {
  const heroes = musterable(s);
  const mine = armyPower(heroes);
  const verdict = chances(mine, theirs);
  return `${heroes.length ? `<div class="chips people">${each(heroes, (h) => {
    const v = s.villagers.find((o) => o.id === h.villagerId);
    return button('villager', `${picture(art, `u:${h.cls}:${s.clanColour}`, art.unit(h.cls, s.clanColour, 0), 0.8)}<span>${esc(h.name)}<small>${esc(UNITS[h.cls].name)}, level ${h.level}${(v?.stamina ?? 100) < 25 ? ', worn out' : ''}</small></span>`, { a: h.villagerId as number, cls: 'chip' });
  })}</div>${formationPicker(s)}
  <p>Your strength <b>${mine}</b>, theirs <b>${theirs}</b>. <span class="${verdict.tone}">${verdict.text}</span></p>` : '<p class="hint">No captains are ready. Open a villager, give them a weapon and let them lead a squad.</p>'}`;
}

export function clansPanel(p: Page): string {
  const { s, v } = p;
  const reach = CLAN_IDS.filter((c) => inReach(s, c));
  const id = v.clan ?? reach.sort((a, b) => threat(s, a) - threat(s, b))[0] ?? CLAN_IDS[0];
  const def = CLANS[id];
  const st = s.provinces[id];
  const spot = (at: [number, number]): string => `left:${at[0]}%;top:${(at[1] / 64) * 100}%`;
  return `
    <p>You hold ${ownedProvinces(s)} of ${CLAN_IDS.length} provinces.${s.cycle > 1 ? ` Cycle ${s.cycle}.` : ''}</p>
    <div class="war">
    <div class="scroll map" tabindex="0" role="region" aria-label="Campaign map"><div class="isles">
      <img class="px" src="${campaignImage(s)}" alt="">
      <span class="prov home" style="${spot(HOME_AT)}">${crest(s.clanName, s.clanColour, 34)}<b>${esc(s.clanName)}</b></span>
      ${each(CLAN_IDS, (c) => {
        const d = CLANS[c];
        const mine = s.provinces[c].owned;
        return `<button type="button" class="prov${mine ? ' mine' : inReach(s, c) ? ' near' : ''}" data-act="clan" data-a="${c}" aria-pressed="${c === id}" style="${spot(d.at)}">${mine ? crest(s.clanName, s.clanColour, 26) : crest(d.name, d.colour, d.boss ? 34 : 26)}<b>${esc(d.province)}</b></button>`;
      })}
    </div></div>
    <section class="detail">
      <h3>${esc(def.province)} <small>${esc(def.name)} clan, ${def.terrain}</small></h3>
      ${st.owned ? `<p class="ok">Yours. It pays ${tributeFrom(id)} coins a day.</p>` : `
        <p>Led by ${esc(def.general)}. Threat ${threat(s, id)}${def.walls ? `, behind ${many(def.walls, 'gate')}` : ', in the open field'}. Fights in ${esc(FORMATIONS[def.formation].name.toLowerCase())}.</p>
        <label>${mood(st.relation)} (${st.relation})</label>${meter((st.relation + 100) / 200, st.relation < 0 ? 'red' : 'green', `Relation ${st.relation}`)}
        ${when(st.truceUntil > s.day, () => `<p class="ok">Truce for ${many(st.truceUntil - s.day, 'more day', 'more days')}.</p>`)}
        ${when(isAlly(s, id), () => '<p class="ok">Allies. They send goods every season.</p>')}
        ${when(st.tribute, () => `<p class="ok">Pays you ${st.tribute} coins a day in tribute.</p>`)}
        <div class="chips">
          ${button('envoy', `Send gift ${price(s, { coins: giftCost(s, id), goods: {} })}`, { a: id, cls: 'chip', off: st.gifted > s.day - 3 ? 'Wait three days between gifts.' : null })}
          ${button('truce', 'Ask for truce', { a: id, cls: 'chip', off: st.truceUntil > s.day ? 'A truce already holds.' : st.relation < 15 ? 'Relations must reach 15.' : null })}
          ${button('tribute', `Demand tribute (${Math.round(tributeOdds(s, id) * 100)}%)`, { a: id, cls: 'chip', off: st.tribute ? 'They already pay.' : def.boss ? 'A general of that standing pays no one.' : tributeOdds(s, id) <= 0 ? 'They would laugh. Muster a stronger army first.' : null })}
          ${button('pledge', 'Ask them to join', { a: id, cls: 'chip', off: def.boss ? 'This general will only yield to a sword.' : st.relation < 85 ? 'Relations must reach 85.' : s.renown < pledgeRenown(s, id) ? `You need ${num(pledgeRenown(s, id))} renown.` : null })}
        </div>
        ${inReach(s, id) ? `<h3>March <small>${icon(weatherIcon(forecast(s)))}${esc(WEATHERS[forecast(s)].name)} expected. ${esc(WEATHERS[forecast(s)].note)}</small></h3>
          <p>They field ${enemyWaves(s, id).map((w) => w.map((h) => UNITS[h.cls].name.toLowerCase()).join(', ')).map((t, i, all) => (all.length > 1 ? `<b>${i + 1}.</b> ${t}` : t)).join('; ')}.</p>
          ${muster(p, enemyPower(s, id))}
          <div class="foot">${button('march', `${icon('sword')}March on ${esc(def.province)}`, { a: id, cls: 'btn main', off: !musterable(s).length ? 'Muster a squad first.' : st.truceUntil > s.day ? 'A truce holds. Breaking it would shame you.' : null })}</div>` : '<p class="hint">Too far to march. Take a province beside it first.</p>'}`}
    </section></div>`;
}

export const weatherIcon = (w: string): 'sun' | 'cloud' | 'fog' | 'snow' | 'wind' => (w === 'clear' ? 'sun' : w === 'rain' ? 'cloud' : (w as 'fog' | 'snow' | 'wind'));
