/** Placing the army, orders during a battle, and the report after it. */
import type { Spoils } from '../game/campaign';
import { FORMATION_IDS, FORMATIONS, GEAR, WEATHERS } from '../game/data';
import { formationEdge } from '../game/battleSim';
import { effectsOf, skillName } from '../game/fieldEffects';
import { formationAgainst } from '../game/scouting';
import type { Battle, BattleCause, FormationId } from '../game/types';
import type { Kit, SpriteAtlas } from '../render/spriteAtlas';
import { crest } from './clansPanel';
import { button, each, esc, icon, meter, num, when } from './html';
import { effectChips, weatherIcon } from './scoutUi';
import { captainPicture, picture } from './view';

export interface BattleView {
  battle: Battle;
  cause: BattleCause;
  /** What your captains carry, wear and ride. */
  kits: ReadonlyMap<number, Kit>;
  speed: number;
  paused: boolean;
  sure: boolean;
  spoils: Spoils | null;
  /** The squad the next order is for; -1 is all of them. */
  pick: number;
  /** Where a dragged captain would go, and the enemy squad under the pointer. */
  to: { x: number; y: number } | null;
  foe: number;
  /** The view has been moved by hand. */
  wandering: boolean;
}

const living = (b: Battle, side: 0 | 1): number => b.squads.reduce((n, q) => n + (q.side === side ? Math.max(0, q.alive) : 0), 0);
const total = (b: Battle, side: 0 | 1): number => b.squads.reduce((n, q) => n + (q.side === side && (side === 0 || q.alive > 0 || b.stage === 0) ? q.size : 0), 0);
const SHORT: Record<FormationId, string> = { arrowhead: 'Arrowhead', craneWing: 'Crane', stoneWall: 'Wall', looseLeaves: 'Loose' };

export function battleTop({ battle: b }: BattleView): string {
  const { setup } = b;
  const side = (i: 0 | 1): string => `<div class="army a${i}">${crest(setup.names[i], setup.colours[i], 34)}<span><b>${esc(setup.names[i])}</b>${meter(living(b, i) / Math.max(1, total(b, i)), i ? 'red' : 'green', `${living(b, i)} standing`)}<small>${living(b, i)} standing, ${FORMATIONS[b.formations[i]].name.toLowerCase()}${formationEdge(b, i) ? `, <b class="edge">+${Math.round(formationEdge(b, i) * 100)}%</b>` : ''}</small></span></div>`;
  const fx = effectsOf(setup.weather, setup.terrain);
  return `${side(0)}<div class="mid${b.phase === 'fight' ? ' busy' : ''}"><p>${icon(weatherIcon(setup.weather))}<span>${esc(setup.title)}<small>${WEATHERS[setup.weather].name}${setup.waves.length > 1 ? `, stage ${b.stage + 1} of ${setup.waves.length}` : ''}</small></span></p>${when(fx.length, () => `<ul class="fx">${effectChips(fx)}</ul>`)}</div>${side(1)}`;
}

