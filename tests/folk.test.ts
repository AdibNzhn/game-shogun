import { describe, expect, it } from 'vitest';
import { joinNamed, nameRoom } from '../src/game/arrivals';
import { called, CALLINGS, callingAt, COMMON_LEVEL, named } from '../src/game/callings';
import { settleBattle } from '../src/game/campaign';
import { assign, assignBest, build, demolish, facesLeft, moveBuilding, setSquad, trainCaptain, turnBuilding, welcomeSettler } from '../src/game/commands';
import { BUILDINGS, RANKS } from '../src/game/data';
import { ranking } from '../src/game/rankings';
import { roomFor } from '../src/game/rules';
import { deserialise, draftOf, newBuilding, newGame, serialise } from '../src/game/state';
import type { Battle, BuildingId, GameState, Result } from '../src/game/types';
import { gainXp } from '../src/game/villageSim';
import { carryLimit, workPower } from '../src/game/villagers';

const ok = (r: Result): GameState => {
  if (!r.ok) throw new Error(r.why);
  return r.state;
};
const withPosts = (...kinds: BuildingId[]): GameState => {
  const s = newGame(5);
  kinds.forEach((k, i) => s.buildings.push(newBuilding(900 + i, k, 44 + i * 3, 44)));
  s.coins = 1e5;
  return s;
};

describe('common folk', () => {
  it('begin as porters beside three people with names', () => {
    const s = newGame(5);
    expect(s.villagers.map((v) => v.calling)).toEqual([null, null, null, 'porter', 'porter']);
    expect(s.villagers[3]).toMatchObject({ name: 'Porter', traits: [] });
    expect(called(s.villagers[3])).toBe('The porter');
  });

  it('become what their post needs, and are good at it', () => {
    let s = withPosts('paddy', 'teaShop');
    const { id } = s.villagers[3];
    const who = () => s.villagers.find((v) => v.id === id)!;
    s = ok(assign(s, id, 900));
    expect(who()).toMatchObject({ name: 'Farmer', calling: 'farmer' });
    expect(who().stats.might).toBeGreaterThan(who().stats.wit);
    s = ok(assign(s, id, 901));
    expect(who().name).toBe('Tea seller');
    expect(who().stats.wit).toBeGreaterThan(who().stats.might);
    s = ok(demolish(s, 901));
    expect(who().name).toBe('Porter');
    expect(carryLimit(who())).toBeGreaterThanOrEqual(12);
  });

  it('have a calling for every kind of post but the dojo', () => {
    for (const kind of Object.keys(BUILDINGS) as BuildingId[]) if (BUILDINGS[kind].workers && kind !== 'dojo') expect(callingAt(kind)).not.toBe('porter');
    expect(new Set(Object.values(CALLINGS).map((c) => c.name)).size).toBe(Object.keys(CALLINGS).length);
  });

  it('leave names, strengths and learning past the trade to the others', () => {
    const s = withPosts('dojo', 'paddy');
    const [ace, , , porter] = s.villagers;
    const before = { ...ace.stats };
    expect(ok(assign(s, ace.id, 901)).villagers[0]).toMatchObject({ name: ace.name, stats: before });
    expect(setSquad(s, porter.id, true).ok).toBe(false);
    expect(trainCaptain(s, porter.id).ok).toBe(false);
    expect(assign(s, porter.id, 900).ok).toBe(false);
    expect(setSquad(s, ace.id, true).ok).toBe(true);
    gainXp({ s, events: [] }, porter, 1e6, 'might');
    expect(porter.level).toBe(COMMON_LEVEL);
    porter.deeds.hauled = 500;
    expect(ranking(s, 'haul')).toHaveLength(0);
  });

  it('are sent where they will be best, not where they are good now', () => {
    const s = withPosts('smithy');
    s.villagers.slice(0, 3).forEach((v) => { v.stats.craft = 5; });
    const at = ok(assignBest(s, 900)).villagers.find((v) => v.workId === 900)!;
    expect(at.calling).toBe('smith');
    expect(workPower(at, 'craft')).toBeGreaterThan(1.1);
  });

  it('are who comes when a settler is welcomed', () => {
    const s = withPosts('house');
    expect(ok(welcomeSettler(s)).villagers.at(-1)?.calling).toBe('porter');
  });
});

