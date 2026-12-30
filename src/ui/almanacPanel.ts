/** The encyclopedia and the settings page. */
import { BUILDING_IDS, BUILDINGS, CLAN_COLOURS, CLANS, COMBOS, CROP_IDS, CROPS, farUnit, FINAL_YEAR, FOLKS, FORMATION_IDS, FORMATIONS, GEAR, GEAR_IDS, GOOD_IDS, GOODS, keys, MELAYU_IDS, RANKS, RECIPE_IDS, RECIPES, ridesElephants, SKILLS, TERRAINS, TRAVELLER_KINDS, TRAVELLERS, UNIT_CLASSES, UNITS, WEATHER_IDS, WEATHERS } from '../game/data';
import { ROYAL_FRIENDS } from '../game/campaign';
import { effectText } from './scoutUi';
import { CHALLENGE_IDS, CHALLENGES } from '../game/challenges';
import { outgrown } from '../game/refit';
import { giftText, HERO_IDS, HEROES, TIER_LEVELS } from '../game/heroes';
import { united as allUnited, scoreOf, yearOf, dayOfSeason, seasonOf } from '../game/rules';
import type { GoodId } from '../game/types';
import { button, each, esc, good, num, tabs, when } from './html';
import { gearFacts } from './peoplePanel';
import { picture } from './view';
import type { Page } from './view';

const TABS = [['guide', 'How to play'], ['goods', 'Goods'], ['combos', 'Combinations'], ['war', 'War'], ['heroes', 'Heroes'], ['gear', 'Gear'], ['chronicle', 'Chronicle']] as const;
const EFFECT = { sale: 'better prices', recovery: 'faster rest', speed: 'faster work', yield: 'bigger harvests', insight: 'more insight', training: 'faster training' };

export function almanacPanel(p: Page): string {
  const { v } = p;
  const page = { guide, goods, combos, war, heroes, gear, chronicle }[v.almanacTab];
  return `${tabs('almanacTab', TABS, v.almanacTab)}${page(p)}`;
}

const guide = (): string => `
  <h3>The chain</h3><p>Fields, camps and mines make raw goods. Workshops turn them into better ones. Shops sell them to travellers. Free villagers carry everything between the three, so leave a few without a post.</p>
  <h3>Roads</h3><p>Travellers keep to the road. A shop with no road to the highway sells nothing. Villagers can cross grass, only slower.</p>
  <h3>Changing the land</h3><p>Eight plots around your first can be claimed as your standing rises. Build close together: goods arrive sooner when nobody walks far. In Build, Clear fells trees for timber and breaks rock for ore; drag to clear a whole area. Start the drag on a road and it takes up roads instead. Move picks up any building and sets it down elsewhere for free, with its level, workers and goods. Turn makes a building face left or right. Keep some woodland and rock: a new lumber camp or mine must stand near them.</p>
  <h3>People</h3><p>Work tires villagers and they walk home to sleep. Shorter walks, cherry trees near houses and full bellies keep them working. Gifts, work and battles raise their level.</p>
  <h3>A small village</h3><p>Your standing decides how many people live here: ${RANKS.map((r) => `${r.people} in a ${r.name.toLowerCase()}`).join(', ')}. Every farmhouse is a home for one, and a finer house gives better rest. A few of them have names, strengths of their own, and can lead squads: up to ${RANKS.map((r) => r.names).join(', ')} as you rise. The leader of every province you win comes to live with you. Others come after you beat a troublemaker, or because your fame grows. The rest are common folk. A farmer farms, a porter carries, and each is good at that one thing. When the village is full a porter makes way for somebody with a name. When every name is taken newcomers wait at the gate for as long as you like: open People to let one in, and the plainest villager with a name becomes one of the common folk. With few hands, improve buildings rather than putting up more, and keep about a quarter of your people free to carry.</p>
  <h3>Winter</h3><p>Rice, soybeans and tea barely grow in the snow. Lay in rice during autumn, or plant buckwheat.</p>
  <h3>War</h3><p>Any villager can lead a squad; the weapon decides which kind. Spears stop cavalry, cavalry catches archers and gunners, swords cut down spears. Gifts and truces keep neighbours from raiding.</p>
  <h3>Tanah Melayu</h3><p>The Clans panel has a second map: eleven states across the sea, far stronger than anyone at home. You may attack any of them on any day, and losing costs little but tired captains. Or be their friend: they receive envoys from a market town, their gifts are dear, and at relation 60 each state sends you one of its finest people. Melaka is stronger for every state you have neither beaten nor befriended, and receives friends once you have settled with ${ROYAL_FRIENDS} of the others.</p>
  <h3>History</h3><p>The provinces and their leaders are real, and so are the coasts on the map. The rest is play: these people did not all live at one time, their levels say nothing about who was greater, and the village, the other heroes and the challengers are invented. The coasts come from Natural Earth, which is free for everyone to use.</p>
  <h3>The long view</h3><p>The chronicle is judged at the end of year ${FINAL_YEAR}, but the village goes on. Unite every province to open the next cycle, where rivals are stronger and your two best villagers come with you.</p>
  <h3>Keys</h3><p>Arrow keys or WASD move the view, plus and minus zoom, Space pauses, 1 to 3 set the speed, R turns a building to face the other way, Escape puts the tool away.</p>
  <h3>Auto</h3><p>The Auto button under the goal hands the village to a steward. Choose which jobs to give away and how many coins to keep.</p>
  <h3>Mouse</h3><p>Left click builds or selects. Right click puts the tool away and goes back to the plain map. Drag to move the view.</p>`;

