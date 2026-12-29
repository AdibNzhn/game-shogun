/**
 * Side-view clan battles: squads of soldiers behind a captain.
 *
 * The field is 1500 wide and 320 deep. Side 0 starts on the left. A battle opens in the
 * deploy phase, where the army marches to its places and can be rearranged; `beginFight`
 * starts the clock. `stepBattle` edits the Battle in place at a fixed step; the same setup
 * and inputs always replay alike.
 */
import { FORMATION_EDGE, FORMATIONS, SKILLS, UNITS } from './data';
import { fieldOdds } from './fieldEffects';
import { dressOf } from './villagers';
import type { FieldOdds } from './fieldEffects';
import { rand, randRange } from './rng';
import type {
  Battle, BattleSetup, BattleSquad, BattleUnit, FormationId, HeroSpec, SkillId, UnitClass,
} from './types';

export const FIELD_W = 1500;
export const FIELD_D = 320;
export const BATTLE_STEP = 1 / 20;
export const GATE_Y = 160;
export const GATE_HALF = 42;
/** Your squads may be placed anywhere left of this line before the fight. */
export const DEPLOY_X = 600;
const GATE_X = 1080;
const TIME_LIMIT = 420;
const ROUT_AT = 14;
/** Scales every wound. Lower means longer battles. */
const PACE = 0.24;
/** How far soldiers holding a post will go to meet an enemy. */
const LEASH = 170;
/** Less harm to soldiers who hold their ground. */
const BRACED = 0.2;

const isRanged = (c: UnitClass): boolean => c === 'archer' || c === 'gunner';
const isWing = (c: UnitClass): boolean => c === 'cavalry' || c === 'ninja' || c === 'beast';
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- setting up

/** Where each squad's captain stands, before mirroring for the right-hand side. */
export function formationSpots(formation: FormationId, classes: UnitClass[]): { x: number; y: number }[] {
  const front = classes.map((_, i) => i).filter((i) => !isRanged(classes[i]) && !isWing(classes[i]));
  const back = classes.map((_, i) => i).filter((i) => isRanged(classes[i]));
  const wing = classes.map((_, i) => i).filter((i) => isWing(classes[i]));
  // A side with no foot soldiers puts its riders in front.
  if (!front.length) front.push(...wing.splice(0, Math.max(1, wing.length - 1)));
  const spots: { x: number; y: number }[] = classes.map(() => ({ x: 0, y: 0 }));
  const spread = (list: number[], x: (off: number) => number, gap: number): void => {
    const step = list.length > 1 ? Math.min(gap, (FIELD_D - 70) / (list.length - 1)) : 0;
    list.forEach((squad, k) => {
      const off = k - (list.length - 1) / 2;
      spots[squad] = { x: x(off), y: GATE_Y + off * step };
    });
  };
  switch (formation) {
    case 'arrowhead':
      spread(front, (o) => 520 - Math.abs(o) * 46, 74);
      spread(back, () => 300, 78);
      spread(wing, () => 390, 240);
      break;
    case 'craneWing':
      spread(front, (o) => 430 + Math.abs(o) * 40, 92);
      spread(back, () => 290, 92);
      spread(wing, () => 520, 250);
      break;
    case 'stoneWall':
      spread(front, () => 490, 68);
      spread(back, () => 350, 72);
      spread(wing, () => 250, 190);
      break;
    case 'looseLeaves':
      spread(front, (o) => 465 + (Math.round(o * 2) % 2 ? 42 : -30), 96);
      spread(back, (o) => 290 + (Math.round(o * 2) % 2 ? 36 : 0), 100);
      spread(wing, () => 430, 250);
      break;
  }
  return spots;
}

const ROWS: Record<FormationId, number> = { arrowhead: 5, craneWing: 7, stoneWall: 6, looseLeaves: 5 };

/** A soldier's place behind (x, negative) and beside (y) the captain, who is number 0. */
export function slotOf(formation: FormationId, n: number, big = false): { x: number; y: number } {
  if (n === 0) return { x: 12, y: 0 };
  const gap = (formation === 'looseLeaves' ? 22 : formation === 'stoneWall' ? 13.5 : 16) * (big ? 2 : 1);
  if (formation === 'arrowhead') {
    // A wedge: one behind the captain, then two, then three, up to five abreast.
    let row = 1;
    let left = n - 1;
    while (left >= Math.min(ROWS.arrowhead, row + 1)) left -= Math.min(ROWS.arrowhead, ++row);
    const wide = Math.min(ROWS.arrowhead, row + 1);
    return { x: -row * gap, y: (left - (wide - 1) / 2) * gap };
  }
  const rows = ROWS[formation];
  const k = n - 1;
  return { x: -Math.floor(k / rows) * gap - gap * 0.3, y: (OUTWARD[rows][k % rows]) * gap };
}
/** Files filled from the middle, so half-empty ranks stay centred. */
const OUTWARD: Record<number, number[]> = { 5: [0, -1, 1, -2, 2], 6: [-0.5, 0.5, -1.5, 1.5, -2.5, 2.5], 7: [0, -1, 1, -2, 2, -3, 3] };

