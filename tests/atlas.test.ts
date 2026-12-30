import { describe, expect, it } from 'vitest';
import { hasLeader, joinLeader } from '../src/game/arrivals';
import { COUNTIES, HOME_AT, OLD_PLACES, SHEET } from '../src/game/atlas';
import { CLAN_IDS, CLANS, ISLE_IDS, LEADERS, MELAYU_IDS, NEIGHBOURS } from '../src/game/data';
import { HEROES, folkOf } from '../src/game/heroes';
import { deserialise, newGame, serialise } from '../src/game/state';
import type { Land } from '../src/game/types';
import { ATLAS } from '../src/render/atlasData';
import { countiesOf } from '../src/render/campaignMap';

describe('the campaign maps', () => {
  it('give every county of both countries to exactly one province', () => {
    const real = [...ATLAS.isles.counties, ...ATLAS.melayu.counties].sort();
    expect(Object.values(COUNTIES).flat().sort()).toEqual(real);
    expect(Object.keys(COUNTIES).sort()).toEqual(['home', ...CLAN_IDS].sort());
  });

  it('have as many pixels as they say, and every county shows', () => {
    for (const land of ['isles', 'melayu'] as Land[]) {
      const px = countiesOf(land);
      expect(ATLAS[land].runs.match(/[a-zA-Z.*]\d*/g)?.reduce((n, r) => n + (Number(r.slice(1)) || 1), 0)).toBe(px.length);
      expect(ATLAS[land].width / ATLAS[land].height).toBeCloseTo(SHEET[land][0] / SHEET[land][1]);
      const seen = new Set(px);
      ATLAS[land].counties.forEach((_, i) => expect(seen.has(i)).toBe(true));
    }
  });

  it('mark each province inside its own borders', () => {
    const under = (land: Land, [x, y]: [number, number]): string => {
      const { width, counties } = ATLAS[land];
      const k = width / SHEET[land][0];
      return counties[countiesOf(land)[Math.floor(y * k) * width + Math.floor(x * k)]];
    };
    expect(COUNTIES.home).toContain(under('isles', HOME_AT));
    for (const id of CLAN_IDS) expect(COUNTIES[id], id).toContain(under(CLANS[id].land ?? 'isles', CLANS[id].at));
  });

  it('let every province be reached by land or lane, with an easy one beside home', () => {
    const seen = new Set(['home']);
    const queue = ['home'];
    while (queue.length) for (const n of NEIGHBOURS[queue.pop() as string]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    expect(ISLE_IDS.every((c) => seen.has(c))).toBe(true);
    // Somebody stronger than anyone met so far is always next door, never a leap ahead.
    const held = new Set(['home']);
    let best = 1;
    while (held.size <= ISLE_IDS.length) {
      const next = [...held].flatMap((h) => NEIGHBOURS[h]).filter((n) => !held.has(n)).sort((a, b) => CLANS[a].level - CLANS[b].level)[0];
      expect(CLANS[next].level - best, next).toBeLessThanOrEqual(4);
      best = Math.max(best, CLANS[next].level);
      held.add(next);
    }
  });
});

describe('leaders', () => {
  it('are known by one name each, with a line about them', () => {
    expect(new Set(CLAN_IDS.map((c) => CLANS[c].general)).size).toBe(CLAN_IDS.length);
    for (const c of CLAN_IDS) expect(LEADERS[c].tale.length, c).toBeGreaterThan(10);
  });

  it('come to live with whoever wins their province, once', () => {
    const s = newGame(3);
    expect(joinLeader(s, 'padangSeroja', 28)).toContain('Tok Janggut from Kelantan');
    const tok = s.villagers.find((v) => v.name === 'Tok Janggut');
    expect(tok?.level).toBe(28);
    expect(tok && folkOf(tok)).toBe('melayu');
    expect(joinLeader(s, 'padangSeroja', 28)).not.toContain('Tok Janggut');
  });

  it('wait at the gate of a save from before the provinces were real', () => {
    const s = newGame(3);
    s.provinces.isohama.owned = true;
    s.villagers[0].from = 'Shellstrand';
    s.villagers[1] = { ...s.villagers[1], hero: 'kesuma', name: 'Tun Kesuma' };
    const raw = JSON.parse(serialise(s));
    delete raw.atlas;
    const back = deserialise(JSON.stringify(raw));
    expect(back.villagers[0].from).toBe('Satsuma');
    expect(back.villagers[1].name).toBe(HEROES.kesuma.name);
    expect(back.waiting.map((v) => v.name)).toEqual(['Shimazu Yoshihiro']);
    // Only once: somebody sent away stays away.
    expect(hasLeader(deserialise(serialise({ ...back, waiting: [] })), 'isohama')).toBe(false);
  });

  it('remember every old place', () => {
    // The six states added later never had an invented name.
    const added = ['terengganu', 'negeriSembilan', 'selangor', 'kedah', 'pahang', 'johor'];
    expect(Object.values(OLD_PLACES).sort()).toEqual(CLAN_IDS.filter((c) => !added.includes(c)).sort());
    expect(MELAYU_IDS.map((c) => CLANS[c].province)).toEqual(['Perak', 'Sarawak', 'Kelantan', 'Sabah', 'Melaka', 'Terengganu', 'N. Sembilan', 'Selangor', 'Kedah', 'Pahang', 'Johor']);
  });
});