const goods = (): string => `<ul class="rows">${each(GOOD_IDS, (g) => {
  const recipe = RECIPE_IDS.find((r) => RECIPES[r].output === g);
  const crop = CROP_IDS.find((c) => CROPS[c].good === g);
  const sold = BUILDING_IDS.filter((b) => BUILDINGS[b].sells?.includes(g)).map((b) => BUILDINGS[b].name.toLowerCase());
  const from = recipe ? `Made at the ${BUILDINGS[RECIPES[recipe].at].name.toLowerCase()} from ${(Object.keys(RECIPES[recipe].inputs) as GoodId[]).map((x) => `${RECIPES[recipe].inputs[x]} ${GOODS[x].name.toLowerCase()}`).join(' and ')}.` : crop ? `Grown in a ${CROPS[crop].wet ? 'rice paddy' : 'dry field'}.` : '';
  return `<li><span>${good(g)}<b>${esc(GOODS[g].name)}</b><small>${esc(GOODS[g].note)} ${esc(from)} ${sold.length ? `Sold at the ${esc(sold.join(', '))}.` : ''}</small></span><b>${GOODS[g].price}</b></li>`;
})}</ul><h3>Who buys</h3><ul class="rows">${each(TRAVELLER_KINDS, (k) => `<li><span><b>${esc(TRAVELLERS[k].name)}</b><small>Carries ${TRAVELLERS[k].purse[0]} to ${TRAVELLERS[k].purse[1]} coins</small></span><span class="costs">${TRAVELLERS[k].wants.map(good).join('')}</span></li>`)}</ul>`;

const combos = (): string => `<p>Put these near each other. Distance is counted in tiles between the two.</p><ul class="rows">${each(COMBOS, (c) =>
  `<li><span><b>${esc(c.name)}</b><small>${esc(BUILDINGS[c.target].name)} with a ${esc(BUILDINGS[c.partner].name.toLowerCase())} within ${c.radius}</small></span><b>+${Math.round(c.value * 100)}% ${EFFECT[c.effect]}</b></li>`)}</ul>`;