const oddsCache = new WeakMap<Battle, Map<number, FieldOdds>>();
/** Weather and ground for one soldier; worked out once a squad. */
function oddsFor(b: Battle, u: BattleUnit): FieldOdds {
  let known = oddsCache.get(b);
  if (!known) oddsCache.set(b, (known = new Map()));
  const key = u.squad * 2 + (u.beast ? 1 : 0);
  let odds = known.get(key);
  if (!odds) known.set(key, (odds = fieldOdds(b.setup.weather, b.setup.terrain, u.cls, b.squads[u.squad].perks)));
  return odds;
}

function addSquads(b: Battle, side: 0 | 1, heroes: HeroSpec[], formation: FormationId): void {
  const spots = formationSpots(formation, heroes.map((h) => h.cls));
  heroes.forEach((h, i) => {
    const u = UNITS[h.cls];
    const id = b.squads.length;
    const { perks } = h;
    const men = Math.max(2, Math.round(h.troops * (1 + (perks.men ?? 0))));
    const size = men + 1 + (h.companion ? 1 : 0);
    b.squads.push({
      id, side, name: h.name, villagerId: h.villagerId, cls: h.cls, level: h.level, boss: h.boss,
      skill: u.skill, skillPower: 1 + h.level * 0.02 + h.might * 0.01, skillReady: SKILLS[u.skill].cooldown * 0.4, skillActive: 0,
      morale: Math.min(130, 80 + h.morale), size, alive: size, routed: false,
      flanking: isWing(h.cls) ? (spots[i].y < GATE_Y ? -1 : 1) : 0,
      look: { armour: h.armour, mount: h.mount, dress: dressOf(h) }, perks,
      postX: side === 0 ? spots[i].x : FIELD_W - spots[i].x, postY: spots[i].y, order: { kind: 'charge' },
    });
    for (let n = 0; n < size; n++) {
      const hero = n === 0;
      const pet = h.companion !== null && n === size - 1;
      const cls: UnitClass = pet ? 'beast' : h.cls;
      const kind = pet ? UNITS.beast : u;
      const hp = Math.round((kind.hp + h.level * (hero ? 4 : 1.9)) * (hero ? (h.boss ? 7 : 3) : pet ? 2.2 : 1) * (1 + (perks.vigour ?? 0)));
      b.units.push({
        id: b.units.length, n, beast: pet ? h.companion : h.beast, side, squad: id, hero, cls, x: 0, y: 0, homeX: 0, homeY: 0, face: side === 0 ? 1 : -1,
        hp, maxHp: hp,
        attack: (kind.attack + h.attack * (hero ? 0.7 : 0.4) + h.level * (hero ? 0.6 : 0.35) + (hero ? h.might * 0.2 : 0)) * (hero ? 1.3 : 1) * (1 + (perks.power ?? 0)),
        defence: kind.defence + h.defence * (hero ? 0.8 : 0.45) + h.level * 0.12,
        range: kind.range * (isRanged(cls) ? 1 + (perks.reach ?? 0) : 1),
        speed: kind.speed * (1 + h.speed * (isWing(h.cls) ? 0.4 : 0.2)) * (1 + (perks.pace ?? 0)) * randRange(b, 0.93, 1.07),
        reload: kind.reload * (1 - Math.min(0.6, perks.reload ?? 0)), cooldown: rand(b) * kind.reload * 0.6, antiCavalry: pet ? 0 : h.antiCavalry,
        target: -1, state: 'march', sinceAct: 9, sinceHurt: 9, onWall: false, charged: false, big: h.mount === 'gajah' && !pet,
      });
    }
    fallIn(b, b.squads[id], true);
  });
}

/** Give everyone in a squad a place round its post; `now` puts them there at once. */
function fallIn(b: Battle, s: BattleSquad, now = false): void {
  const formation = b.formations[s.side];
  const ahead = s.side === 0 ? 1 : -1;
  const loose = formation === 'looseLeaves' ? 7 : 1.5;
  let n = 0;
  for (const u of b.units) {
    if (u.squad !== s.id || u.state === 'dead' || u.state === 'gone') continue;
    const slot = slotOf(formation, n++, u.big);
    u.homeX = s.postX + slot.x * ahead + randRange(b, -loose, loose);
    u.homeY = clamp(s.postY + slot.y + randRange(b, -loose, loose), 5, FIELD_D - 5);
    if (now) {
      u.x = u.homeX;
      u.y = u.homeY;
    }
  }
}

/** Garrison behind a gate: bows and guns climb the wall, the rest wait inside. */
function manWalls(b: Battle): void {
  const gate = b.gate;
  if (!gate) return;
  const inside = b.units.filter((u) => u.side === 1 && b.squads[u.squad].alive > 0 && u.state !== 'dead' && u.state !== 'gone');
  const shooters = inside.filter((u) => isRanged(u.cls));
  shooters.forEach((u, i) => {
    const y = 8 + ((i + 0.5) / shooters.length) * (FIELD_D - 16);
    u.onWall = Math.abs(y - GATE_Y) > GATE_HALF;
    u.x = u.homeX = gate.x + (u.onWall ? 8 : 44);
    u.y = u.homeY = y;
  });
  inside.filter((u) => !isRanged(u.cls)).forEach((u, i) => {
    u.x = u.homeX = gate.x + 56 + (Math.floor(i / 13) % 12) * 16;
    u.y = u.homeY = GATE_Y + ((i % 13) - 6) * 20;
  });
  for (const s of b.squads) if (s.side === 1) s.flanking = 0;
}

