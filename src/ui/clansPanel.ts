/** The campaign map, diplomacy and marching orders. */
import { defenders, envoyProblem, forecast, giftCost, HOUSE_AID, inReach, isAlly, landOf, musterable, pledgeBar, pledgeRenown, threat, tributeBar, tributeFrom, tributeOdds } from '../game/campaign';
import { CHALLENGES, visitorProblem } from '../game/challenges';
import { FAR_SHORE, HOME_AT, SHEET, STATES } from '../game/atlas';
import { CLANS, FORMATIONS, GEAR, LEADERS, MELAYU_IDS, ROYAL_CITY, WEATHERS } from '../game/data';
import { giftText, HEROES } from '../game/heroes';
import { lessonBars } from '../game/lesson';
import { ownedProvinces, settled } from '../game/rules';
import type { GameState, HeroId } from '../game/types';
import { campaignImage, onMap } from '../render/campaignMap';
import { crestUrl } from '../render/icons';
import { button, each, esc, icon, many, meter, num, price, when } from './html';
import { scoutReport, weatherIcon } from './scoutUi';
import type { Page } from './view';

const mood = (n: number): string => (n >= 60 ? 'Sworn friends' : n >= 25 ? 'Friendly' : n >= 0 ? 'Wary' : n >= -40 ? 'Hostile' : 'At war');
export const crest = (name: string, colour: string, size = 34): string => `<img class="px" src="${crestUrl(name, colour)}" width="${size}" height="${size}" alt="">`;

export function clansPanel(p: Page): string {
  const { s, v } = p;
  const land = s.lesson === null && v.clan ? landOf(v.clan) : 'isles';
  const far = land === 'melayu';
  const ids = onMap(s, land);
  const reach = ids.filter((c) => inReach(s, c));
  const id = v.clan ?? reach.sort((a, b) => threat(s, a) - threat(s, b))[0] ?? ids[0];
  const def = CLANS[id];
  const st = s.provinces[id];
  const spot = (at: [number, number]): string => `left:${at[0]}%;top:${(at[1] / SHEET[land][1]) * 100}%`;
  return `
    ${when(s.lesson === null, () => `<div class="chips maps" role="group" aria-label="Map">${button('land', 'Japan', { a: 'isles', cls: 'chip', on: !far })}${button('land', 'Tanah Melayu', { a: 'melayu', cls: 'chip', on: far })}${when(!far, () => button('whole', v.whole ? 'Close up' : 'Whole map', { cls: 'chip' }))}</div>`)}
    <p>${far ? `Five houses across the sea, the hardest fight there is. Try whenever you like. ${MELAYU_IDS.filter((c) => settled(s, c)).length} of 5 are won or your friends.` : `You hold ${ownedProvinces(s)} of ${ids.length} provinces.`}${s.cycle > 1 ? ` Cycle ${s.cycle}.` : ''}</p>
    ${when(s.challenge, () => { const c = CHALLENGES[(s.challenge as NonNullable<GameState['challenge']>).id]; return button('foe', `${crest(c.foe, c.colour, 26)}<span><b>${esc(c.name)}</b><small>Waiting outside the village. See the report.</small></span>`, { a: 'challenge', cls: 'chip wide' }); })}
    <div class="war">
    <div class="scroll map" tabindex="0" role="region" aria-label="Campaign map"><div class="isles ${land}${v.whole && !far ? ' whole' : ''}">
      <img class="px" src="${campaignImage(s, land)}" alt="">
      ${far ? '' : `<span class="prov home" style="${spot(HOME_AT)}">${crest(s.clanName, s.clanColour, 34)}<b>${esc(s.clanName)}</b></span>`}
      ${when(!far && s.lesson === null, () => `<button type="button" class="prov far" data-act="land" data-a="melayu" style="${spot(FAR_SHORE)}"><b>Tanah Melayu</b></button>`)}
      ${when(far, () => each(STATES, (t) => `<span class="state" style="${spot(t.at)}">${esc(t.name)}</span>`))}
      ${each(ids, (c) => {
        const d = CLANS[c];
        const mine = s.provinces[c].owned;
        return `<button type="button" class="prov${mine ? ' mine' : inReach(s, c) ? ' near' : ''}" data-act="clan" data-a="${c}" aria-pressed="${c === id}" style="${spot(d.at)}">${mine ? crest(s.clanName, s.clanColour, 26) : crest(d.name, d.colour, d.boss ? 34 : 26)}<b>${esc(d.province)}</b></button>`;
      })}
    </div></div>
    <section class="detail">
      <h3>${esc(def.province)} <small>${far ? '' : `${esc(def.name)} clan, `}${def.terrain}</small></h3>
      <p class="tale"><b>${esc(def.general)}.</b> ${esc(LEADERS[id].tale)}${when(!st.owned && s.lesson === null, () => ` Win here and they come to live with you.`)}</p>
      ${st.owned ? `<p class="ok">Yours. It pays ${tributeFrom(id)} coins a day.</p>` : `
        <p>Threat ${threat(s, id)}${def.walls ? `, behind ${many(def.walls, 'gate')}` : ', in the open field'}. Fights in ${esc(FORMATIONS[def.formation].name.toLowerCase())}.</p>
        <label>${mood(st.relation)} (${st.relation})</label>${meter((st.relation + 100) / 200, st.relation < 0 ? 'red' : 'green', `Relation ${st.relation}`)}
        ${when(far, () => houseNote(s, id))}
        ${when(st.truceUntil > s.day, () => `<p class="ok">Truce for ${many(st.truceUntil - s.day, 'more day', 'more days')}.</p>`)}
        ${when(isAlly(s, id), () => '<p class="ok">Allies. They send goods every season.</p>')}
        ${when(st.tribute, () => `<p class="ok">Pays you ${st.tribute} coins a day in tribute.</p>`)}
        <div class="chips">
          ${button('envoy', `Send gift ${price(s, { coins: giftCost(s, id), goods: {} })}`, { a: id, cls: 'chip', off: envoyProblem(s, id) })}
          ${button('truce', 'Ask for truce', { a: id, cls: 'chip', off: st.truceUntil > s.day ? 'A truce already holds.' : st.relation < 15 ? 'Relations must reach 15.' : null })}
          ${button('tribute', tributeBar(id) ? 'Demand tribute' : `Demand tribute (${Math.round(tributeOdds(s, id) * 100)}%)`, { a: id, cls: 'chip', off: st.tribute ? 'They already pay.' : tributeBar(id) ?? (tributeOdds(s, id) <= 0 ? 'They would laugh. Muster a stronger army first.' : null) })}
          ${button('pledge', 'Ask them to join', { a: id, cls: 'chip', off: lessonBars(s, id, 'pledge') ?? pledgeBar(id) ?? (st.relation < 85 ? 'Relations must reach 85.' : s.renown < pledgeRenown(s, id) ? `You need ${num(pledgeRenown(s, id))} renown.` : null) })}
        </div>
        ${inReach(s, id) ? `${scoutReport(p, { kind: 'conquest', clan: id })}
          ${when(s.lesson === null, () => `<p class="hint">Tomorrow: ${icon(weatherIcon(forecast(s, 1, land)))}${WEATHERS[forecast(s, 1, land)].name.toLowerCase()}. The day after: ${icon(weatherIcon(forecast(s, 2, land)))}${WEATHERS[forecast(s, 2, land)].name.toLowerCase()}.</p>`)}
          <div class="foot">${button('march', v.sure === `march${id}` ? 'They are your friends. Tap again to attack' : `${icon('sword')}${far ? 'Sail to' : 'March on'} ${esc(def.province)}`, { a: id, cls: 'btn main', off: !musterable(s).length ? 'Muster a squad first.' : lessonBars(s, id, 'march') ?? (st.truceUntil > s.day ? 'A truce holds. Breaking it would shame you.' : null) })}</div>` : '<p class="hint">Too far to march. Take a province beside it first.</p>'}`}
    </section></div>`;
}