const war = ({ s, art }: Page): string => `<h3>Soldiers</h3><ul class="rows">${each(UNIT_CLASSES, (u) => {
  const beats = Object.entries(UNITS[u].beats).map(([k, n]) => `${UNITS[k as keyof typeof UNITS].name.toLowerCase()} (+${Math.round(((n as number) - 1) * 100)}%)`);
  return `<li><span class="with">${picture(art, `u:${u}:${s.clanColour}`, art.unit(u, s.clanColour, 0), 1)}<span><b>${esc(UNITS[u].name)}</b><small>Strong against ${esc(beats.join(' and '))}. ${esc(SKILLS[UNITS[u].skill].name)}: ${esc(SKILLS[UNITS[u].skill].note)}</small></span></span></li>`;
})}</ul>
  ${each(keys(FOLKS), (folk) => `<h3>Soldiers of ${FOLKS[folk]}</h3><ul class="rows">${each(UNIT_CLASSES.filter((u) => folk === 'melayu' || CLANS[MELAYU_IDS.find((c) => CLANS[c].folk === folk) as string].army.includes(u)), (u) => {
  const m = farUnit(folk, u as Exclude<typeof u, 'beast'>);
  const dress = u === 'cavalry' && ridesElephants(folk) ? 'gajah' : folk;
  return `<li><span class="with">${picture(art, `u:${dress}:${u}:${s.clanColour}`, art.soldier(u, s.clanColour, 0, dress), dress === 'gajah' ? 0.62 : 1)}<span><b>${esc(m.name)}</b><small>${esc(m.note)} Fights as ${UNITS[u].name.toLowerCase()}, with the same strengths and weaknesses.</small></span></span></li>`;
})}</ul>`)}<h3>Formations</h3><ul class="rows">${each(FORMATION_IDS, (f) => `<li><span><b>${esc(FORMATIONS[f].name)}</b><small>${esc(FORMATIONS[f].note)}</small></span><span>beats ${esc(FORMATIONS[FORMATIONS[f].beats].name.toLowerCase())}</span></li>`)}</ul>
  <h3>Weather</h3><ul class="rows">${each(WEATHER_IDS, (w) => `<li><span><b>${esc(WEATHERS[w].name)}</b><small>${esc(WEATHERS[w].note)} ${WEATHERS[w].effects.map(effectText).join(', ')}</small></span></li>`)}</ul>
  <h3>Ground</h3><ul class="rows">${each(Object.values(TERRAINS), (t) => `<li><span><b>${esc(t.name)}</b><small>${t.effects.map(effectText).join(', ')}</small></span></li>`)}</ul>
  <h3>Orders</h3><ul class="rows">
    <li><span><b>Before the fight</b><small>Drag captains anywhere behind the dashed line. Their soldiers follow.</small></span></li>
    <li><span><b>Move and attack</b><small>Choose a captain, then tap the ground or an enemy. Dragging the captain does the same.</small></span></li>
    <li><span><b>Hold</b><small>Stand firm: 20% less harm. Good against blades, bad under arrows.</small></span></li>
    <li><span><b>Control</b><small>Lead one captain yourself with WASD, or by holding a finger or the mouse where you want to go.</small></span></li>
  </ul>`;

const heroes = ({ s }: Page): string => {
  const mine = new Set(s.villagers.map((v) => v.hero));
  return `<p>Heroes have one gift, which grows at levels ${TIER_LEVELS.slice(1).join(', ')}, and one flaw, which stays. Some come to the gate. Others join you once you have beaten them, and eleven live across the sea in Tanah Melayu.</p>
  <ul class="rows">${each(HERO_IDS, (h) => {
    const from = CHALLENGE_IDS.find((c) => CHALLENGES[c].hero === h);
    const house = MELAYU_IDS.find((c) => CLANS[c].sends === h);
    const how = house ? `Sent by ${esc(CLANS[house].province)} to its friends.` : from ? `Beat ${esc(CHALLENGES[from].name)}.` : 'Comes to the gate.';
    return `<li class="${mine.has(h) ? 'done' : ''}"><span><b>${esc(HEROES[h].name)} ${esc(HEROES[h].title)}</b><small>${esc(UNITS[HEROES[h].suits].name)}. ${how}</small>
      <ul class="gifts"><li class="up">${esc(giftText(h, HEROES[h].level ?? 1))}</li><li class="down">${esc(HEROES[h].flaw.say)}</li></ul></span></li>`;
  })}</ul>
  <h3>Challengers</h3><ul class="rows">${each(CHALLENGE_IDS, (c) => `<li class="${s.beaten[c] ? 'done' : ''}"><span><b>${esc(CHALLENGES[c].name)}</b><small>${CHALLENGES[c].hero ? `Brings ${esc(HEROES[CHALLENGES[c].hero as keyof typeof HEROES].name)}.` : `Brings a ${esc(GEAR[CHALLENGES[c].gear as string].name.toLowerCase())}, which fights beside its owner.`}</small></span><span>${s.beaten[c] ? `Beaten ${s.beaten[c]}×` : ''}</span></li>`)}</ul>`;
};

const gear = ({ s }: Page): string => `<p>Some pieces cannot be forged. Look for them on journeys, in caravans and across the sea.</p><ul class="rows">${each(GEAR_IDS, (g) => {
  const have = s.gear[g] > 0 || s.villagers.some((v) => Object.values(v.gear).includes(g));
  return `<li class="${have ? 'done' : ''}"><span><b>${esc(GEAR[g].name)}</b><small>${esc(GEAR[g].note)} ${esc(gearFacts(GEAR[g]))}.</small></span><span>${GEAR[g].forged ? 'Forged' : 'Found'}</span></li>`;
})}</ul>`;