const gateFor = (setup: BattleSetup, stage: number): Battle['gate'] => {
  if (stage >= setup.walls) return null;
  const top = setup.waves[stage].reduce((n, h) => Math.max(n, h.level), 1);
  const hp = 700 + top * 110;
  return { hp, maxHp: hp, x: GATE_X };
};

/** A battle already under way, everyone in place. */
export function startBattle(setup: BattleSetup, autoSkills: boolean): Battle {
  const b: Battle = {
    setup, phase: 'fight', time: 0, rng: setup.seed | 0, stage: 0, stageClock: 0, squads: [], units: [], shots: [], smoke: [],
    gate: gateFor(setup, 0), formations: [...setup.formations], formationReady: 0, lead: -1, steer: { x: 0, y: 0 }, autoSkills,
    events: [], outcome: setup.allies.length ? null : 'loss',
  };
  addSquads(b, 0, setup.allies, setup.formations[0]);
  addSquads(b, 1, setup.waves[0], setup.formations[1]);
  manWalls(b);
  return b;
}

/** The same battle before the first blow: your army walks on from the left and takes its places. */
export function deployBattle(setup: BattleSetup, autoSkills: boolean): Battle {
  const b = startBattle(setup, autoSkills);
  b.phase = 'deploy';
  for (const u of b.units) if (u.side === 0) u.x -= 640;
  return b;
}

export function beginFight(b: Battle): void {
  if (b.phase === 'fight') return;
  b.phase = 'fight';
  b.formationReady = 0;
  for (const s of b.squads) if (s.side === 0 && isWing(s.cls)) s.flanking = s.postY < GATE_Y ? -1 : 1;
  b.events.push({ kind: 'horn', x: 0, y: 0 }, { kind: 'text', text: 'Fight!', side: 0 });
}

function nextStage(b: Battle): void {
  b.stage++;
  b.stageClock = 0;
  b.shots = [];
  b.gate = gateFor(b.setup, b.stage);
  b.lead = -1;
  for (const u of b.units) {
    if (u.side === 1) u.state = 'gone';
    else if (u.state !== 'dead' && u.state !== 'gone') {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.3);
      u.state = 'march';
      u.x = Math.min(u.x, 480) * 0.8;
      u.target = -1;
    }
  }
  for (const s of b.squads) {
    if (s.side === 1) s.alive = 0;
    else if (s.alive > 0) {
      s.morale = Math.min(120, s.morale + 25);
      s.routed = false;
      s.order = { kind: 'charge' };
      if (isWing(s.cls)) s.flanking = s.id % 2 ? 1 : -1;
    }
  }
  addSquads(b, 1, b.setup.waves[b.stage], b.formations[1]);
  manWalls(b);
  regroup(b, 0);
  b.events.push({ kind: 'horn', x: 0, y: 0 }, { kind: 'text', text: b.gate ? 'The next wall stands ahead.' : 'Into the keep!', side: 0 });
}

/** Give a side's survivors new places for its present formation. */
function regroup(b: Battle, side: 0 | 1): void {
  const squads = b.squads.filter((s) => s.side === side && s.alive > 0 && !s.routed);
  const spots = formationSpots(b.formations[side], squads.map((s) => s.cls));
  squads.forEach((s, i) => {
    s.postX = side === 0 ? spots[i].x : FIELD_W - spots[i].x;
    s.postY = spots[i].y;
    fallIn(b, s);
  });
}

// ---------------------------------------------------------------- orders

export const FORMATION_COOLDOWN = 12;

export function orderFormation(b: Battle, formation: FormationId): boolean {
  if (b.outcome || b.formations[0] === formation) return false;
  if (b.phase === 'deploy') {
    b.formations[0] = formation;
    regroup(b, 0);
    return true;
  }
  if (b.formationReady > 0) return false;
  b.formations[0] = formation;
  b.formationReady = FORMATION_COOLDOWN;
  // In the thick of it squads keep their ground and only change their ranks.
  for (const s of b.squads) if (s.side === 0 && s.alive > 0 && !s.routed && s.order.kind !== 'charge') fallIn(b, s);
  return true;
}

const ready = (b: Battle, id: number): BattleSquad | null => {
  const s = b.squads[id];
  return s && s.side === 0 && s.alive > 0 && !s.routed && !b.outcome ? s : null;
};

/** The captain, or whoever has taken their place. */
export const captainOf = (b: Battle, squad: number): BattleUnit | undefined => b.units.find((u) => u.squad === squad && active(u));

