import { GOALS, RANKS } from '../game/data';
import { CLANS } from '../game/data';
import { forecast } from '../game/campaign';
import { CHALLENGES } from '../game/challenges';
import { LESSON, lessonStep } from '../game/lesson';
import { progressOf } from '../game/dailyLife';
import { outgrown, refitLoss } from '../game/refit';
import { spareHands } from '../game/steward';
import { bedCount, dayOfSeason, mealsInStock, rankOf, roomFor, seasonOf, yearOf } from '../game/rules';
import type { GameState } from '../game/types';
import { nameRoom } from '../game/arrivals';
import { named } from '../game/callings';
import { crest, visitorCard } from './clansPanel';
import { weatherIcon } from './scoutUi';
import { button, each, esc, icon, many, meter, num, price, when } from './html';
import type { IconId } from '../render/icons';
import type { PanelId, View } from './view';

export function topBar(s: GameState, v: View): string {
  const rank = rankOf(s.renown);
  const next = RANKS[rank + 1];
  const share = next ? (s.renown - RANKS[rank].renown) / (next.renown - RANKS[rank].renown) : 1;
  /** Every figure opens the page about it. Only the Stores key lights up for the stores, not three at once. */
  const chip = (id: IconId, text: string, label: string, act: string, a?: PanelId, bad = false): string =>
    `<li class="${[bad ? 'bad' : '', id === 'renown' ? 'fame' : ''].join(' ').trim()}" title="${label}">${button(act, `${icon(id)}<b>${text}</b>`, { a, cls: 'chipkey', label: `${label}: ${text}`, on: a && a !== 'stores' ? v.panel === a : undefined })}</li>`;
  const hour = Math.floor(s.hour);
  return `
    <div class="crest">${crest(s.clanName, s.clanColour, 34)}<span><b>${esc(s.clanName)}</b><small>${RANKS[rank].name}</small>${meter(share, 'gold', next ? `${Math.floor(s.renown)} of ${next.renown} renown` : 'Highest rank')}</span></div>
    <ul class="noren">
      ${chip('coins', num(s.coins), 'Coins', 'panel', 'stores')}
      ${chip('food', num(mealsInStock(s)), 'Meals in the store', 'panel', 'stores', s.hungry || mealsInStock(s) < s.villagers.length)}
      ${chip('people', `${s.villagers.length}/${Math.min(bedCount(s), roomFor(s))}`, 'Villagers, and how many there is room for', 'panel', 'people')}
      ${chip('insight', num(s.insight), 'Insight', 'panel', 'study')}
      ${chip('renown', num(s.renown), 'Renown', 'chronicle')}
      <li class="all" title="Everything in the store">${button('panel', `${icon('trade')}<b>Stores</b>`, { a: 'stores', cls: 'chipkey', on: v.panel === 'stores' })}</li>
    </ul>
    <div class="clock">
      <span class="date">${icon(weatherIcon(forecast(s)), 'Weather')}<span><b class="cap">${seasonOf(s.day)} ${dayOfSeason(s.day)}</b><small>Year ${yearOf(s.day)}, ${hour % 12 || 12}${hour < 12 ? ' am' : ' pm'}</small></span></span>
      <span class="speeds" role="group" aria-label="Speed">${button('speed', icon('pause', 'Pause'), { a: 0, cls: 'sp', on: v.speed === 0 })}${each([1, 2, 4], (n) => button('speed', `${n}×`, { a: n, cls: 'sp', on: v.speed === n, label: `Speed ${n}` }))}</span>
    </div>`;
}

const DOCK: [PanelId, IconId, string][] = [['build', 'hammer', 'Build'], ['people', 'people', 'People'], ['trade', 'trade', 'Trade'], ['study', 'insight', 'Study'], ['journeys', 'boots', 'Trips'], ['clans', 'map', 'Clans'], ['almanac', 'book', 'Guide'], ['settings', 'gear', 'Setup']];

