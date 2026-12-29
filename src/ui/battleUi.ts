/** Orders during a battle, and the report after it. */
import type { Spoils } from '../game/campaign';
import { CLANS, FORMATION_IDS, FORMATIONS, GEAR, SKILLS, WEATHERS } from '../game/data';
import type { Battle, BattleCause, FormationId } from '../game/types';
import type { SpriteAtlas } from '../render/spriteAtlas';
import { crest, weatherIcon } from './clansPanel';
import { button, each, esc, icon, meter, num, when } from './html';
import { picture } from './view';

export interface BattleView {
  battle: Battle;
  cause: BattleCause;
  speed: number;
  paused: boolean;
  sure: boolean;
  spoils: Spoils | null;
}

const living = (b: Battle, side: 0 | 1): number => b.squads.reduce((n, q) => n + (q.side === side ? Math.max(0, q.alive) : 0), 0);
const total = (b: Battle, side: 0 | 1): number => b.squads.reduce((n, q) => n + (q.side === side && (side === 0 || q.alive > 0 || b.stage === 0) ? q.size : 0), 0);
const SHORT: Record<FormationId, string> = { arrowhead: 'Arrowhead', craneWing: 'Crane', stoneWall: 'Wall', looseLeaves: 'Loose' };

export function battleTop({ battle: b }: BattleView): string {
  const side = (i: 0 | 1): string => `<div class="army a${i}">${crest(b.setup.names[i], b.setup.colours[i], 34)}<span><b>${esc(b.setup.names[i])}</b>${meter(living(b, i) / Math.max(1, total(b, i)), i ? 'red' : 'green', `${living(b, i)} standing`)}<small>${living(b, i)} standing, ${FORMATIONS[b.formations[i]].name.toLowerCase()}</small></span></div>`;
  return `${side(0)}<p>${icon(weatherIcon(b.setup.weather))}<span>${esc(b.setup.title)}<small>${WEATHERS[b.setup.weather].name}${b.setup.waves.length > 1 ? `, stage ${b.stage + 1} of ${b.setup.waves.length}` : ''}</small></span></p>${side(1)}`;
}

export function battleOrders(v: BattleView, art: SpriteAtlas): string {
  const b = v.battle;
  const mine = b.squads.filter((q) => q.side === 0);
  return `
    <div class="squads">${each(mine, (q) => {
      const down = q.alive <= 0;
      const cool = SKILLS[q.skill].cooldown;
      const ready = q.skillReady <= 0 && !down && !q.routed;
      return button('skill', `
        <span class="mug">${picture(art, `u:${q.cls}:${b.setup.colours[0]}`, art.unit(q.cls, b.setup.colours[0], 0), 0.9)}</span>
        <span class="txt"><b>${esc(q.name)}</b><small>${down ? 'Fallen' : q.routed ? 'Routed' : `${q.alive} of ${q.size}`}</small>${meter(q.morale / 100, q.morale < 35 ? 'red' : 'blue', `Morale ${Math.round(q.morale)}`)}
        <span class="skill">${esc(SKILLS[q.skill].name)}${ready ? '' : down || q.routed ? '' : ` ${Math.ceil(q.skillReady)}`}</span></span>
        <i class="cool" style="height:${down ? 100 : Math.round((q.skillReady / cool) * 100)}%"></i>`, { a: q.id, cls: `squad${ready ? ' ready' : ''}${down || q.routed ? ' out' : ''}`, label: `${q.name}: ${SKILLS[q.skill].name}` });
    })}</div>
    <div class="orders">
      <span class="group" role="group" aria-label="Formation">${each(FORMATION_IDS, (f) => button('order', SHORT[f], { a: f, cls: 'tab', on: b.formations[0] === f, off: b.formationReady > 0 && b.formations[0] !== f ? `Wait ${Math.ceil(b.formationReady)} seconds between orders.` : null }))}</span>
      <span class="group" role="group" aria-label="Stance">${button('stance', 'Advance', { a: 'advance', cls: 'tab', on: b.stance === 'advance' })}${button('stance', 'Hold', { a: 'hold', cls: 'tab', on: b.stance === 'hold' })}</span>
      <span class="group">${button('auto', 'Auto skills', { cls: 'tab', on: b.autoSkills })}</span>
      <span class="group" role="group" aria-label="Speed">${button('battlePause', icon(v.paused ? 'play' : 'pause', v.paused ? 'Resume' : 'Pause'), { cls: 'tab', on: v.paused })}${each([1, 2, 4], (n) => button('battleSpeed', `${n}×`, { a: n, cls: 'tab', on: v.speed === n }))}</span>
      <span class="group">${button('retreat', v.sure ? 'Tap again to retreat' : 'Retreat', { cls: 'tab bad' })}</span>
    </div>`;
}

export function battleReport({ spoils, cause, battle }: BattleView): string {
  if (!spoils) return '';
  const def = CLANS[cause.clan];
  const secs = Math.round(battle.time);
  return `<div class="sheet report ${spoils.won ? 'won' : 'lost'}" role="dialog" aria-label="Battle report"><h2>${spoils.won ? 'Victory' : 'Defeat'}</h2>
    ${crest(def.name, def.colour, 51)}
    <p>${esc(battle.setup.title)}, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.</p>
    <p class="costs big">${when(spoils.coins, () => `<span class="cost">${icon('coins', 'Coins')}${spoils.coins > 0 ? '+' : '−'}${num(Math.abs(spoils.coins))}</span>`)}${when(spoils.renown, () => `<span class="cost">${icon('renown', 'Renown')}+${spoils.renown}</span>`)}</p>
    ${each(spoils.finds, (g) => `<p class="ok">Taken from the general: ${esc(GEAR[g].name.toLowerCase())}.</p>`)}
    <ul>${each(spoils.lines, (l) => `<li>${esc(l)}</li>`)}</ul>
    ${button('leaveBattle', 'Return to the village', { cls: 'btn main' })}</div>`;
}
