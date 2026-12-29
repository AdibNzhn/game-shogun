/**
 * Side-view clan battles: squads of soldiers behind a captain.
 *
 * The field is 768 wide and 200 deep. Side 0 starts on the left. `stepBattle` edits
 * the Battle in place at a fixed step; the same setup and inputs always replay alike.
 */
import { FORMATION_EDGE, FORMATIONS, SKILLS, UNITS, WEATHERS } from './data';
import { rand, randRange } from './rng';
import type {
  Battle, BattleSetup, BattleSquad, BattleUnit, FormationId, HeroSpec, SkillId, UnitClass,
} from './types';

export const FIELD_W = 768;
export const FIELD_D = 200;
export const BATTLE_STEP = 1 / 20;
export const GATE_Y = 100;
export const GATE_HALF = 34;
const GATE_X = 520;
const TIME_LIMIT = 300;
const ROUT_AT = 14;
/** Scales every wound. Lower means longer battles. */
const PACE = 0.42;

const isRanged = (c: UnitClass): boolean => c === 'archer' || c === 'gunner';
const isWing = (c: UnitClass): boolean => c === 'cavalry' || c === 'ninja';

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
    const step = list.length > 1 ? Math.min(gap, 160 / (list.length - 1)) : 0;
    list.forEach((squad, k) => {
      const off = k - (list.length - 1) / 2;
      spots[squad] = { x: x(off), y: GATE_Y + off * step };
    });
  };
  switch (formation) {
    case 'arrowhead':
      spread(front, (o) => 285 - Math.abs(o) * 34, 46);
      spread(back, () => 165, 48);
      spread(wing, () => 215, 150);
      break;
    case 'craneWing':
      spread(front, (o) => 235 + Math.abs(o) * 26, 60);
      spread(back, () => 160, 60);
      spread(wing, () => 285, 165);
      break;
    case 'stoneWall':
      spread(front, () => 265, 40);
      spread(back, () => 200, 44);
      spread(wing, () => 150, 120);
      break;
    case 'looseLeaves':
      spread(front, (o) => 255 + (Math.round(o * 2) % 2 ? 26 : -18), 62);
      spread(back, (o) => 160 + (Math.round(o * 2) % 2 ? 22 : 0), 64);
      spread(wing, () => 240, 170);
      break;
  }
  return spots;
}

function addSquads(b: Battle, side: 0 | 1, heroes: HeroSpec[], formation: FormationId): void {
  const spots = formationSpots(formation, heroes.map((h) => h.cls));
  const scatter = formation === 'looseLeaves' ? 21 : formation === 'stoneWall' ? 13 : 16;
  heroes.forEach((h, i) => {
    const u = UNITS[h.cls];
    const id = b.squads.length;
    const size = h.troops + 1;
    b.squads.push({
      id, side, name: h.name, villagerId: h.villagerId, cls: h.cls, level: h.level, boss: h.boss,
      skill: u.skill, skillPower: 1 + h.level * 0.02 + h.might * 0.01, skillReady: SKILLS[u.skill].cooldown * 0.4, skillActive: 0,
      morale: Math.min(130, 80 + h.morale), size, alive: size, routed: false,
      flanking: isWing(h.cls) ? (spots[i].y < GATE_Y ? -1 : 1) : 0,
      look: { armour: h.armour, mount: h.mount },
    });
    for (let n = 0; n < size; n++) {
      const hero = n === 0;
      const row = n === 0 ? 0 : 1 + ((n - 1) % 3);
      const col = n === 0 ? -0.4 : Math.floor((n - 1) / 3);
      const jitter = formation === 'looseLeaves' ? 7 : 2;
      const lx = spots[i].x - col * scatter + randRange(b, -jitter, jitter);
      const ly = Math.max(6, Math.min(FIELD_D - 6, spots[i].y + (hero ? 0 : (row - 2) * scatter * 0.9) + randRange(b, -jitter, jitter)));
      const x = side === 0 ? lx : FIELD_W - lx;
      const hp = Math.round((u.hp + h.level * (hero ? 4 : 1.9)) * (hero ? (h.boss ? 5 : 2.3) : 1));
      b.units.push({
        id: b.units.length, side, squad: id, hero, cls: h.cls, x, y: ly, homeX: x, homeY: ly, face: side === 0 ? 1 : -1,
        hp, maxHp: hp,
        attack: (u.attack + h.attack * (hero ? 0.7 : 0.4) + h.level * (hero ? 0.6 : 0.35) + (hero ? h.might * 0.2 : 0)) * (hero ? 1.3 : 1),
        defence: u.defence + h.defence * (hero ? 0.8 : 0.45) + h.level * 0.12,
        range: u.range, speed: u.speed * (1 + h.speed * (isWing(h.cls) ? 0.4 : 0.2)) * randRange(b, 0.93, 1.07),
        reload: u.reload, cooldown: rand(b) * u.reload * 0.6, antiCavalry: h.antiCavalry,
        target: -1, state: 'march', sinceAct: 9, sinceHurt: 9, onWall: false, charged: false,
      });
    }
  });
}