/** What a house across the sea offers a friend or a conqueror, and who stands behind Melaka. */
function houseNote(s: GameState, id: string): string {
  const { sends, prize } = CLANS[id];
  const hero = HEROES[sends as HeroId];
  const st = s.provinces[id];
  const kin = id === ROYAL_CITY ? defenders(s) : [];
  return `${when(kin.length, () => `<p class="warn">${esc(kin.map((c) => CLANS[c].name).join(', '))} still stand${kin.length === 1 ? 's' : ''} with Melaka: +${kin.length * HOUSE_AID} threat. Beat them or befriend them first.</p>`)}
    <ul class="gifts"><li class="up"><b>As a friend</b> ${st.sent ? `${esc(hero.name)} already lives with you.` : `At relation 60, ${esc(hero.name)} ${esc(hero.title)} comes to live with you: level ${hero.level}, might ${hero.stats.might}, agility ${hero.stats.agility}, wit ${hero.stats.wit}, craft ${hero.stats.craft}. ${esc(giftText(sends as HeroId, hero.level as number))}`}</li>
    <li class="up"><b>As a conqueror</b> ${esc(CLANS[id].general)} joins you and you take their ${esc(GEAR[prize as string].name)}, but you lose the friendship of the others.</li></ul>`;
}

/** A hero at the gate, with what they are good and bad at. */
export function visitorCard(s: GameState): string {
  if (!s.visitor) return '';
  const def = HEROES[s.visitor.hero];
  return `<div class="raid visitor"><div><b>${esc(def.name)} ${esc(def.title)}</b> <small>is at the gate. ${esc(def.story)}</small>
    <ul class="gifts"><li class="up"><b>${esc(def.gift.name)}</b> ${esc(giftText(s.visitor.hero, 1))}</li><li class="down"><b>${esc(def.flaw.name)}</b> ${esc(def.flaw.say)}</li></ul>
    <div class="pair">${button('welcomeHero', s.visitor.coins ? `Welcome them <span class="costs">${price(s, { coins: s.visitor.coins, goods: {} })}</span>` : 'Welcome them', { cls: 'btn main', off: visitorProblem(s) })}${when(s.lesson === null, () => button('refuseHero', 'Not today'))}</div></div></div>`;
}