describe('people with names', () => {
  it('take the place of a porter when the village is full', () => {
    const s = draftOf(newGame(5));
    while (s.villagers.length < roomFor(s)) s.villagers.push({ ...structuredClone(s.villagers[3]), id: s.nextId++, level: 3 });
    s.villagers[4].gear.mount = 'packPony';
    const text = joinNamed(s, 'Kagerou', 10, 1);
    expect(text).toContain('moves on to make room');
    expect(s.villagers).toHaveLength(roomFor(s));
    expect(s.villagers.filter((v) => v.calling)).toHaveLength(roomFor(s) - 4);
    expect(s.gear.packPony).toBe(1);
    const who = s.villagers.at(-1)!;
    expect(who).toMatchObject({ calling: null, from: 'Kagerou', level: 10 });
    expect(Math.max(who.stats.might, who.stats.agility)).toBeGreaterThan(14);
    expect(deserialise(serialise(s)).villagers.at(-1)).toMatchObject({ name: who.name, from: 'Kagerou', stats: who.stats });
  });

  it('are limited by rank, and never push each other out', () => {
    for (let r = 1; r < RANKS.length; r++) expect(RANKS[r].names).toBeGreaterThan(RANKS[r - 1].names);
    const s = draftOf(newGame(5));
    for (let i = 0; i < 20; i++) s.buildings.push(newBuilding(900 + i, 'house', 10 + i * 2, 10));
    const lines = Array.from({ length: 6 }, () => joinNamed(s, 'the road', 1, 0.5));
    expect(named(s)).toHaveLength(nameRoom(s));
    expect(lines.at(-1)).toContain('no room for another name');
    expect(s.villagers.length).toBeLessThanOrEqual(roomFor(s));
  });

  it('come with a province that is won', () => {
    const s = newGame(5);
    const won = { outcome: 'win', stage: 1, units: [], squads: [] } as unknown as Battle;
    const r = settleBattle(s, { kind: 'conquest', clan: 'tobikuma' }, won);
    expect(named(r.state)).toHaveLength(4);
    expect(r.spoils.lines.join(' ')).toContain('joins you');
  });

  it('keep their names when an older save is opened', () => {
    const s = newGame(5);
    for (let i = 0; i < 80; i++) s.villagers.push({ ...structuredClone(s.villagers[0]), id: 500 + i, name: `Old ${i}`, level: 1 + (i % 30) });
    s.renown = 1e4;
    s.villagers[70].squad = true;
    s.villagers[70].level = 1;
    const raw = JSON.parse(serialise(s));
    for (const v of raw.villagers) delete v.calling;
    delete raw.famed;
    const back = deserialise(JSON.stringify(raw));
    expect(back.villagers).toHaveLength(85);
    expect(named(back)).toHaveLength(40);
    expect(back.villagers[70]).toMatchObject({ calling: null, name: s.villagers[70].name });
    const levels = named(back).filter((v) => !v.squad).map((v) => v.level);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(Math.max(...back.villagers.filter((v) => v.calling).map((v) => v.level)) - 1);
    expect(named(deserialise(serialise(back)))).toHaveLength(40);
  });
});

describe('turning a building', () => {
  it('changes how it looks and nothing else', () => {
    const s = withPosts('teaShop');
    const t = ok(turnBuilding(s, 900));
    expect(t.buildings.at(-1)).toEqual({ ...s.buildings.at(-1), flip: true });
    expect(ok(turnBuilding(t, 900)).buildings.at(-1)!.flip).toBe(false);
    expect(deserialise(serialise(t)).buildings.at(-1)!.flip).toBe(true);
  });

  it('works while building and moving, even on the same spot', () => {
    const s = { ...newGame(5), coins: 5000 };
    let spot: [number, number] = [0, 0];
    for (let y = 36; y < 48; y++) for (let x = 30; x < 50; x++) if (build(s, 'house', x, y).ok) spot = [x, y];
    const made = ok(build(s, 'house', ...spot, true));
    const b = made.buildings.at(-1)!;
    expect(b.flip).toBe(true);
    expect(ok(moveBuilding(made, b.id, b.x, b.y, false)).buildings.at(-1)!.flip).toBe(false);
    expect(moveBuilding(made, b.id, b.x, b.y, true).ok).toBe(false);
  });

  it('knows which side the road is on', () => {
    const s = newGame(5);
    expect(facesLeft(s, 'house', 30, 40)).toBe(true);
    expect(facesLeft(s, 'house', 30, 30)).toBe(false);
  });
});