/** Garrison behind a gate: bows and guns climb the wall, the rest wait inside. */
function manWalls(b: Battle): void {
  const gate = b.gate;
  if (!gate) return;
  const inside = b.units.filter((u) => u.side === 1 && b.squads[u.squad].alive > 0 && u.state !== 'dead');
  const shooters = inside.filter((u) => isRanged(u.cls));
  shooters.forEach((u, i) => {
    const y = 8 + ((i + 0.5) / shooters.length) * (FIELD_D - 16);
    u.onWall = Math.abs(y - GATE_Y) > GATE_HALF;
    u.x = u.homeX = gate.x + (u.onWall ? 8 : 40);
    u.y = u.homeY = y;
  });
  inside.filter((u) => !isRanged(u.cls)).forEach((u, i) => {
    u.x = u.homeX = gate.x + 52 + (i % 5) * 17;
    u.y = u.homeY = GATE_Y + ((Math.floor(i / 5) % 7) - 3) * 22;
  });
  for (const s of b.squads) if (s.side === 1) s.flanking = 0;
}

const gateFor = (setup: BattleSetup, stage: number): Battle['gate'] => {
  if (stage >= setup.walls) return null;
  const top = setup.waves[stage].reduce((n, h) => Math.max(n, h.level), 1);
  const hp = 260 + top * 42;
  return { hp, maxHp: hp, x: GATE_X };
};

export function startBattle(setup: BattleSetup, autoSkills: boolean): Battle {
  const b: Battle = {
    setup, time: 0, rng: setup.seed | 0, stage: 0, stageClock: 0, squads: [], units: [], shots: [], smoke: [],
    gate: gateFor(setup, 0), formations: [...setup.formations], formationReady: 0, stance: 'advance', autoSkills,
    events: [{ kind: 'horn', x: 0, y: 0 }], outcome: setup.allies.length ? null : 'loss',
  };
  addSquads(b, 0, setup.allies, setup.formations[0]);
  addSquads(b, 1, setup.waves[0], setup.formations[1]);
  manWalls(b);
  return b;
}

function nextStage(b: Battle): void {
  b.stage++;
  b.stageClock = 0;
  b.shots = [];
  b.gate = gateFor(b.setup, b.stage);
  for (const u of b.units) {
    if (u.side === 1) u.state = 'gone';
    else if (u.state !== 'dead' && u.state !== 'gone') {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.3);
      u.state = 'march';
      u.x = Math.min(u.x, 240) * 0.8;
      u.target = -1;
    }
  }
  for (const s of b.squads) {
    if (s.side === 1) s.alive = 0;
    else if (s.alive > 0) {
      s.morale = Math.min(120, s.morale + 25);
      s.routed = false;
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
  const scatter = b.formations[side] === 'looseLeaves' ? 21 : 15;
  squads.forEach((s, i) => {
    let n = 0;
    for (const u of b.units) {
      if (u.squad !== s.id || u.state === 'dead' || u.state === 'gone') continue;
      const lx = spots[i].x - Math.floor(n / 3) * scatter;
      u.homeX = side === 0 ? lx : FIELD_W - lx;
      u.homeY = Math.max(6, Math.min(FIELD_D - 6, spots[i].y + ((n % 3) - 1) * scatter * 0.9));
      n++;
    }
  });
}

// ---------------------------------------------------------------- orders

export const FORMATION_COOLDOWN = 12;

export function orderFormation(b: Battle, formation: FormationId): boolean {
  if (b.outcome || b.formationReady > 0 || b.formations[0] === formation) return false;
  b.formations[0] = formation;
  b.formationReady = FORMATION_COOLDOWN;
  regroup(b, 0);
  return true;
}

export const retreat = (b: Battle): void => {
  if (!b.outcome) b.outcome = 'loss';
};

export function useSkill(b: Battle, squadId: number): boolean {
  const s = b.squads[squadId];
  if (!s || b.outcome || s.skillReady > 0 || s.alive <= 0 || s.routed) return false;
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
  if (s.skill === 'cavalryCharge') for (const u of b.units) if (u.squad === s.id) u.charged = true;
  if (s.skill === 'thunderVolley') for (const u of b.units) if (u.squad === s.id && active(u)) u.cooldown = 0;
  return true;
}

// ---------------------------------------------------------------- one step

const active = (u: BattleUnit): boolean => u.state === 'march' || u.state === 'fight';
const skillOn = (s: BattleSquad, id: SkillId): boolean => s.skill === id && s.skillActive > 0;
const gap = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, (a.y - b.y) * 1.15);

