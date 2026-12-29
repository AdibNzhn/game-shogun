/** Raiders and challengers: who they are, the scout's report, and the choice to fight. */
import { foeOf, musterable } from '../game/campaign';
import { CHALLENGES } from '../game/challenges';
import { GEAR } from '../game/data';
import { HEROES } from '../game/heroes';
import type { ChallengeId } from '../game/types';
import { crest } from './clansPanel';
import { button, esc, icon, many, num } from './html';
import { scoutReport } from './scoutUi';
import type { Page } from './view';

export function foePanel(p: Page): string {
  const { s, v } = p;
  const cause = v.foe === 'raid' && s.raid ? { kind: 'raid' as const, clan: s.raid.clan } : s.challenge ? { kind: 'challenge' as const, clan: s.challenge.id } : null;
  if (!cause) return '<p>They have gone.</p>';
  const foe = foeOf(s, cause);
  const none = musterable(s).length ? null : 'Muster a squad first.';
  const head = `<div class="lead">${crest(foe.name, foe.colour, 51)}<div><p class="lv">${esc(foe.title)}</p>`;
  if (cause.kind === 'raid') return `${head}<p>They want ${num(s.raid?.payoff ?? 0)} coins. If you do nothing they take more.</p></div></div>
    ${scoutReport(p, cause)}
    <div class="foot">${button('defend', `${icon('sword')}Fight them`, { cls: 'btn main', off: none })}${button('payRaid', `Pay ${num(s.raid?.payoff ?? 0)}`, { off: s.coins >= (s.raid?.payoff ?? 0) ? null : 'You cannot afford their price.' })}</div>`;
  const def = CHALLENGES[cause.clan as ChallengeId];
  const first = !s.beaten[cause.clan as ChallengeId];
  return `${head}<p>${esc(def.text)}</p></div></div>
    <p>Beat them for coins and renown${first && def.hero ? `, and <b>${esc(HEROES[def.hero].name)} ${esc(HEROES[def.hero].title)}</b> joins you` : first && def.gear ? `, and a <b>${esc(GEAR[def.gear].name.toLowerCase())}</b> to fight beside a captain` : ''}. ${s.challenge ? `They leave in ${many(s.challenge.until - s.day + 1, 'day')}.` : ''}</p>
    <p class="hint">If nobody answers: ${esc(def.ignore)}</p>
    ${scoutReport(p, cause)}
    <div class="foot">${button('challenge', `${icon('sword')}Go and meet them`, { cls: 'btn main', off: none })}</div>`;
}