/** Send a squad to a spot. Before the fight that is anywhere behind the line; afterwards, anywhere you can walk. */
export function orderMove(b: Battle, id: number, x: number, y: number): boolean {
  const s = ready(b, id);
  if (!s) return false;
  const shut = b.gate !== null && b.gate.hp > 0;
  s.postX = clamp(x, 60, b.phase === 'deploy' ? DEPLOY_X : shut ? GATE_X - 24 : FIELD_W - 30);
  s.postY = clamp(y, 24, FIELD_D - 24);
  if (b.phase === 'fight') {
    if (b.lead === id) release(b);
    s.order = { kind: 'move' };
    s.flanking = 0;
  }
  fallIn(b, s);
  return true;
}

export function orderAttack(b: Battle, id: number, target: number): boolean {
  const s = ready(b, id);
  const foe = b.squads[target];
  if (!s || b.phase !== 'fight' || !foe || foe.side !== 1 || foe.alive <= 0) return false;
  if (b.lead === id) release(b);
  s.order = { kind: 'attack', squad: target };
  s.flanking = 0;
  return true;
}

/** Charge or hold where they stand; `id` -1 means every squad. */
export function orderStance(b: Battle, id: number, stance: 'charge' | 'hold'): boolean {
  if (b.phase !== 'fight') return false;
  let any = false;
  for (const s of id < 0 ? b.squads : [b.squads[id]]) {
    if (!s || !ready(b, s.id)) continue;
    any = true;
    if (b.lead === s.id) release(b);
    s.order = { kind: stance };
    if (stance !== 'hold') continue;
    const at = captainOf(b, s.id) as BattleUnit;
    s.postX = at.x;
    s.postY = at.y;
    s.flanking = 0;
    fallIn(b, s);
  }
  return any;
}

/** Take a captain's reins, one at a time. */
export function takeLead(b: Battle, id: number): boolean {
  const s = ready(b, id);
  const hero = b.units.find((u) => u.squad === id && u.hero);
  if (!s || b.phase !== 'fight' || !hero || !active(hero)) return false;
  release(b);
  b.lead = id;
  s.order = { kind: 'lead' };
  s.flanking = 0;
  return true;
}

/** Let go: the squad goes on fighting by itself. */
export function release(b: Battle): void {
  const s = b.squads[b.lead];
  if (s?.order.kind === 'lead') s.order = { kind: 'charge' };
  b.lead = -1;
  b.steer = { x: 0, y: 0 };
}

export const retreat = (b: Battle): void => {
  if (!b.outcome) b.outcome = 'loss';
};

export function useSkill(b: Battle, squadId: number): boolean {
  const s = b.squads[squadId];
  if (!s || b.outcome || b.phase !== 'fight' || s.skillReady > 0 || s.alive <= 0 || s.routed) return false;
  s.skillReady = SKILLS[s.skill].cooldown;
  s.skillActive = SKILLS[s.skill].duration;
  b.events.push({ kind: 'skill', squad: s.id, skill: s.skill });
  if (s.skill === 'rallyCry') {
    for (const f of b.squads) {
      if (f.side !== s.side || f.alive <= 0) continue;
      f.morale = Math.min(130, f.morale + 28 * s.skillPower);
      // Those still on the field turn round.
      if (f.routed && b.units.some((u) => u.squad === f.id && u.state === 'rout')) {
        f.routed = false;
        for (const u of b.units) if (u.squad === f.id && u.state === 'rout') u.state = 'march';
      }
    }
  }
  if (s.skill === 'cavalryCharge' || s.skill === 'stampede') for (const u of b.units) if (u.squad === s.id) u.charged = true;
  if (s.skill === 'thunderVolley') for (const u of b.units) if (u.squad === s.id && active(u)) u.cooldown = 0;
  return true;
}

// ---------------------------------------------------------------- one step

const active = (u: BattleUnit): boolean => u.state === 'march' || u.state === 'fight';
const skillOn = (s: BattleSquad, id: SkillId): boolean => s.skill === id && s.skillActive > 0;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, (a.y - b.y) * 1.15);

/** Before the fight only your own army moves, at a brisk march. */
function muster(b: Battle, dt: number): void {
  for (const u of b.units) {
    if (u.side !== 0) continue;
    u.sinceAct += dt;
    const far = Math.hypot(u.homeX - u.x, u.homeY - u.y);
    if (far > 1.5) moveTo(b, u, u.homeX, u.homeY, 70 + far * 0.75, dt);
    else u.face = 1;
  }
}