export function stepBattle(b: Battle): void {
  if (b.outcome) return;
  const dt = BATTLE_STEP;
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
    if (s.alive > 0 && !s.routed) {
      s.morale = Math.min(100, s.morale + dt * 0.5);
      if (s.skillReady <= 0 && (s.side === 1 || b.autoSkills) && wantsSkill(b, s)) useSkill(b, s.id);
    }
  }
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

function judge(b: Battle): void {
  const standing = [0, 0];
  for (const u of b.units) if (active(u)) standing[u.side]++;
  if (standing[0] === 0) b.outcome = 'loss';
  else if (standing[1] === 0) {
    if (b.stage + 1 < b.setup.waves.length) nextStage(b);
    else b.outcome = 'win';
  } else if (b.time > TIME_LIMIT) {
    b.outcome = 'loss';
    b.events.push({ kind: 'text', text: 'Night falls. The army turns home.', side: 0 });
  }
}

function pickTarget(b: Battle, u: BattleUnit): number {
  const squad = b.squads[u.squad];
  let best = -1;
  let least = Infinity;
  for (const e of b.units) {
    if (e.side === u.side || !active(e)) continue;
    if (e.onWall && !isRanged(u.cls)) continue;
    // Blades cannot reach through a standing gate.
    if (b.gate && b.gate.hp > 0 && !isRanged(u.cls) && (e.x > b.gate.x) !== (u.x > b.gate.x)) continue;
    let d = gap(u, e);
    const edge = UNITS[u.cls].beats[e.cls] ?? 1;
    d /= edge;
    if (isWing(u.cls) && isRanged(e.cls)) d *= squad.side === u.side ? 0.55 : 1;
    if (e.id === u.target) d *= 0.8;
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
  u.y = Math.max(3, Math.min(FIELD_D - 3, u.y + (dy / d) * step));
  if (Math.abs(dx) > 2) u.face = dx > 0 ? 1 : -1;
}

function stepUnit(b: Battle, u: BattleUnit, front: number[], dt: number): void {
  u.sinceAct += dt;
  u.sinceHurt += dt;
  u.cooldown -= dt;
  const s = b.squads[u.squad];
  const weather = WEATHERS[b.setup.weather];
  const form = FORMATIONS[b.formations[u.side]];
  const charging = skillOn(s, 'cavalryCharge');
  const speed = u.speed * weather.speed * (b.setup.weather === 'snow' && u.cls === 'cavalry' ? 0.8 : 1) * (1 + form.speed) * (charging ? 2 : 1);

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
  const reach = ranged ? u.range * weather.range * (u.onWall ? 1.25 : 1) : u.range;

  if (e && gap(u, e) <= reach && !(ranged && gap(u, e) < 26 && u.cooldown > 0 && !u.onWall)) {
    u.state = 'fight';
    u.face = e.x >= u.x ? 1 : -1;
    if (u.cooldown <= 0) strike(b, u, e, s);
    return;
  }
  u.state = 'march';
  const holding = u.side === 0 ? b.stance === 'hold' : b.gate !== null && b.gate.hp > 0;
  if (holding && !(e && gap(u, e) < 80)) {
    if (Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 5) moveTo(b, u, u.homeX, u.homeY, speed, dt);
    else u.face = u.side === 0 ? 1 : -1;
    return;
  }
  if (u.onWall) return;

  const ahead = u.side === 0 ? 1 : -1;
  if (s.flanking !== 0 && !(b.gate && b.gate.hp > 0)) {
    const past = (front[1 - u.side] - u.x) * ahead < -24;
    if (past) s.flanking = 0;
    else if (!(e && gap(u, e) < 30)) {
      const lane = s.flanking < 0 ? 8 + (u.id % 3) * 9 : FIELD_D - 8 - (u.id % 3) * 9;
      const inLane = Math.abs(u.y - lane) < 26;
      moveTo(b, u, inLane ? front[1 - u.side] + ahead * 60 : u.x + ahead * 24, lane, speed, dt);
      return;
    }
  }
  if (e) return moveTo(b, u, e.x, e.y, speed, dt);
  if (b.gate && b.gate.hp > 0 && u.side === 0) {
    // Nobody in reach but the gate itself: break it down.
    const spotY = GATE_Y + (((u.id * 7) % 11) - 5) * 5.4;
    if (ranged ? b.gate.x - u.x > u.range * 0.7 : b.gate.x - u.x > 26 || Math.abs(u.y - spotY) > 12) moveTo(b, u, b.gate.x - (ranged ? u.range * 0.6 : 18), spotY, speed, dt);
    else {
      u.state = 'fight';
      u.face = 1;
      if (u.cooldown <= 0) {
        u.cooldown = u.reload;
        u.sinceAct = 0;
        b.gate.hp -= u.attack * b.setup.siege * (ranged ? 0.35 : 0.8) * randRange(b, 0.8, 1.2);
        if (u.cls === 'gunner') puff(b, u);
        b.events.push({ kind: u.cls === 'gunner' ? 'volley' : 'gate', x: b.gate.x, y: spotY });
        if (b.gate.hp <= 0) {
          b.gate.hp = 0;
          for (const f of b.squads) if (f.side === 1) f.morale -= 15;
          for (const w of b.units) if (w.onWall) w.onWall = false;
          b.events.push({ kind: 'text', text: 'The gate is down!', side: 0 }, { kind: 'horn', x: 0, y: 0 });
        }
      }
    }
    return;
  }
  moveTo(b, u, u.homeX, u.homeY, speed, dt);
}

const puff = (b: Battle, u: BattleUnit): void => {
  b.smoke.push({ x: u.x + u.face * 26, y: u.y, r: 9, age: 0, life: 5 });
  if (b.smoke.length > 90) b.smoke.shift();
};

function strike(b: Battle, u: BattleUnit, e: BattleUnit, s: BattleSquad): void {
  const form = FORMATIONS[b.formations[u.side]];
  const edge = form.beats === b.formations[1 - u.side] ? 1 + FORMATION_EDGE : 1;
  const weather = WEATHERS[b.setup.weather];
  u.cooldown = u.reload * randRange(b, 0.9, 1.1);
  u.sinceAct = 0;
  let hit = u.attack * (UNITS[u.cls].beats[e.cls] ?? 1) * edge * randRange(b, 0.85, 1.15);
  if (e.cls === 'cavalry') hit *= 1 + u.antiCavalry;
  if (b.setup.weather === 'fog' && u.cls === 'ninja') hit *= 1.25;

  if (isRanged(u.cls)) {
    const gun = u.cls === 'gunner';
    hit *= (1 + form.ranged) * (gun ? weather.gun : weather.bow);
    const d = gap(u, e);
    let aim = gun ? 0.86 : 0.78;
    // Powder smoke hangs in front of the guns and spoils everyone's aim.
    if (b.smoke.some((p) => Math.abs(p.y - (u.y + e.y) / 2) < p.r + 8 && (p.x - u.x) * u.face > 34 && (e.x - p.x) * u.face > 0)) aim -= 0.22;
    if (b.formations[e.side] === 'looseLeaves') aim -= 0.14;
    if (e.onWall) aim -= 0.2;
    const lands = rand(b) < aim;
    b.shots.push({
      kind: gun ? 'ball' : 'arrow', side: u.side, fromX: u.x + u.face * 14, fromY: u.y, toX: lands ? e.x : e.x + randRange(b, -26, 26), toY: lands ? e.y : e.y + randRange(b, -18, 18),
      t: 0, life: d / (gun ? 900 : 300), damage: lands ? hit : 0, target: e.id,
    });
    if (gun) puff(b, u);
    b.events.push({ kind: gun ? 'volley' : 'shot', x: u.x, y: u.y });
    return;
  }
  hit *= 1 + form.attack;
  if (u.charged) {
    u.charged = false;
    hit *= 3;
    b.squads[e.squad].morale -= 6;
    b.events.push({ kind: 'hoof', x: u.x, y: u.y });
  }
  hurt(b, e, hit, u);
  b.events.push({ kind: 'clash', x: (u.x + e.x) / 2, y: (u.y + e.y) / 2 });
  s.morale = Math.min(110, s.morale + 0.1);
}

function hurt(b: Battle, e: BattleUnit, raw: number, by: BattleUnit | null): void {
  if (!active(e) && e.state !== 'rout') return;
  const s = b.squads[e.squad];
  const form = FORMATIONS[b.formations[e.side]];
  let hit = raw * PACE * (22 / (22 + e.defence)) * (1 - form.defence);
  const walled = skillOn(s, 'shieldWall');
  if (walled) hit *= 0.35;
  if (e.onWall) hit *= 0.6;
  if (by && !walled && (by.x - e.x) * e.face < -2) {
    hit *= form.flankRisk;
    s.morale -= 14 / s.size;
  }
  e.hp -= Math.max(1, hit);
  e.sinceHurt = 0;
  if (e.hp > 0) return;
  e.state = 'dead';
  e.sinceAct = 0;
  s.alive--;
  s.morale -= (e.hero ? 26 : 0) + 52 / s.size;
  if (by) b.squads[by.squad].morale = Math.min(115, b.squads[by.squad].morale + 2.5);
  b.events.push({ kind: 'fall', x: e.x, y: e.y });
  if (e.hero) b.events.push({ kind: 'text', text: `${s.name} is down!`, side: e.side });
  if (s.alive > 0 && s.morale < ROUT_AT && !s.routed) {
    s.routed = true;
    for (const u of b.units) if (u.squad === s.id && active(u)) u.state = 'rout';
    for (const f of b.squads) if (f.side === s.side && f.id !== s.id) f.morale -= 7;
    b.events.push({ kind: 'text', text: `${s.name}’s squad breaks!`, side: s.side });
  }
}

function leave(b: Battle, u: BattleUnit): void {
  u.state = 'gone';
  b.squads[u.squad].alive--;
}

/** Nudge friends apart so ranks stay readable. */
function separate(b: Battle): void {
  const list = b.units.filter((u) => active(u) && !u.onWall);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const c = list[j];
      const need = a.side === c.side ? 12 : 17;
      const dx = c.x - a.x;
      if (dx > need || dx < -need) continue;
      const dy = (c.y - a.y) * 1.5;
      const d2 = dx * dx + dy * dy;
      if (d2 >= need * need) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (need - d) * 0.18;
      const px = d2 ? (dx / d) * push : (a.id % 2 ? push : -push);
      const py = (dy / d) * push * 0.7;
      a.x -= px;
      a.y = Math.max(3, Math.min(FIELD_D - 3, a.y - py));
      c.x += px;
      c.y = Math.max(3, Math.min(FIELD_D - 3, c.y + py));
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
    if (e && active(e) && Math.hypot(e.x - p.toX, e.y - p.toY) < 24) {
      hurt(b, e, p.damage, null);
      if (p.kind === 'ball') b.squads[e.squad].morale -= 1.6;
      e.sinceHurt = 0;
    }
  }
  b.shots = b.shots.filter((p) => p.t < p.life);
}

