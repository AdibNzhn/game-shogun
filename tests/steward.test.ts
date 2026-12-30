import { describe, expect, it } from 'vitest';
import { trainCaptain, trainCaptains } from '../src/game/commands';
import { BUILDINGS } from '../src/game/data';
import { roomFor } from '../src/game/rules';
import { deserialise, newGame, serialise } from '../src/game/state';
import { AUTO_JOB_IDS, employ, openPosts, runSteward, spareHands } from '../src/game/steward';
import type { AutoJob, GameState } from '../src/game/types';
import { advanceVillage } from '../src/game/villageSim';

function played(seed: number, days: number, only?: AutoJob[]): { state: GameState; hungryDays: number; lowest: number } {
  let state = newGame(seed);
  state.auto.on = true;
  if (only) for (const id of AUTO_JOB_IDS) state.auto[id] = only.includes(id);
  let hungryDays = 0;
  let lowest = Infinity;
  for (let d = 0; d < days; d++) {
    for (let h = 0; h < 12; h++) {
      state = advanceVillage(state, 2).state;
      const before = state.coins;
      state = runSteward(state).state;
      if (state.coins < before) lowest = Math.min(lowest, state.coins);
    }
    if (state.hungry) hungryDays++;
  }
  return { state, hungryDays, lowest };
}

/** Three posts in a dojo, a tea shop, and villagers 0..n-1; the first `captains` lead squads. */
function withDojo(captains: number): GameState {
  const s = newGame(5);
  const like = s.buildings[0];
  s.buildings = [like, { ...like, id: 900, kind: 'dojo', x: 30, y: 30 }, { ...like, id: 901, kind: 'teaShop', x: 34, y: 30 }];
  const v = s.villagers[0];
  s.villagers = Array.from({ length: 6 }, (_, i) => ({ ...v, id: 100 + i, name: `V${i}`, level: 5 - i, squad: i < captains, workId: null, task: { kind: 'idle' as const, wait: 0 } }));
  return s;
}
const postOf = (s: GameState, id: number): number | null => s.villagers.find((v) => v.id === id)?.workId ?? null;

describe('sending captains to the dojo', () => {
  it('sends a captain in one go and gives their old post to someone free', () => {
    const s = withDojo(1);
    s.villagers[0].workId = 901;
    const r = trainCaptain(s, 100);
    if (!r.ok) throw new Error(r.why);
    expect(postOf(r.state, 100)).toBe(900);
    expect(r.state.villagers.filter((v) => v.workId === 901)).toHaveLength(1);
    expect(postOf(s, 100)).toBe(901);
  });
  it('makes room by moving out someone who leads no squad', () => {
    const s = withDojo(1);
    for (const i of [1, 2, 3]) s.villagers[i].workId = 900;
    const r = trainCaptain(s, 100);
    if (!r.ok) throw new Error(r.why);
    expect(postOf(r.state, 100)).toBe(900);
    expect(r.state.villagers.filter((v) => v.workId === 900)).toHaveLength(BUILDINGS.dojo.workers);
  });
  it('fills the dojo with the least trained captains and then says it is full', () => {
    const r = trainCaptains(withDojo(4));
    if (!r.ok) throw new Error(r.why);
    expect([101, 102, 103].map((id) => postOf(r.state, id))).toEqual([900, 900, 900]);
    expect(postOf(r.state, 100)).toBeNull();
    expect(trainCaptain(r.state, 100)).toMatchObject({ ok: false, why: expect.stringContaining('full') });
  });
  it('says what is missing when there is no dojo', () => {
    const s = newGame(5);
    expect(trainCaptain(s, s.villagers[0].id)).toMatchObject({ ok: false, why: expect.stringContaining('Study') });
  });
});

describe('the steward', () => {
  it('does nothing until it is turned on', () => {
    const s = newGame(3);
    expect(runSteward(s).state).toBe(s);
  });
  it('leaves the state it was given alone', () => {
    const s = { ...newGame(3), coins: 5000 };
    s.auto.on = true;
    const before = serialise(s);
    expect(runSteward(s).news.length).toBeGreaterThan(0);
    expect(serialise(s)).toBe(before);
  });
  it.each([3, 11])('raises a fed, growing village from nothing (seed %i)', (seed) => {
    const { state, hungryDays, lowest } = played(seed, 60);
    expect(state.villagers.length).toBeGreaterThanOrEqual(roomFor(state) * 0.8);
    expect(roomFor(state)).toBeGreaterThan(20);
    expect(hungryDays).toBeLessThan(3);
    expect(lowest).toBeGreaterThanOrEqual(state.auto.reserve);
    expect(state.villagers.filter((v) => v.workId === null).length).toBeGreaterThan(state.villagers.length * 0.15);
  }, 30000);
  it('only does the jobs it was given', () => {
    const start = newGame(3);
    const { state } = played(3, 8, ['work']);
    expect(state.buildings).toHaveLength(start.buildings.length);
    expect(state.villagers).toHaveLength(start.villagers.length);
    expect(state.techs).toEqual(start.techs);
    expect(state.villagers.some((v) => v.squad)).toBe(false);
  });
  it('keeps its orders in the save, and is off in saves from before it existed', () => {
    const s = newGame(3);
    s.auto = { ...s.auto, on: true, build: false, reserve: 1000 };
    expect(deserialise(serialise(s)).auto).toEqual(s.auto);
    const old = JSON.parse(serialise(s)) as Partial<GameState>;
    delete old.auto;
    expect(deserialise(JSON.stringify(old)).auto).toEqual(newGame(3).auto);
  });
});

describe('giving everyone work', () => {
  it('fills open posts, keeps the porters, and says why when it cannot', () => {
    const s = { ...newGame(6), coins: 1e6, stock: { ...newGame(6).stock, wood: 500, planks: 500 } };
    expect(spareHands(s)).toBe(4);
    const none = employ(s);
    expect(!none.ok && none.why).toContain('Every post is taken');
    s.buildings.push({ ...s.buildings[1], id: 900, kind: 'paddy', x: 34, y: 44, crop: 'rice' }, { ...s.buildings[1], id: 901, kind: 'dojo', x: 34, y: 47 });
    const posts = openPosts(s);
    expect(posts).toBe(BUILDINGS.paddy.workers);
    const r = employ(s);
    if (!r.ok) throw new Error(r.why);
    expect(r.state.villagers.filter((v) => v.workId === 900).length).toBe(Math.min(4, posts));
    expect(r.state.villagers.some((v) => v.workId === 901)).toBe(false);
    expect(spareHands(r.state)).toBe(4 - Math.min(4, posts));
  });
});