export function stepBattle(b: Battle): void {
  if (b.outcome) return;
  const dt = BATTLE_STEP;
  if (b.phase === 'deploy') {
    muster(b, dt);
    return;
  }
  b.time += dt;
  b.stageClock += dt;
  b.formationReady = Math.max(0, b.formationReady - dt);
  const front = [0, 1].map((side) => {
    let sum = 0;
    let n = 0;
    for (const u of b.units) if (u.side === side && active(u)) { sum += u.x; n++; }
    return n ? sum / n : side === 0 ? 0 : FIELD_W;
  });

  for (const s of b.squads) {
    s.skillReady = Math.max(0, s.skillReady - dt);
    if (s.skillActive > 0) runSkill(b, s, dt);
    if (s.alive <= 0 || s.routed) continue;
    s.morale = Math.min(100, s.morale + dt * 0.5);
    if (s.perks.aura) for (const f of b.squads) if (f.side === s.side && f.alive > 0 && !f.routed) f.morale = Math.min(110, f.morale + s.perks.aura * dt);
    if (s.perks.mend) mend(b, s, dt);
    if (s.order.kind === 'move') {
      const at = captainOf(b, s.id);
      if (at && Math.abs(at.x - at.homeX) + Math.abs(at.y - at.homeY) < 14) s.order = { kind: 'hold' };
    }
    if (s.order.kind === 'attack' && !(b.squads[s.order.squad].alive > 0)) s.order = { kind: 'charge' };
    if (s.skillReady <= 0 && (s.side === 1 || b.autoSkills) && s.id !== b.lead && wantsSkill(b, s)) useSkill(b, s.id);
  }
  if (b.lead >= 0) steerLead(b, dt);
  // Alternate who moves first, so neither side gains from its place in the list.
  const count = b.units.length;
  const forward = Math.round(b.time / dt) % 2 === 0;
  for (let i = 0; i < count; i++) {
    const u = b.units[forward ? i : count - 1 - i];
    if (u.state !== 'dead' && u.state !== 'gone') stepUnit(b, u, front, dt);
  }
  separate(b);
  stepShots(b, dt);
  const clears = b.setup.weather === 'wind' ? 4 : 1;
  for (const p of b.smoke) {
    p.age += dt * clears;
    p.r += dt * 5;
    p.x += dt * (b.setup.weather === 'wind' ? 26 : 3);
  }
  if (b.smoke.length) b.smoke = b.smoke.filter((p) => p.age < p.life);
  judge(b);
}

function mend(b: Battle, s: BattleSquad, dt: number): void {
  const healer = captainOf(b, s.id);
  if (!healer?.hero) return;
  for (const u of b.units) if (u.side === s.side && active(u) && u.hp < u.maxHp && gap(u, healer) < 170) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * (s.perks.mend as number) * dt);
}

/** The captain goes where the player points; the squad forms up behind. */
function steerLead(b: Battle, dt: number): void {
  const s = b.squads[b.lead];
  const hero = b.units.find((u) => u.squad === b.lead && u.hero);
  if (!s || !hero || !active(hero) || s.routed) {
    release(b);
    return;
  }
  const push = Math.min(1, Math.hypot(b.steer.x, b.steer.y));
  if (push > 0.1) {
    const speed = hero.speed * oddsFor(b, hero).speed * 1.25 * (skillOn(s, 'cavalryCharge') ? 2 : 1);
    const k = 200 / Math.hypot(b.steer.x, b.steer.y);
    moveTo(b, hero, clamp(hero.x + b.steer.x * k, 10, FIELD_W - 10), clamp(hero.y + b.steer.y * k, 5, FIELD_D - 5), speed * push, dt);
  }
  s.postX = hero.x;
  s.postY = hero.y;
  let n = 0;
  for (const u of b.units) {
    if (u.squad !== s.id || !active(u)) continue;
    const slot = slotOf(b.formations[0], n++);
    u.homeX = hero.x + slot.x * hero.face;
    u.homeY = clamp(hero.y + slot.y, 5, FIELD_D - 5);
  }
}

function judge(b: Battle): void {
  const standing = [0, 0];
  for (const u of b.units) if (active(u)) standing[u.side]++;
  if (standing[0] === 0) b.outcome = 'loss';
  else if (standing[1] === 0) {
    if (b.stage + 1 < b.setup.waves.length) nextStage(b);
    else b.outcome = 'win';
  } else if (b.time > TIME_LIMIT * (1 + b.setup.walls * 0.5)) {
    b.outcome = 'loss';
    b.events.push({ kind: 'text', text: 'Night falls. The army turns home.', side: 0 });
  }
}

function pickTarget(b: Battle, u: BattleUnit): number {
  const { order } = b.squads[u.squad];
  const quarry = order.kind === 'attack' ? order.squad : -1;
  const ranged = isRanged(u.cls);
  const shut = b.gate !== null && b.gate.hp > 0;
  const { beats } = UNITS[u.cls];
  let best = -1;
  let least = Infinity;
  for (const e of b.units) {
    if (e.side === u.side || !active(e)) continue;
    if (e.onWall && !ranged) continue;
    // Blades cannot reach through a standing gate.
    if (shut && !ranged && (e.x > (b.gate as { x: number }).x) !== (u.x > (b.gate as { x: number }).x)) continue;
    let d = gap(u, e) / (beats[e.cls] ?? 1);
    if (isWing(u.cls) && isRanged(e.cls)) d *= 0.55;
    if (e.id === u.target) d *= 0.8;
    // Hunting one squad still means cutting down whoever stands in the way.
    if (e.squad === quarry) d *= 0.35;
    if (d < least) {
      least = d;
      best = e.id;
    }
  }
  return best;
}