export function dock(s: GameState, v: View, studyReady: boolean): string {
  const free = spareHands(s);
  const badge: Partial<Record<PanelId, string>> = {
    people: free ? String(free) : s.waiting.length && named(s).length < nameRoom(s) ? '!' : '',
    trade: s.caravan || s.requests.some((r) => s.stock[r.good] >= r.qty) ? '!' : '',
    study: studyReady ? '!' : '',
    clans: s.raid || s.challenge ? '!' : '',
  };
  return each(DOCK, ([id, i, name]) => button('panel', `${icon(i)}<span>${name}</span>${badge[id] ? `<em>${badge[id]}</em>` : ''}`, { a: id, cls: 'dk', on: v.panel === id }));
}

export function goalCard(s: GameState, v: View): string {
  const step = lessonStep(s);
  if (step) return `<div class="lesson"><small>Lesson ${(s.lesson as number) + 1} of ${LESSON.length}</small><b>${esc(step.title)}</b><p>${esc(step.text)}</p>${meter((s.lesson as number) / LESSON.length, 'gold', 'Lessons done')}${button('skipLesson', v.sure === 'skipLesson' ? 'Tap again to skip' : 'Skip the lessons', { cls: 'skip' })}</div>`;
  const goal = GOALS[s.goal];
  if (!goal) return '';
  const now = Math.min(goal.check.count, progressOf(s, goal.check));
  return `${button('goal', `<small>Next goal</small><b>${esc(goal.title)}</b><span>${now}/${goal.check.count}</span>`, { cls: 'goalhead', label: `Goal: ${goal.title}` })}
    ${when(v.goalOpen, () => `<p>${esc(goal.hint)}</p><p class="costs">${price({ ...s, coins: Infinity }, { coins: goal.coins, goods: {} })}<span class="cost">${icon('renown', 'Renown')}${goal.renown}</span></p>`)}`;
}

/** Whoever is at the edge of the village and wants an answer, the most pressing first. */
export function raidCard(s: GameState, v: View): string {
  if (s.raid) {
    const def = CLANS[s.raid.clan];
    return `<div class="raid">${crest(def.name, def.colour, 34)}<div><b>${esc(def.name)} raiders ${s.raid.day > s.day ? 'arrive tomorrow' : 'are at the gate'}</b>
      <small>They want ${num(s.raid.payoff)} coins. If you do nothing they take more.</small>
      <div class="pair">${button('foe', `${icon('sword')}See the report`, { a: 'raid', cls: 'btn main' })}${button('payRaid', `Pay ${num(s.raid.payoff)}`, { off: s.coins >= s.raid.payoff ? null : 'You cannot afford their price.' })}</div></div></div>`;
  }
  if (!s.asIs && outgrown(s)) {
    const { people, plots } = refitLoss(s);
    const loss = [people ? many(people, 'person', 'people') : '', plots ? many(plots, 'plot') : ''].filter(Boolean).join(' and ');
    return `<div class="raid">${crest(s.clanName, s.clanColour, 34)}<div><b>This village is built to the old rules</b>
      <small>Villages are smaller now. Fitting yours to the new rules gives up ${loss} and the buildings you cannot staff. Coins, rank, study, provinces, captains, heroes and gear all stay.</small>
      <div class="pair">${button('refit', v.sure === 'refit' ? 'Tap again to fit it' : 'Fit to the new rules', { cls: 'btn main' })}${button('asIs', 'Keep as it is')}</div></div></div>`;
  }
  if (s.visitor) return visitorCard(s);
  if (!s.challenge) return '';
  const def = CHALLENGES[s.challenge.id];
  return `<div class="raid">${crest(def.foe, def.colour, 34)}<div><b>${esc(def.name)}</b> <small>${esc(def.text)}</small>
    <div class="pair">${button('foe', `${icon('sword')}See the report`, { a: 'challenge', cls: 'btn main' })}</div></div></div>`;
}

export function toolBar(title: string, note: string, bad: boolean, place: boolean): string {
  return `<span class="what"><b>${title}</b><small class="${bad ? 'lack' : ''}">${note}</small><small class="mouse">Right-click to stop, right-drag to move the map.</small></span>${when(place, () => button('turn', 'Turn', { cls: 'btn', label: 'Turn the building to face the other way' }) + button('confirmPlace', 'Place here', { cls: 'btn main', off: bad ? note.replace(/<[^>]*>/g, '') : null }))}${button('done', 'Done', { cls: 'btn' })}`;
}
