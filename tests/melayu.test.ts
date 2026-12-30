import { describe, expect, it } from 'vitest';
import { startBattle } from '../src/game/battleSim';
import { askPledge, battleFor, defenders, demandTribute, envoyProblem, foeOf, forecast, giftWait, inReach, rollRaid, sendGift, settleBattle, threat } from '../src/game/campaign';
import { progressOf, startDay } from '../src/game/dailyLife';
import { CLANS, GEAR, GOALS, ISLE_IDS, MELAYU_IDS, NEIGHBOURS, ROYAL_CITY, UNIT_CLASSES } from '../src/game/data';
import { folkOf, HEROES, HERO_IDS, strangers } from '../src/game/heroes';
import { clansOf, ownedProvinces, united } from '../src/game/rules';
import { scout } from '../src/game/scouting';
import { deserialise, newGame, newGamePlus, serialise } from '../src/game/state';
import type { GameState } from '../src/game/types';
import { dressOf, heroSpecOf, MAX_LEVEL, squadPower, xpToNext } from '../src/game/villagers';
import { run, withArmy } from './helpers';

const befriend = (s: GameState, clan: string): void => { s.provinces[clan].relation = 60; };
const conquest = (clan: string) => ({ kind: 'conquest' as const, clan });

describe('Tanah Melayu', () => {
  it('is a country of eleven states joined to each other and to nobody at home', () => {
    expect(MELAYU_IDS).toHaveLength(11);
    const seen = new Set([MELAYU_IDS[0]]);
    const queue = [MELAYU_IDS[0]];
    while (queue.length) for (const n of NEIGHBOURS[queue.pop() as string]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    expect([...seen].sort()).toEqual([...MELAYU_IDS].sort());
    for (const c of MELAYU_IDS) {
      expect(HEROES[CLANS[c].sends as keyof typeof HEROES].land).toBe('melayu');
      expect(GEAR[CLANS[c].prize as string].land).toBe('melayu');
    }
  });

  it('can be attacked from the first day, but stays out of the lessons and of unity', () => {
    const s = newGame(5);
    expect(MELAYU_IDS.every((c) => inReach(s, c))).toBe(true);
    expect(clansOf({ ...s, lesson: 0 }).some((c) => MELAYU_IDS.includes(c))).toBe(false);
    for (const c of ISLE_IDS) s.provinces[c].owned = true;
    expect(united(s)).toBe(true);
    expect(ownedProvinces(s)).toBe(ISLE_IDS.length);
  });

  it('arms each people in its own way', () => {
    const s = newGame(5);
    const dresses = (c: string) => new Set(foeOf(s, conquest(c)).waves.flat().map((h) => dressOf(h)));
    expect(dresses('kedah')).toEqual(new Set(['melayu', 'gajah']));
    expect(dresses('bukitHalilintar')).toEqual(new Set(['sabah']));
    expect(dresses('rimbaSakti')).toEqual(new Set(['iban']));
    // Sharif Masahor led the Iban, and was no Iban himself.
    const masahor = { ...s.villagers[0], from: 'Sarawak', name: 'Sharif Masahor' };
    expect([folkOf(masahor), heroSpecOf(s, masahor).dress]).toEqual(['melayu', 'iban']);
    for (const h of HERO_IDS) {
      const folk = folkOf({ hero: h, from: '', name: '' });
      if (folk === 'iban' || folk === 'sabah') expect(HEROES[h].brings?.weapon).not.toContain('keris');
    }
  });

  it('sends a different person and treasure from every state', () => {
    for (const key of ['sends', 'prize'] as const) expect(new Set(MELAYU_IDS.map((c) => CLANS[c][key])).size).toBe(MELAYU_IDS.length);
  });

  it('lets a save from before the eleven states catch up, once', () => {
    const s = newGame(5);
    befriend(s, 'padangSeroja');
    s.provinces.padangSeroja.sent = true;
    Object.assign(s.villagers[0], { hero: 'waja', name: HEROES.waja.name });
    s.villagers[0].gear.weapon = 'keris';
    const raw = JSON.parse(serialise(s));
    raw.atlas = 1;
    const back = deserialise(JSON.stringify(raw));
    expect(back.villagers[0].gear.weapon).toBe('barong');
    startDay(back, []);
    expect([...back.villagers, ...back.waiting].filter((v) => v.hero === 'siti')).toHaveLength(1);
    expect(deserialise(serialise(back)).provinces.padangSeroja.sent).toBe(true);
  });

  it('never snows there and never raids', () => {
    const s = newGame(5);
    for (const c of MELAYU_IDS) s.provinces[c].relation = -100;
    for (const c of ISLE_IDS) s.provinces[c].relation = 10;
    for (let d = 40; d < 240; d++) {
      s.day = d;
      expect(forecast(s, 0, 'melayu')).not.toBe('snow');
      rollRaid(s, []);
      expect(s.raid).toBeNull();
    }
  });

  it('crushes an army that has only just united the islands', () => {
    const s = withArmy(['ashSpear', 'longBow', 'foldedKatana', 'dragonGun', 'horse', 'ashSpear', 'longBow', 'foldedKatana'], 25);
    s.formation = scout(s, conquest(MELAYU_IDS[0])).formation;
    for (const c of [MELAYU_IDS[0], ROYAL_CITY]) expect(run(battleFor(s, conquest(c)), 7).outcome).toBe('loss');
  });

  it('gathers round the royal city until the other houses are settled', () => {
    const s = newGame(5);
    const all = threat(s, ROYAL_CITY);
    expect(defenders(s)).toHaveLength(10);
    expect(all - CLANS[ROYAL_CITY].level).toBe(16);
    befriend(s, 'kualaBayu');
    s.provinces.rimbaSakti.owned = true;
    expect(defenders(s)).toHaveLength(8);
    expect(threat(s, ROYAL_CITY)).toBeLessThan(all);
    for (const c of MELAYU_IDS.slice(0, 7)) befriend(s, c);
    s.provinces[ROYAL_CITY].relation = 0;
    s.renown = 1e4;
    expect(envoyProblem(s, ROYAL_CITY)).toBeNull();
    for (const c of MELAYU_IDS) if (c !== ROYAL_CITY) befriend(s, c);
    expect(threat(s, ROYAL_CITY)).toBe(CLANS[ROYAL_CITY].level);
  });

  it('answers gifts only from a town worth knowing, and sends one person once', () => {
    let s = { ...newGame(5), coins: 1e6 };
    expect(sendGift(s, 'kualaBayu').ok).toBe(false);
    s.renown = 700;
    expect(envoyProblem(s, ROYAL_CITY)).toContain('6 other states');
    let gifts = 0;
    while (s.provinces.kualaBayu.relation < 60) {
      const r = sendGift(s, 'kualaBayu');
      if (!r.ok) throw new Error(r.why);
      expect(sendGift(r.state, 'kualaBayu').ok).toBe(false);
      s = { ...r.state, day: r.state.day + giftWait('kualaBayu') };
      gifts++;
    }
    expect(gifts).toBeGreaterThan(6);
    s.famed = 5;
    const before = s.villagers.length;
    startDay(s, []);
    startDay(s, []);
    const guest = s.villagers.find((v) => v.hero === 'awang');
    expect(s.villagers).toHaveLength(before + 1);
    expect(guest?.level).toBe(HEROES.awang.level);
    expect(guest?.gear.weapon).toBe('dragonGun');
    const again = deserialise(serialise(s));
    startDay(again, []);
    expect(again.villagers.filter((v) => v.hero === 'awang')).toHaveLength(1);
  });

  it('pays no tribute and swears no oath', () => {
    const s = withArmy(['kerisPurnama'], 99);
    for (const c of MELAYU_IDS) { s.provinces[c].relation = 100; expect(demandTribute(s, c).ok || askPledge(s, c).ok).toBe(false); }
  });

  it('gives its treasure to a conqueror and remembers a betrayal', () => {
    const s = withArmy(['kerisPurnama', 'busurRimba'], 99);
    for (const c of MELAYU_IDS) befriend(s, c);
    const b = startBattle(battleFor(s, conquest('padangSeroja')), true);
    b.outcome = 'win';
    const { state, spoils } = settleBattle(s, conquest('padangSeroja'), b);
    expect(spoils.finds).toEqual(['gajah']);
    expect(state.provinces.padangSeroja.owned).toBe(true);
    expect(state.provinces.kualaBayu.relation).toBeLessThan(5);
  });

  it('fields elephants: few, big and strong, for either side', () => {
    const s = withArmy(['ashSpear', 'ashSpear'], 50);
    s.villagers[0].gear.mount = 'gajah';
    s.villagers[1].gear.mount = 'greyCharger';
    const [elephant, horse] = s.villagers.map((v) => heroSpecOf(s, v));
    expect(dressOf(elephant)).toBe('gajah');
    expect(squadPower(elephant)).toBeGreaterThan(squadPower(horse) * 0.8);
    const b = startBattle(battleFor(s, conquest('padangSeroja')), true);
    const [mine, other] = b.squads.filter((q) => q.side === 0);
    expect(mine.size).toBeLessThan(other.size / 2);
    expect(b.units.filter((u) => u.side === 1 && u.big).length).toBeGreaterThan(5);
    const seen = scout(s, conquest('padangSeroja')).waves[0].reduce((n, w) => n + w.men, 0);
    expect(seen).toBe(b.units.filter((u) => u.side === 1).length);
  });

  it('opens to saves made before it was found', () => {
    const s = newGame(5);
    const raw = JSON.parse(serialise(s));
    for (const c of MELAYU_IDS) delete raw.provinces[c];
    for (const c of ISLE_IDS) delete raw.provinces[c].sent;
    raw.goal = GOALS.length - 1;
    const old = deserialise(JSON.stringify(raw));
    expect(Object.keys(old.provinces)).toEqual(expect.arrayContaining(MELAYU_IDS));
    expect(old.provinces.sagiri.sent).toBe(false);
    expect(progressOf(old, GOALS[old.goal].check)).toBe(0);
    for (const c of MELAYU_IDS) expect(foeOf(old, conquest(c)).waves.flat().every((h) => (UNIT_CLASSES as string[]).includes(h.cls))).toBe(true);
  });

  it('keeps its people out of the ordinary run of visitors, and sends treasure to those who already have them', () => {
    let s = newGame(5);
    expect(strangers(s).some((h) => HEROES[h].land)).toBe(false);
    befriend(s, 'kualaBayu');
    startDay(s, []);
    s = newGamePlus(s);
    expect(s.villagers.some((v) => v.hero === 'awang')).toBe(true);
    befriend(s, 'kualaBayu');
    startDay(s, []);
    expect(s.villagers.filter((v) => v.hero === 'awang')).toHaveLength(1);
    expect(s.gear.lembingBayu).toBe(1);
  });

  it('teaches nothing to an army that turns back at once', () => {
    const s = withArmy(['longBow'], 30);
    const b = startBattle(battleFor(s, conquest(ROYAL_CITY)), true);
    b.outcome = 'loss';
    expect(settleBattle(s, conquest(ROYAL_CITY), b).state.villagers[0].xp).toBe(s.villagers[0].xp);
  });

  it('leaves a long road to the top level', () => {
    expect(MAX_LEVEL).toBe(99);
    for (let l = 1; l < MAX_LEVEL; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
  });
});
