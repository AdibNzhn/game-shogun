import { describe, expect, it } from 'vitest';
import { battleFor, settleBattle } from '../src/game/campaign';
import { CHALLENGE_IDS, CHALLENGES, joinHero, rollChallenge, welcomeVisitor } from '../src/game/challenges';
import { advanceLesson, LESSON, lessonBars, newLesson } from '../src/game/lesson';
import { GEAR } from '../src/game/data';
import { becomeHero, giftText, giftWorth, HERO_IDS, HEROES, perksOf } from '../src/game/heroes';
import { deserialise, draftOf, newGame, serialise } from '../src/game/state';
import type { SimEvent } from '../src/game/types';
import { heroSpecOf, saleBonus, unitClassOf } from '../src/game/villagers';
import { advanceVillage } from '../src/game/villageSim';
import { run, winRate, withArmy } from './helpers';

describe('heroes', () => {
  it('each have one gift that grows and one flaw that does not', () => {
    for (const id of HERO_IDS) {
      expect(giftWorth(id, 26)).toBeGreaterThan(giftWorth(id, 8));
      expect(giftWorth(id, 8)).toBeGreaterThan(giftWorth(id, 1));
      expect(giftText(id, 1)).not.toContain('{n}');
      expect(HEROES[id].gift.key).not.toBe(HEROES[id].flaw.key);
    }
    expect(new Set(HERO_IDS.map((h) => HEROES[h].gift.key)).size).toBeGreaterThanOrEqual(HERO_IDS.length - 1);
  });
  it('bring the weapon of their trade', () => {
    for (const id of HERO_IDS) {
      const s = draftOf(newGame(3));
      const at = joinHero(s, id);
      const v = s.villagers.find((o) => o.id === at);
      expect(v && unitClassOf(v)).toBe(HEROES[id].suits);
    }
  });
  it('change the village and the battle', () => {
    const s = newGame(3);
    const [plain] = s.villagers;
    expect(saleBonus(becomeHero(plain, 'kinu'))).toBeGreaterThan(saleBonus({ ...plain, traits: [], stats: HEROES.kinu.stats }));
    expect(perksOf(becomeHero(plain, 'tetsuba'))).toEqual({ missile: 0.25, pace: -0.2 });
    const army = withArmy(['ironSword', 'ironSword', 'ironSword'], 26);
    const archers = withArmy(['shortBow', 'shortBow', 'shortBow', 'shortBow'], 26);
    const men = (hero: 'tetsuba' | null): number => {
      const heroes = army.villagers.map((v) => heroSpecOf(army, { ...v, hero }));
      const b = run({ ...battleFor(army, { kind: 'raid', clan: 'sagiri' }), allies: heroes, waves: [archers.villagers.map((v) => heroSpecOf(archers, v))], formations: ['craneWing', 'craneWing'] }, 9);
      return b.squads.reduce((n, q) => n + (q.side === 0 ? q.alive : 0), 0);
    };
    expect(men('tetsuba')).toBeGreaterThan(men(null));
  });
});

describe('challengers', () => {
  it('arrive, can be ignored, and never come during the lessons', () => {
    const s = draftOf(newGame(11));
    const seen = new Set<string>();
    const events: SimEvent[] = [];
    for (s.day = 8; s.day < 200; s.day++) { rollChallenge(s, events); if (s.challenge) seen.add(s.challenge.id); if (s.visitor) seen.add(s.visitor.hero); }
    expect(seen.size).toBeGreaterThan(3);
    expect(events.length).toBeGreaterThan(10);
  });
  it('bring a companion the first time they are beaten, and only then', () => {
    let s = withArmy(['ironSword', 'ironSword', 'ironSword', 'ashSpear', 'ashSpear'], 30);
    for (const id of CHALLENGE_IDS) {
      s = { ...s, challenge: { id, until: 99 } };
      const cause = { kind: 'challenge' as const, clan: id };
      const b = run(battleFor(s, cause), 5);
      expect(b.outcome).toBe('win');
      const first = settleBattle(s, cause, b).state;
      expect(first.challenge).toBe(null);
      const { hero, gear } = CHALLENGES[id];
      if (hero) expect(first.villagers.filter((v) => v.hero === hero).length).toBe(1);
      if (gear) { expect(first.gear[gear]).toBe(1); expect(GEAR[gear].beast).toBeTruthy(); }
      const again = settleBattle(first, cause, b).state;
      expect(again.villagers.length).toBe(first.villagers.length);
      s = first;
    }
    expect(new Set(s.villagers.map((v) => v.hero)).size).toBe(6);
  }, 40_000);
  it('are beatable by a village of the right size', () => {
    const young = withArmy(['ashSpear', 'ashSpear', 'shortBow'], 5);
    expect(winRate(battleFor({ ...young, renown: 30 }, { kind: 'challenge', clan: 'boars' }), 4)).toBeGreaterThanOrEqual(0.5);
    expect(winRate(battleFor({ ...young, renown: 30 }, { kind: 'conquest', clan: 'sagiri' }), 4)).toBeGreaterThanOrEqual(0.5);
  }, 20_000);
});

