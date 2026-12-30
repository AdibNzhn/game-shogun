/** The scout's report, and weather spelled out as numbers. Shared by every screen that leads to a fight. */
import { CLANS, FORMATION_IDS, FORMATIONS, farUnit, ridesElephants, TERRAINS, UNITS, WEATHERS } from '../game/data';
import { effectsOf } from '../game/fieldEffects';
import { scout } from '../game/scouting';
import type { BattleCause, Dress, FieldEffect, ProvinceTerrain, UnitClass, WeatherId } from '../game/types';
import { button, each, esc, icon, many, when } from './html';
import type { IconId } from '../render/icons';
import { captainPicture, picture } from './view';
import { kitOf } from '../render/villageRenderer';
import type { Page } from './view';

export const weatherIcon = (w: WeatherId): IconId => (w === 'clear' ? 'sun' : w === 'rain' ? 'cloud' : w);
const SHORT: Record<UnitClass, string> = { militia: 'Spears', samurai: 'Samurai', archer: 'Archers', cavalry: 'Cavalry', gunner: 'Gunners', ninja: 'Ninja', beast: 'Beasts' };
export const kindName = (c: UnitClass): string => SHORT[c];
const names = (list: UnitClass[]): string => list.map((c) => SHORT[c].toLowerCase()).join(', ');

export const effectText = (e: FieldEffect): string => `${e.who === 'all' ? 'Everyone' : SHORT[e.who]} ${e.stat === 'attack' ? '' : `${e.stat} `}${e.value > 0 ? '+' : '−'}${Math.round(Math.abs(e.value) * 100)}%`;
/** Weather and ground may touch the same thing; show what they come to together. */
function summed(list: FieldEffect[]): FieldEffect[] {
  const out: FieldEffect[] = [];
  for (const e of list) {
    const same = out.find((o) => o.who === e.who && o.stat === e.stat);
    if (same) same.value = (1 + same.value) * (1 + e.value) - 1;
    else out.push({ ...e });
  }
  return out.filter((e) => Math.abs(e.value) >= 0.005);
}
export const effectChips = (list: FieldEffect[]): string => each(summed(list), (e) => `<li class="${e.value > 0 ? 'up' : 'down'}">${effectText(e)}</li>`);

/** Weather and ground with every change they make. `mine` marks the lines that touch your own squads. */
export function fieldNote(weather: WeatherId, terrain: ProvinceTerrain): string {
  const all = effectsOf(weather, terrain);
  return `<p class="sky">${icon(weatherIcon(weather))}<b>${WEATHERS[weather].name}, ${TERRAINS[terrain].name.toLowerCase()}</b></p>
    ${all.length ? `<ul class="fx">${effectChips(all)}</ul>` : '<p class="hint">Nobody gains or loses by it.</p>'}`;
}

function verdict(r: number): { text: string; tone: string } {
  if (r > 1.5) return { text: 'You should win this comfortably.', tone: 'ok' };
  if (r > 1.12) return { text: 'You have the edge.', tone: 'ok' };
  if (r > 0.9) return { text: 'An even fight. Placement and skills will decide it.', tone: '' };
  if (r > 0.65) return { text: 'They are stronger. Change something first.', tone: 'warn' };
  return { text: 'This would be a massacre, and not of them.', tone: 'warn' };
}

export function scoutReport(p: Page, cause: BattleCause): string {
  const { s, art } = p;
  const r = scout(s, cause);
  const say = verdict(r.odds);
  const right = s.formation === r.formation;
  const folk = r.foe.land === 'melayu' ? CLANS[cause.clan].folk ?? 'melayu' : null;
  const face = (cls: UnitClass, colour: string, dress: Dress): string => {
    const beast = cls === 'beast' ? r.foe.waves[0][0].beast ?? 'wolf' : null;
    const sprite = beast ? art.beast(beast, 0) : art.soldier(cls, colour, 0, dress);
    return picture(art, beast ? `a:${beast}` : `u:${dress}:${cls}:${colour}`, sprite, dress === 'gajah' ? 0.5 : 0.8);
  };
  const mine = (id: number | null): string => {
    const v = s.villagers.find((o) => o.id === id);
    return v ? `<span class="item">${captainPicture(art, kitOf(v), s.clanColour, 50)}</span>` : '';
  };
  const called = (c: UnitClass): string => (folk && c !== 'beast' ? farUnit(folk, c).short : SHORT[c]);
  const fightsAs = (c: UnitClass): string => (folk && c !== 'beast' ? `Fight as ${SHORT[c].toLowerCase()}. ` : '');
  return `
    <h3>They bring <small>strongest is level ${Math.max(...r.waves.flat().map((w) => w.level))}</small></h3>
    ${each(r.waves, (wave, i) => `${when(r.waves.length > 1, () => `<p class="hint">${i === r.waves.length - 1 ? 'Then the keep' : `Gate ${i + 1}`}</p>`)}
      <ul class="foes">${each(wave, (w) => `<li>${face(w.cls, r.foe.colour, !folk ? 'isles' : w.cls === 'cavalry' && ridesElephants(folk) ? 'gajah' : folk)}<span><b>${called(w.cls)} ×${w.men}</b><small>${fightsAs(w.cls)}${many(w.squads, 'squad')}, level ${w.level}</small></span></li>`)}</ul>`)}
    ${when(r.bring.length, () => `<p>Bring <b>${names(r.bring)}</b>.</p>`)}
    ${fieldNote(r.foe.weather, r.foe.terrain)}
    <h3>Your squads</h3>
    ${r.mine.length ? `<ul class="rows">${each(r.mine, (m) => `<li>${button('villager', `${mine(m.hero.villagerId)}<span><b>${esc(m.hero.name)}</b><small>${UNITS[m.hero.cls].name}, level ${m.hero.level}, ${m.hero.troops + 1} strong</small></span>`, { a: m.hero.villagerId as number, cls: 'who' })}
        <span class="match">${when(m.good.length, () => `<small class="ok">Beats ${names(m.good)}</small>`)}${when(m.bad.length, () => `<small class="warn">Weak to ${names(m.bad)}</small>`)}${when(!m.good.length && !m.bad.length, () => '<small>Even match</small>')}</span></li>`)}</ul>
      <h3>Formation <small>theirs is ${FORMATIONS[r.foe.formation].name.toLowerCase()}</small></h3>
      <div class="chips">${each(FORMATION_IDS, (f) => button('formation', `<b>${esc(FORMATIONS[f].name)}</b>${when(f === r.formation, () => '<small class="ok">Beats theirs</small>')}`, { a: f, cls: 'chip', on: s.formation === f }))}</div>
      <p class="hint">${esc(FORMATIONS[s.formation].note)}${right ? ' Your blows land 25% harder against theirs.' : FORMATIONS[r.foe.formation].beats === s.formation ? ' <b class="warn">Theirs beats yours: their blows land 25% harder.</b>' : ''}</p>
      <p class="${say.tone}"><b>${say.text}</b></p>` : '<p class="hint">No captains are ready. Open a villager, give them a weapon and let them lead a squad.</p>'}`;
}