function moveTo(b: Battle, u: BattleUnit, x: number, y: number, speed: number, dt: number): void {
  const g = b.gate;
  let tx = x;
  let ty = y;
  if (g && !u.onWall && (u.x < g.x) !== (tx < g.x)) {
    if (g.hp > 0) tx = u.x < g.x ? g.x - 14 : g.x + 14;
    else if (Math.abs(u.y - GATE_Y) > GATE_HALF - 6) {
      // Funnel through the broken gate.
      tx = u.x < g.x ? g.x - 16 : g.x + 16;
      ty = GATE_Y + Math.sign(u.y - GATE_Y) * (GATE_HALF - 14);
    }
  }
  const dx = tx - u.x;
  const dy = ty - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const step = Math.min(d, speed * dt);
  u.x += (dx / d) * step;
  u.y = clamp(u.y + (dy / d) * step, 3, FIELD_D - 3);
  if (Math.abs(dx) > 2) u.face = dx > 0 ? 1 : -1;
}

function stepUnit(b: Battle, u: BattleUnit, front: number[], dt: number): void {
  u.sinceAct += dt;
  u.sinceHurt += dt;
  u.cooldown -= dt;
  const s = b.squads[u.squad];
  const odds = oddsFor(b, u);
  const charging = skillOn(s, 'cavalryCharge') || skillOn(s, 'stampede');
  const speed = u.speed * odds.speed * (1 + FORMATIONS[b.formations[u.side]].speed) * (charging ? 2 : 1);

  if (u.state === 'rout') {
    const out = u.side === 0 ? -40 : FIELD_W + 40;
    u.face = u.side === 0 ? -1 : 1;
    u.x += Math.sign(out - u.x) * speed * 1.35 * dt;
    if (u.x <= -30 || u.x >= FIELD_W + 30) leave(b, u);
    return;
  }
  // Look for someone to fight about twice a second, spread over the army.
  const old = u.target >= 0 ? b.units[u.target] : null;
  if (!old || !active(old) || (u.id + Math.round(b.time / dt)) % 10 === 0) u.target = pickTarget(b, u);
  const e = u.target >= 0 ? b.units[u.target] : null;
  const ranged = isRanged(u.cls);
  const reach = ranged ? u.range * odds.range * (u.onWall ? 1.2 : 1) : u.range;
  const { kind } = s.order;
  const led = kind === 'lead';
  if (kind === 'move') {
    // An order to move is an order: strike in passing, but keep walking.
    if (e && !ranged && gap(u, e) <= reach && u.cooldown <= 0) strike(b, u, e, s, odds);
    if (Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 14 || !e || gap(u, e) > reach) {
      u.state = 'march';
      if (Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 5) moveTo(b, u, u.homeX, u.homeY, speed * 1.1, dt);
      return;
    }
  }
  if (e && gap(u, e) <= reach && !(led && !u.hero && Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 90)) {
    u.state = 'fight';
    u.face = e.x >= u.x ? 1 : -1;
    if (u.cooldown <= 0) strike(b, u, e, s, odds);
    return;
  }
  u.state = 'march';
  if (led && u.hero) return;
  const home = (): void => {
    if (Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 5) moveTo(b, u, u.homeX, u.homeY, led ? speed * 1.3 : speed, dt);
    else u.face = u.side === 0 ? 1 : -1;
  };
  const near = e ? gap(u, e) : Infinity;
  const garrison = u.side === 1 && b.gate !== null && b.gate.hp > 0;
  if (kind === 'hold' || led || garrison) {
    const strayed = Math.hypot(u.x - u.homeX, u.y - u.homeY);
    if (!(e && !ranged && near < (led ? 60 : LEASH) && strayed < LEASH)) return home();
    return moveTo(b, u, e.x, e.y, speed, dt);
  }
  if (u.onWall) return;

  const ahead = u.side === 0 ? 1 : -1;
  if (s.flanking !== 0 && !(b.gate && b.gate.hp > 0)) {
    const past = (front[1 - u.side] - u.x) * ahead < -24;
    if (past) s.flanking = 0;
    else if (!(e && near < 30)) {
      const lane = s.flanking < 0 ? 10 + (u.id % 4) * 10 : FIELD_D - 10 - (u.id % 4) * 10;
      const inLane = Math.abs(u.y - lane) < 34;
      return moveTo(b, u, inLane ? front[1 - u.side] + ahead * 60 : u.x + ahead * 24, lane, speed, dt);
    }
  }
  if (e) return moveTo(b, u, e.x, e.y, speed, dt);
  if (b.gate && b.gate.hp > 0 && u.side === 0) return ram(b, u, speed, dt);
  moveTo(b, u, u.homeX, u.homeY, speed, dt);
}