const chronicle = ({ s }: Page): string => {
  const best = Math.max(1, scoreOf(s), ...s.records.map((r) => r.score));
  return `<h3>Score <small>now ${num(scoreOf(s))}</small></h3>
  ${s.records.length ? `<ul class="bars">${each(s.records, (r) => `<li><span>Year ${r.year}</span><span class="bar"><i style="width:${Math.round((r.score / best) * 100)}%"></i></span><b>${num(r.score)}</b></li>`)}</ul>` : '<p class="hint">The first page is written at the end of the year.</p>'}
  <p>${num(s.totals.sales)} sales, ${num(s.totals.earned)} coins earned, ${s.totals.battlesWon} battles won and ${s.totals.battlesLost} lost.</p>
  <h3>Diary</h3><ul class="diary">${each(s.log, (e) => `<li class="${e.tone}"><small>Year ${yearOf(e.day)}, ${seasonOf(e.day)} ${dayOfSeason(e.day)}</small>${esc(e.text)}</li>`)}</ul>`;
};

export function settingsPanel({ s, v, art }: Page): string {
  const united = s.lesson === null && allUnited(s);
  const flag = (key: 'sfx' | 'music' | 'sheetArt' | 'autoSkills', name: string, note: string): string =>
    `<li><span><b>${name}</b><small>${note}</small></span>${button('setting', s.settings[key] ? 'On' : 'Off', { a: key, cls: 'btn small toggle', on: s.settings[key], label: name })}</li>`;
  return `
    <ul class="rows">
      ${flag('sfx', 'Sound effects', 'Coins, hammers and swords.')}
      ${flag('music', 'Music', 'Koto, flute and drum, made up as it goes.')}
      ${when(art.hasSheets, () => flag('sheetArt', 'Painted sprites', art.failed.length ? 'The sprite sheet did not load, so everything is drawn in code.' : 'Use the sprite sheet. Off draws everything in code.'))}
      ${flag('autoSkills', 'Captains act alone', 'Your squads use their skills without waiting for you.')}
    </ul>
    <h3>Your clan</h3>
    <label for="clan-name">Name</label><input id="clan-name" maxlength="16" value="${esc(s.clanName)}" data-change="clanName" autocomplete="off">
    <div class="chips" role="group" aria-label="Clan colour">${each(CLAN_COLOURS, (c, i) => button('colour', `<i class="swatch" style="background:${c}"></i>`, { a: c, cls: 'chip', on: s.clanColour === c, label: `Colour ${i + 1}` }))}</div>
    <h3>Save</h3>
    <p>${v.canSave ? 'The village is saved in this browser every twenty seconds.' : '<span class="warn">This browser will not store saves. Copy the text below to keep your village.</span>'}</p>
    <div class="pair">${button('export', 'Show save text')}${button('import', 'Load from text')}</div>
    ${when(v.saveText !== null, () => `<textarea id="save-text" rows="4" spellcheck="false" aria-label="Save text" placeholder="Paste save text here"></textarea><div class="pair">${button('copySave', 'Copy')}${button('readSave', v.sure === 'readSave' ? 'Tap again: this replaces your village' : 'Load this text')}</div>`)}
    <h3>Lessons</h3>
    ${s.lesson === null ? `<p class="hint">A small village and three provinces. Yours is kept safe meanwhile.</p>${button('lessons', 'Play the lessons')}` : button('skipLesson', v.sure === 'skipLesson' ? 'Tap again to skip' : 'Skip the lessons')}
    ${when(outgrown(s) || v.canUnfit, () => `<h3>Village size</h3><p class="hint">${outgrown(s) ? 'This village is larger than the new rules allow. Fitting it keeps your coins, rank, provinces, captains, heroes and gear.' : 'The village as it was before it was made smaller is still kept in this browser.'}</p>
      ${outgrown(s) ? button('refit', v.sure === 'refit' ? 'Tap again to fit it' : 'Fit to the new rules') : button('unfit', v.sure === 'unfit' ? 'Tap again: what you did since will be lost' : 'Bring back the old village')}`)}
    <h3>Start again</h3>
    <div class="pair">
      ${button('newPlus', v.sure === 'newPlus' ? 'Tap again to begin the next cycle' : `Begin cycle ${s.cycle + 1}`, { off: united ? null : 'Unite every province first.', cls: 'btn' })}
      ${s.lesson !== null ? '' : button('newGame', v.sure === 'newGame' ? 'Tap again: this village will be lost' : 'New village', { cls: 'btn danger' })}
    </div>`;
}
