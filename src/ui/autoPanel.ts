/** The steward: one master switch, a switch for each job, and what has been done lately. */
import { AUTO_JOB_IDS, AUTO_JOBS, RESERVES } from '../game/steward';
import type { GameState } from '../game/types';
import { button, each, esc, icon, num } from './html';
import type { Page } from './view';

export function autoPanel({ s, v }: Page): string {
  const { auto } = s;
  return `
    <p>The steward runs the village for you, by the same rules and at the same prices. You can still do anything yourself.</p>
    ${button('autoOn', auto.on ? 'Auto is on. Press to stop' : 'Turn auto on', { cls: `btn main master${auto.on ? ' lit' : ''}`, on: auto.on })}
    <h3>What to take care of</h3>
    <ul class="rows">${each(AUTO_JOB_IDS, (id) => `<li><span><b>${AUTO_JOBS[id].name}</b><small>${AUTO_JOBS[id].note}</small></span>${button('autoJob', auto[id] ? 'On' : 'Off', { a: id, cls: 'btn small toggle', on: auto[id], label: AUTO_JOBS[id].name })}</li>`)}</ul>
    <h3>Coins to keep</h3>
    <p class="hint">The steward never spends below this.</p>
    <div class="chips" role="group" aria-label="Coins to keep">${each(RESERVES, (n) => button('autoReserve', `${icon('coins')}${num(n)}`, { a: n, cls: 'chip', on: auto.reserve === n, label: `Keep ${n} coins` }))}</div>
    <h3>Lately</h3>
    ${v.news.length ? `<ul class="diary">${each(v.news, (n) => `<li>${esc(n)}</li>`)}</ul>` : `<p class="hint">${auto.on ? 'Nothing yet.' : 'Turn auto on and the work will be listed here.'}</p>`}
    <p class="hint">Marching on other clans is always left to you.</p>`;
}

export const autoButton = (s: GameState, open: boolean): string =>
  button('panel', `<i></i><b>Auto</b><span>${s.auto.on ? 'On' : 'Off'}</span>`, { a: 'auto', cls: `autobtn${s.auto.on ? ' lit' : ''}`, on: open, label: `Auto is ${s.auto.on ? 'on' : 'off'}. Open its settings` });