// ---------------------------------------------------------------- skills

function wantsSkill(b: Battle, s: BattleSquad): boolean {
  const hero = b.units.find((u) => u.squad === s.id && active(u));
  if (!hero) return false;
  const near = (r: number): boolean => b.units.some((e) => e.side !== s.side && active(e) && gap(hero, e) < r);
  switch (s.skill) {
    case 'rallyCry': return b.squads.some((f) => f.side === s.side && f.alive > 0 && f.morale < 55);
    case 'shieldWall': return near(60);
    case 'cavalryCharge': return near(190) && !(b.gate && b.gate.hp > 0);
    case 'arrowStorm': case 'thunderVolley': return near(UNITS[s.cls].range * WEATHERS[b.setup.weather].range);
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
    const hero = b.units.find((u) => u.squad === s.id && active(u));
    if (!hero) return;
    const foes = b.units.filter((e) => e.side !== s.side && active(e) && gap(hero, e) < 260);
    if (!foes.length) return;
    for (let i = 0; i < 4; i++) {
      const e = foes[Math.floor(rand(b) * Math.min(foes.length, 12))];
      b.shots.push({
        kind: 'star', side: s.side, fromX: e.x - hero.face * randRange(b, 50, 110), fromY: e.y, toX: e.x, toY: e.y, t: 0, life: randRange(b, 0.22, 0.42),
        damage: (7 + s.level * 0.9) * s.skillPower, target: e.id,
      });
    }
    b.events.push({ kind: 'shot', x: hero.x, y: hero.y });
  }
}