export function battleOrders(v: BattleView, art: SpriteAtlas): string {
  const b = v.battle;
  const placing = b.phase === 'deploy';
  const mine = b.squads.filter((q) => q.side === 0);
  const chosen = b.squads[v.pick];
  const best = formationAgainst(b.formations[1]);
  const mug = (q: Battle['squads'][number]): string => {
    const kit = q.villagerId === null ? undefined : v.kits.get(q.villagerId);
    if (kit) return captainPicture(art, kit, b.setup.colours[0], 50);
    return picture(art, `u:${q.look.dress}:${q.cls}:${b.setup.colours[0]}`, art.soldier(q.cls, b.setup.colours[0], 0, q.look.dress), q.look.dress === 'gajah' ? 0.48 : 0.8);
  };
  const doing = (id: number): string => {
    const { order } = b.squads[id];
    return order.kind === 'attack' ? 'Hunting' : order.kind === 'lead' ? 'Yours' : order.kind === 'move' ? 'Marching' : order.kind === 'hold' ? 'Holding' : 'Charging';
  };
  const same = (kind: 'charge' | 'hold'): boolean => (chosen ? chosen.order.kind === kind : mine.filter((q) => q.alive > 0 && !q.routed).every((q) => q.order.kind === kind));
  return `
    <p class="tip">${placing ? 'Drag a captain anywhere behind the dashed line. Press Fight when you are ready.'
      : b.lead >= 0 ? `You are ${esc(b.squads[b.lead].name)}. Hold a finger or the mouse where you want to go, or use WASD.`
        : chosen ? `${esc(chosen.name)}: tap the ground to move there, or an enemy to attack.` : 'Tap a captain to give orders. Drag the ground to look around.'}</p>
    <div class="squads">${each(mine, (q) => {
      const down = q.alive <= 0;
      const out = down || q.routed;
      const ready = q.skillReady <= 0 && !out;
      return `<div class="squad${ready && !placing ? ' ready' : ''}${out ? ' out' : ''}${q.id === v.pick ? ' picked' : ''}">
        ${button('pick', `<span class="mug">${mug(q)}</span>
        <span class="txt"><b>${esc(q.name)}</b><small>${down ? 'Fallen' : q.routed ? 'Routed' : placing ? `${q.size} strong` : `${q.alive} of ${q.size}`}</small>${when(!placing, () => `${meter(q.morale / 100, q.morale < 35 ? 'red' : 'blue', `Morale ${Math.round(q.morale)}`)}<small class="now">${out ? '' : doing(q.id)}</small>`)}</span>`, { a: q.id, cls: 'pick', on: q.id === v.pick, label: `Choose ${q.name}` })}
        ${when(!placing, () => button('skill', `${esc(skillName(q))}${ready || out ? '' : ` ${Math.ceil(q.skillReady)}`}`, { a: q.id, cls: 'skill', off: ready ? null : 'Not ready yet.', label: `${q.name}: ${skillName(q)}` }))}</div>`;
    })}</div>
    <div class="orders">
      <span class="group" role="group" aria-label="Formation">${each(FORMATION_IDS, (f) => button('order', `${SHORT[f]}${when(f === best, () => '<i class="star" title="Beats their formation">★</i>')}`, { a: f, cls: 'tab', on: b.formations[0] === f, off: b.formationReady > 0 && b.formations[0] !== f ? `Wait ${Math.ceil(b.formationReady)} seconds between orders.` : null }))}</span>
      ${placing ? `<span class="group">${button('beginFight', `${icon('sword')}Fight`, { cls: 'btn main go' })}</span>${when(v.cause.kind !== 'raid', () => `<span class="group">${button('callOff', 'Go home', { cls: 'tab' })}</span>`)}` : `
      <span class="group" role="group" aria-label="Orders"><span class="tab whom">${chosen ? esc(chosen.name) : 'Everyone'}</span>${button('stance', 'Charge', { a: 'charge', cls: 'tab', on: same('charge') })}${button('stance', 'Hold', { a: 'hold', cls: 'tab', on: same('hold') })}${when(chosen, () => (b.lead === v.pick ? button('lead', 'Let go', { a: -1, cls: 'tab', on: true }) : button('lead', 'Control', { a: v.pick, cls: 'tab' })))}</span>
      <span class="group">${button('auto', 'Auto skills', { cls: 'tab', on: b.autoSkills })}</span>
      <span class="group" role="group" aria-label="Speed">${button('battlePause', icon(v.paused ? 'play' : 'pause', v.paused ? 'Resume' : 'Pause'), { cls: 'tab', on: v.paused })}${each([1, 2, 4], (n) => button('battleSpeed', `${n}×`, { a: n, cls: 'tab', on: v.speed === n }))}</span>
      <span class="group">${button('retreat', v.sure ? 'Tap again to retreat' : 'Retreat', { cls: 'tab bad' })}</span>`}
      ${when(v.wandering, () => `<span class="group">${button('recentre', 'Follow', { cls: 'tab' })}</span>`)}
    </div>`;
}

export function battleReport({ spoils, battle }: BattleView): string {
  if (!spoils) return '';
  const secs = Math.round(battle.time);
  const { setup } = battle;
  return `<div class="sheet report ${spoils.won ? 'won' : 'lost'}" role="dialog" aria-label="Battle report"><h2>${spoils.won ? 'Victory' : 'Defeat'}</h2>
    ${crest(setup.names[1], setup.colours[1], 51)}
    <p>${esc(setup.title)}, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.</p>
    <p class="costs big">${when(spoils.coins, () => `<span class="cost">${icon('coins', 'Coins')}${spoils.coins > 0 ? '+' : '−'}${num(Math.abs(spoils.coins))}</span>`)}${when(spoils.renown, () => `<span class="cost">${icon('renown', 'Renown')}+${spoils.renown}</span>`)}</p>
    ${each(spoils.finds, (g) => `<p class="ok">Brought home: ${esc(GEAR[g].land ? GEAR[g].name : GEAR[g].name.toLowerCase())}.</p>`)}
    <ul>${each(spoils.lines, (l) => `<li>${esc(l)}</li>`)}</ul>
    ${button('leaveBattle', 'Return to the village', { cls: 'btn main' })}</div>`;
}