/** Nobody in reach but the gate itself: break it down. */
function ram(b: Battle, u: BattleUnit, speed: number, dt: number): void {
  const gate = b.gate as NonNullable<Battle['gate']>;
  const ranged = isRanged(u.cls);
  const spotY = GATE_Y + (((u.id * 7) % 13) - 6) * 6;
  const spotX = gate.x - (ranged ? u.range * 0.6 : 18 + ((u.id * 5) % 4) * 9);
  if (ranged ? gate.x - u.x > u.range * 0.7 : gate.x - u.x > 54 || Math.abs(u.y - spotY) > 14) {
    moveTo(b, u, spotX, spotY, speed, dt);
    return;
  }
  u.state = 'fight';
  u.face = 1;
  if (u.cooldown > 0) return;
  u.cooldown = u.reload;
  u.sinceAct = 0;
  gate.hp -= u.attack * b.setup.siege * (ranged ? 0.3 : 0.55) * randRange(b, 0.8, 1.2);
  if (u.cls === 'gunner') puff(b, u);
  b.events.push({ kind: u.cls === 'gunner' ? 'volley' : 'gate', x: gate.x, y: spotY });
  if (gate.hp > 0) return;
  gate.hp = 0;
  for (const f of b.squads) if (f.side === 1) f.morale -= 15;
  for (const w of b.units) if (w.onWall) w.onWall = false;
  b.events.push({ kind: 'text', text: 'The gate is down!', side: 0 }, { kind: 'horn', x: 0, y: 0 });
}

const puff = (b: Battle, u: BattleUnit): void => {
  b.smoke.push({ x: u.x + u.face * 26, y: u.y, r: 9, age: 0, life: 4 });
  if (b.smoke.length > 90) b.smoke.shift();
};

/** Extra share of every blow for the side whose formation beats the other's. */
export function formationEdge(b: Battle, side: 0 | 1): number {
  if (FORMATIONS[b.formations[side]].beats !== b.formations[1 - side]) return 0;
  return FORMATION_EDGE + b.squads.reduce((n, s) => Math.max(n, s.side === side && s.alive > 0 ? s.perks.tactics ?? 0 : 0), 0);
}

function strike(b: Battle, u: BattleUnit, e: BattleUnit, s: BattleSquad, odds: FieldOdds): void {
  const form = FORMATIONS[b.formations[u.side]];
  u.cooldown = u.reload * randRange(b, 0.9, 1.1);
  u.sinceAct = 0;
  let hit = u.attack * (UNITS[u.cls].beats[e.cls] ?? 1) * (1 + formationEdge(b, u.side)) * odds.attack * randRange(b, 0.85, 1.15);
  if (e.cls === 'cavalry') hit *= 1 + u.antiCavalry;
  if (e.hero) hit *= 1 + (s.perks.duel ?? 0);

  if (isRanged(u.cls)) {
    const gun = u.cls === 'gunner';
    hit *= 1 + form.ranged;
    const d = gap(u, e);
    // Swinging a bow stave is no way to fight.
    if (d < 34) hit *= 0.75;
    let aim = gun ? 0.88 : 0.82;
    // Powder smoke hangs in front of the guns and spoils everyone's aim.
    if (b.smoke.some((p) => Math.abs(p.y - (u.y + e.y) / 2) < p.r + 6 && (p.x - u.x) * u.face > 34 && (e.x - p.x) * u.face > 0)) aim -= 0.16;
    if (b.formations[1 - u.side] === 'looseLeaves') aim -= 0.12;
    if (e.onWall) aim -= 0.2;
    const lands = rand(b) < aim;
    b.shots.push({
      kind: gun ? 'ball' : 'arrow', side: u.side, fromX: u.x + u.face * 14, fromY: u.y, toX: lands ? e.x : e.x + randRange(b, -26, 26), toY: lands ? e.y : e.y + randRange(b, -18, 18),
      t: 0, life: Math.max(0.05, d / (gun ? 1000 : 340)), damage: lands ? hit : 0, target: e.id,
    });
    if (gun) puff(b, u);
    b.events.push({ kind: gun ? 'volley' : 'shot', x: u.x, y: u.y });
    return;
  }
  hit *= 1 + form.attack;
  if (u.charged) {
    u.charged = false;
    hit *= 3 * (1 + (s.perks.charge ?? 0));
    b.squads[e.squad].morale -= 4;
    b.events.push({ kind: 'hoof', x: u.x, y: u.y });
  }
  hurt(b, e, hit, u);
  b.events.push({ kind: 'clash', x: (u.x + e.x) / 2, y: (u.y + e.y) / 2 });
  s.morale = Math.min(110, s.morale + 0.05);
}

/** `by` is null for arrows, shot and stars. */
function hurt(b: Battle, e: BattleUnit, raw: number, by: BattleUnit | null): void {
  if (!active(e) && e.state !== 'rout') return;
  const s = b.squads[e.squad];
  const form = FORMATIONS[b.formations[e.side]];
  let hit = raw * PACE * (22 / (22 + e.defence)) * (1 - form.defence) * (1 - Math.min(0.8, (by ? s.perks.guard : s.perks.missile) ?? 0));
  const walled = skillOn(s, 'shieldWall');
  if (walled) hit *= 0.35;
  if (e.onWall) hit *= 0.6;
  if (s.order.kind === 'hold') hit *= 1 - BRACED;
  if (by && !walled && (by.x - e.x) * e.face < -2) {
    hit *= form.flankRisk * (1 + (b.squads[by.squad].perks.backstab ?? 0));
    s.morale -= 14 / s.size;
  }
  e.hp -= Math.max(1, hit);
  e.sinceHurt = 0;
  if (e.hp > 0) return;
  e.state = 'dead';
  e.sinceAct = 0;
  s.alive--;
  s.morale -= (e.hero ? 26 : 0) + 58 / s.size;
  if (by) b.squads[by.squad].morale = Math.min(115, b.squads[by.squad].morale + 30 / b.squads[by.squad].size);
  b.events.push({ kind: 'fall', x: e.x, y: e.y });
  if (e.hero) b.events.push({ kind: 'text', text: `${s.name} is down!`, side: e.side });
  if (s.alive > 0 && s.morale < ROUT_AT && !s.routed) {
    s.routed = true;
    for (const u of b.units) if (u.squad === s.id && active(u)) u.state = 'rout';
    for (const f of b.squads) if (f.side === s.side && f.id !== s.id) f.morale -= 7;
    b.events.push({ kind: 'text', text: `${s.name}’s ${s.cls === 'beast' ? 'pack' : 'squad'} breaks!`, side: s.side });
  }
}