describe('visitors and saves', () => {
  it('take a place and coins', () => {
    const s = { ...newGame(5), visitor: { hero: 'botan' as const, until: 9, coins: 150 } };
    const full = { ...s, villagers: Array.from({ length: 12 }, (_, i) => ({ ...s.villagers[0], id: 100 + i })) };
    expect(welcomeVisitor(full)).toMatchObject({ ok: false, why: expect.stringContaining('full') });
    const r = welcomeVisitor(s);
    expect(r.ok && r.state.villagers.some((v) => v.hero === 'botan') && r.state.coins === s.coins - 150 && r.state.visitor === null).toBe(true);
    expect(welcomeVisitor({ ...s, coins: 10 }).ok).toBe(false);
  });
  it('come back from a save, and older saves still load', () => {
    const s = { ...newGame(5), challenge: { id: 'boars' as const, until: 9 }, beaten: { wolves: 2 }, visitor: { hero: 'botan' as const, until: 9, coins: 150 } };
    s.villagers[0] = becomeHero(s.villagers[0], 'okuma');
    const back = deserialise(serialise(s));
    expect([back.challenge, back.beaten, back.visitor, back.villagers[0].hero]).toEqual([s.challenge, s.beaten, s.visitor, 'okuma']);
    const old = JSON.parse(serialise(newGame(5)));
    for (const key of ['challenge', 'beaten', 'visitor', 'lesson']) delete old[key];
    for (const v of old.villagers) delete v.hero;
    const loaded = deserialise(JSON.stringify(old));
    expect([loaded.challenge, loaded.beaten, loaded.visitor, loaded.lesson, loaded.villagers[0].hero]).toEqual([null, {}, null, null, null]);
    old.villagers[0].hero = 'nobody';
    old.challenge = { id: 'dragon', until: 2 };
    const odd = deserialise(JSON.stringify(old));
    expect([odd.villagers[0].hero, odd.challenge]).toEqual([null, null]);
  });
});

describe('lessons', () => {
  it('start closed to everything but the lesson at hand', () => {
    const s = newLesson('Test', '#c23b32');
    expect(s.lesson).toBe(0);
    expect(advanceLesson(s, { panel: null, clan: null })).toBe(null);
    expect(lessonBars(s, 'sagiri', 'march')).toBeTruthy();
    const war = LESSON.findIndex((l) => l.title === 'Take Reedmere');
    expect(lessonBars({ ...s, lesson: war }, 'sagiri', 'march')).toBe(null);
    expect(lessonBars({ ...s, lesson: war }, 'tobikuma', 'march')).toBeTruthy();
    expect(lessonBars(newGame(1), 'sagiri', 'march')).toBe(null);
  });
  it('stay quiet: no raids, challengers or caravans', () => {
    const quiet = advanceVillage({ ...newLesson('Test', '#c23b32'), day: 40 }, 24 * 20).state;
    expect([quiet.raid, quiet.challenge, quiet.caravan, quiet.requests.length]).toEqual([null, null, null, 0]);
  });
});