function leave(b: Battle, u: BattleUnit): void {
  u.state = 'gone';
  b.squads[u.squad].alive--;
}

/** Nudge friends apart so ranks stay readable. Sorted by x, so each soldier meets only neighbours. */
function separate(b: Battle): void {
  const list = b.units.filter((u) => active(u) && !u.onWall).sort((p, q) => p.x - q.x || p.id - q.id);
  const herd = list.some((u) => u.big);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const c = list[j];
      const dx = c.x - a.x;
      // Pushing shifts people slightly out of order, hence the margin.
      if (dx > (herd ? 38 : 24)) break;
      const need = (a.side === c.side ? 16 : 20) + (a.big ? 9 : 0) + (c.big ? 9 : 0);
      if (dx > need || dx < -need) continue;
      const dy = (c.y - a.y) * 1.5;
      const d2 = dx * dx + dy * dy;
      if (d2 >= need * need) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (need - d) * 0.18;
      const px = d2 ? (dx / d) * push : (a.id % 2 ? push : -push);
      const py = (dy / d) * push * 0.7;
      a.x -= px;
      a.y = clamp(a.y - py, 3, FIELD_D - 3);
      c.x += px;
      c.y = clamp(c.y + py, 3, FIELD_D - 3);
    }
  }
  if (!b.gate || b.gate.hp <= 0) return;
  for (const u of list) {
    if (u.side === 0) u.x = Math.min(u.x, b.gate.x - 12);
    else u.x = Math.max(u.x, b.gate.x + 12);
  }
}

function stepShots(b: Battle, dt: number): void {
  for (const p of b.shots) {
    p.t += dt;
    if (p.t < p.life || p.damage <= 0) continue;
    const e = b.units[p.target];
    if (e && active(e) && Math.hypot(e.x - p.toX, e.y - p.toY) < 80) {
      hurt(b, e, p.damage, null);
      if (p.kind === 'ball') b.squads[e.squad].morale -= 14 / b.squads[e.squad].size;
      e.sinceHurt = 0;
    }
  }
  b.shots = b.shots.filter((p) => p.t < p.life);
}

// ---------------------------------------------------------------- skills

function wantsSkill(b: Battle, s: BattleSquad): boolean {
  const hero = captainOf(b, s.id);
  if (!hero) return false;
  const near = (r: number): boolean => b.units.some((e) => e.side !== s.side && active(e) && gap(hero, e) < r);
  switch (s.skill) {
    case 'rallyCry': return b.squads.some((f) => f.side === s.side && f.alive > 0 && f.morale < 55);
    case 'shieldWall': return near(60);
    case 'cavalryCharge': case 'stampede': return near(190) && !(b.gate && b.gate.hp > 0);
    case 'arrowStorm': case 'thunderVolley': return near(hero.range * oddsFor(b, hero).range);
    case 'shurikenRain': return near(200);
  }
}

function runSkill(b: Battle, s: BattleSquad, dt: number): void {
  const before = s.skillActive;
  s.skillActive = Math.max(0, s.skillActive - dt);
  // Whole seconds elapsed act as beats for skills that pulse.
  const pulse = (every: number): boolean => Math.floor(before / every) !== Math.floor(s.skillActive / every);
  if (s.alive <= 0 || s.routed) return;
  if (s.skill === 'arrowStorm' && pulse(1)) {
    for (const u of b.units) if (u.squad === s.id && active(u)) u.cooldown = Math.min(u.cooldown, rand(b) * 0.25);
  }
  if (s.skill === 'shurikenRain' && pulse(0.2)) {
    const hero = captainOf(b, s.id);
    if (!hero) return;
    const foes = b.units.filter((e) => e.side !== s.side && active(e) && gap(hero, e) < 260);
    if (!foes.length) return;
    for (let i = 0; i < 6; i++) {
      const e = foes[Math.floor(rand(b) * Math.min(foes.length, 16))];
      b.shots.push({
        kind: 'star', side: s.side, fromX: e.x - hero.face * randRange(b, 50, 110), fromY: e.y, toX: e.x, toY: e.y, t: 0, life: randRange(b, 0.22, 0.42),
        damage: (8 + s.level * 0.9) * s.skillPower, target: e.id,
      });
    }
    b.events.push({ kind: 'shot', x: hero.x, y: hero.y });
  }
}
