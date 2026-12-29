/**
 * Side-view battle picture: a painted backdrop, then everyone on the field sorted by depth.
 *
 * Field positions run 0..768 across and 0..200 deep. Depth is drawn obliquely, so a wall
 * that runs from the back of the field to the front shows its face.
 */
import { FIELD_D, FIELD_W, GATE_HALF, GATE_Y } from '../game/battleSim';
import { SKILLS } from '../game/data';
import { hash2 } from '../game/rng';
import type { Battle, BattleEvent, BattleUnit, SeasonId } from '../game/types';
import { grain, hex, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import type { Sprite, SpriteAtlas } from './spriteAtlas';

const SHEAR = 0.4;
const SPAN = FIELD_W + 100;
const HORIZON = 150;
const WALL_H = 54;
const SLICE = 16;

interface Spark { x: number; y: number; born: number; kind: 'clash' | 'gate' | 'star' }
interface Banner { text: string; colour: string; born: number; big: boolean }

const sheer = (x: number, y: number): number => x + 50 + (GATE_Y - y) * SHEAR;

const GRASS: Record<SeasonId, RGB> = { spring: hex('#86b04e'), summer: hex('#6f9c42'), autumn: hex('#a8924a'), winter: hex('#e3ebf0') };
const SKY: Record<string, [RGB, RGB]> = {
  clear: [hex('#5f9fcf'), hex('#f3dfb9')], rain: [hex('#5d6d7d'), hex('#a9b4b5')], fog: [hex('#a7b3b5'), hex('#d5dad3')],
  snow: [hex('#8ba0b4'), hex('#dfe7ec')], wind: [hex('#6a9cc0'), hex('#ecd3a4')],
};

export class BattleRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private sky: HTMLCanvasElement | null = null;
  private field: HTMLCanvasElement | null = null;
  private backdropFor = '';
  private readonly walls = new Map<string, HTMLCanvasElement>();
  private readonly died = new Map<number, number>();
  private sparks: Spark[] = [];
  private banners: Banner[] = [];
  private before = new Float32Array(0);
  private blend = 1;
  private camera = 0;
  private shake = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(readonly canvas: HTMLCanvasElement, private readonly atlas: SpriteAtlas) {
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
  }

  /** Remember where everyone stands, so frames between steps can be drawn smoothly. */
  capture(b: Battle): void {
    if (this.before.length < b.units.length * 2) this.before = new Float32Array(b.units.length * 2 + 64).fill(-999);
    for (const u of b.units) {
      this.before[u.id * 2] = u.x;
      this.before[u.id * 2 + 1] = u.y;
    }
  }

  private eased(u: BattleUnit): { x: number; y: number } {
    const x = this.before[u.id * 2], y = this.before[u.id * 2 + 1];
    if (x === undefined || Math.abs(x - u.x) + Math.abs(y - u.y) > 24) return u;
    return { x: x + (u.x - x) * this.blend, y: y + (u.y - y) * this.blend };
  }

  /** Call when a new battle begins. */
  reset(): void {
    this.before = new Float32Array(0);
    this.died.clear();
    this.sparks = [];
    this.banners = [];
    this.camera = 0;
    this.shake = 0;
  }

  note(b: Battle, events: BattleEvent[], now: number): void {
    for (const e of events) {
      if (e.kind === 'clash' || e.kind === 'gate') {
        if (this.sparks.length < 60) this.sparks.push({ x: e.x, y: e.y, born: now, kind: e.kind });
        if (e.kind === 'gate') this.shake = Math.max(this.shake, 1.5);
      } else if (e.kind === 'hoof') this.shake = 4;
      else if (e.kind === 'skill') {
        const s = b.squads[e.squad];
        this.banners.push({ text: `${s.name}: ${SKILLS[e.skill].name}`, colour: b.setup.colours[s.side], born: now, big: s.side === 0 });
      } else if (e.kind === 'text') this.banners.push({ text: e.text, colour: b.setup.colours[e.side], born: now, big: true });
    }
    if (this.banners.length > 4) this.banners.splice(0, this.banners.length - 4);
  }

  // -------------------------------------------------------------- backdrop

  private paintBackdrop(b: Battle, season: SeasonId): void {
    const key = `${b.setup.terrain}:${b.setup.weather}:${season}:${b.setup.walls}:${b.stage}`;
    if (key === this.backdropFor && this.sky && this.field) return;
    this.backdropFor = key;
    const weather = b.setup.weather;
    const terrain = b.setup.terrain;
    const grass = weather === 'snow' ? GRASS.winter : GRASS[season];
    const haze = SKY[weather][1];

    const sky = new Pixels(SPAN + 80, HORIZON + 30);
    for (let y = 0; y < sky.h; y++) for (let x = 0; x < sky.w; x++) {
      // Bands with a dithered edge, as the period cartridge would have it.
      const t = Math.min(1, y / HORIZON + (grain(x, y) - 0.5) * 0.09);
      sky.set(x, y, mix(SKY[weather][0], haze, Math.floor(t * 9) / 9));
    }
    if (weather === 'clear' || weather === 'wind') {
      sky.blob(700, 42, 17, 17, [hex('#fff3cf'), hex('#ffe3a0'), hex('#ffd67e')]);
      for (const [cx, cy, r] of [[120, 30, 34], [330, 52, 26], [540, 24, 40]] as const) for (let i = 0; i < 4; i++) sky.blob(cx + (i - 1.5) * r * 0.6, cy + (i % 2) * 3, r * 0.5, 7, [[255, 253, 244], [250, 240, 222], [238, 222, 200]]);
    }
    const ridge = (base: number, height: number, seed: number, step: number, c: RGB, peaks: boolean): void => {
      for (let x = 0; x < sky.w; x++) {
        const k = x / step, i = Math.floor(k), f = k - i;
        const lo = hash2(i, seed, 1), hi = hash2(i + 1, seed, 1);
        // Peaks climb straight to alternate points; hills roll between them.
        const at = (n: number, h: number): number => (peaks ? (n % 2 ? 0.55 + h * 0.45 : h * 0.3) : h);
        const s = peaks ? f : f * f * (3 - 2 * f);
        const top = base - (at(i, lo) * (1 - s) + at(i + 1, hi) * s) * height - hash2(Math.floor(x / 3), seed, 2) * (peaks ? 5 : 3);
        const sunny = at(i + 1, hi) < at(i, lo);
        const cap = 10 + hash2(Math.floor(x / 4), seed, 5) * 16;
        for (let y = Math.max(0, Math.floor(top)); y < sky.h; y++) {
          const face = shade(c, (peaks ? (sunny ? 1.1 : 0.84) : 1.05) - (y - top) * 0.0015);
          sky.set(x, y, peaks && top < base - height * 0.42 && y - top < cap ? (sunny ? [246, 249, 252] : [203, 215, 230]) : face);
        }
      }
    };
    const far = mix(hex('#6f86a8'), haze, 0.45);
    if (terrain === 'coast') {
      for (let y = HORIZON - 38; y < sky.h; y++) for (let x = 0; x < sky.w; x++) sky.set(x, y, grain(x >> 3, y) > 0.8 ? hex('#a8d0dc') : mix(hex('#4f91b0'), haze, 0.15));
      ridge(HORIZON - 34, 26, 4, 130, far, false);
    } else {
      ridge(HORIZON - 8, terrain === 'mountain' ? 104 : 72, 3, terrain === 'mountain' ? 58 : 74, far, terrain !== 'marsh');
      ridge(HORIZON, 48, 7, 90, mix(grass, hex('#4c6f6a'), 0.55), false);
    }
    if (b.setup.walls > 0) this.paintKeep(sky, 560, HORIZON - 26, b.setup.walls);
    this.sky = sky.toCanvas();
    const c = this.sky.getContext('2d') as CanvasRenderingContext2D;
    const kinds = terrain === 'forest' ? ['cedar', 'cedar', 'bamboo'] as const : terrain === 'mountain' ? ['cedar', 'pine'] as const : terrain === 'marsh' ? ['bamboo', 'maple'] as const : ['maple', 'cedar', 'sakura'] as const;
    const trees = terrain === 'forest' ? 60 : terrain === 'coast' ? 10 : 24;
    for (let i = 0; i < trees; i++) {
      const tree = this.atlas.tree(kinds[i % kinds.length], season, i % 3);
      const x = Math.round(hash2(i, 5, 2) * sky.w);
      if (b.setup.walls > 0 && x > 470 && x < 690) continue;
      c.drawImage(tree.image, x - tree.ax, HORIZON + 8 + Math.round(hash2(i, 6, 2) * 10) - tree.ay);
    }

    const field = new Pixels(SPAN + 80, 460);
    for (let y = 0; y < field.h; y++) for (let x = 0; x < field.w; x++) {
      const deep = Math.min(1, y / FIELD_D);
      const g = grain(x, y);
      const patch = hash2(Math.floor((x + y * 0.6) / 26), Math.floor(y / 9), 11);
      let col = shade(grass, 0.86 + deep * 0.12 + (patch - 0.5) * 0.09 + (g > 0.94 ? -0.12 : g < 0.05 ? 0.08 : 0));
      const track = Math.abs(y - GATE_Y - Math.sin(x / 90) * 6);
      if (track < 24 + g * 9) col = shade(mix(hex('#c49a63'), grass, weather === 'snow' ? 0.6 : 0.2), 0.9 + g * 0.12);
      if (terrain === 'marsh') {
        const pool = hash2(Math.floor(x / 60), Math.floor(y / 26), 21) > 0.72;
        const ex = (x % 60) / 30 - 1, ey = (y % 26) / 13 - 1;
        if (pool && track > 36 && ex * ex + ey * ey < 0.8) col = g > 0.9 ? hex('#b5d3d6') : hex('#5f8f97');
      }
      if (y < 8) col = mix(col, haze, (8 - y) / 22);
      field.set(x, y, col);
    }
    this.field = field.toCanvas();
  }

  /** A distant keep, one storey for each wall still to break. */
  private paintKeep(px: Pixels, cx: number, base: number, walls: number): void {
    const tiles = hex('#3c4a5e'), plaster = hex('#efe9da');
    for (let y = 0; y < 30; y++) px.rect(cx - 50 - Math.floor(y * 0.5), base - 4 + y, 100 + y, 1, shade(hex('#7f7a75'), 0.85 + grain(y, 3) * 0.25));
    let w = 78, y = base - 4;
    for (let i = 0; i < walls + 1; i++) {
      px.rect(cx - w / 2, y - 20, w, 20, plaster);
      for (let k = -2; k <= 2; k++) px.rect(cx + k * (w / 6) - 3, y - 14, 6, 7, hex('#4a3830'));
      for (let r = 0; r < 8; r++) px.rect(cx - w / 2 - 11 + r, y - 21 - r, w + 22 - r * 2, 1, shade(tiles, r % 3 === 0 ? 0.8 : 1.1));
      px.rect(cx - w / 2 - 12, y - 20, w + 24, 2, hex('#d9b45a'));
      y -= 26;
      w -= 18;
    }
    px.line(cx - w / 2 - 2, y - 4, cx, y - 12, tiles, 3);
    px.line(cx + w / 2 + 2, y - 4, cx, y - 12, tiles, 3);
  }

  /** One slab of wall, SLICE field units deep. */
  private wallSlice(kind: 'wall' | 'tower' | 'gate' | 'rubble', y0: number): HTMLCanvasElement {
    const key = `${kind}:${y0}`;
    const known = this.walls.get(key);
    if (known) return known;
    const tall = kind === 'tower' ? 84 : kind === 'gate' ? 46 : kind === 'rubble' ? 7 : WALL_H;
    const thick = kind === 'gate' ? 12 : kind === 'rubble' ? 26 : 28;
    const px = new Pixels(thick + 20, tall + SLICE + 14);
    for (let d = 0; d < SLICE; d++) {
      const y = y0 + d;
      const sx = Math.round((SLICE - d) * SHEAR) + 4;
      const foot = 12 + tall + d;
      for (let h = 0; h < tall; h++) for (let t = 0; t < thick; t++) {
        const side = t < 2;
        const front = d === SLICE - 1;
        const top = h === tall - 1;
        if (!side && !front && !top && kind !== 'rubble') continue;
        const along = side ? y * 1.5 : t;
        let c: RGB;
        if (kind === 'gate') c = h > tall - 7 ? hex('#3c4a5e') : (h % 13 === 6 && Math.floor(along) % 6 === 0) ? hex('#d9b45a') : shade(hex('#7a4f2e'), 0.8 + grain(Math.floor(along / 4), 4) * 0.4);
        else if (kind === 'rubble') {
          if (grain(t + y * 3, h) > 0.35) continue;
          c = shade(hex('#6e4a2f'), 0.7 + grain(t, y) * 0.5);
        } else if (h < 22) c = shade(hex('#8f8a84'), 0.74 + grain(Math.floor((along + (Math.floor(h / 6) % 2) * 5) / 9), Math.floor(h / 6)) * 0.42);
        else if (h > tall - 8) c = shade(hex('#3c4a5e'), h % 3 === 0 ? 0.8 : 1.15);
        else if (kind === 'tower' && h > 50 && h < 58) c = shade(hex('#3c4a5e'), 1);
        else c = Math.floor(along) % 24 < 4 && h > 31 && h < 40 ? hex('#3a2c28') : hex('#efe9da');
        px.set(sx + t, foot - h, shade(c, front && !side ? 0.82 : side ? 1 : 1.12));
      }
    }
    const canvas = px.toCanvas();
    this.walls.set(key, canvas);
    return canvas;
  }

  // -------------------------------------------------------------- the frame

  /** `clearBelow` is the height in CSS pixels covered by the order panel. */
  draw(b: Battle, season: SeasonId, now: number, dt: number, blend: number, clearBelow: number, clearAbove: number): void {
    this.blend = blend;
    const { canvas, ctx } = this;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(canvas.clientWidth * ratio)), ch = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    this.paintBackdrop(b, season);
    const room = Math.max(ratio * 200, ch - (clearBelow + clearAbove) * ratio);
    const scale = Math.max(Math.min(room / (FIELD_D + 95), cw / 400), cw / SPAN);
    const vw = cw / scale, vh = ch / scale;
    // Field depth 0 sits here; the strip below it ends above the order panel.
    const ground = Math.round(vh - (clearBelow * ratio) / scale - FIELD_D - 14);

    // Follow the middle of the fighting when the field is wider than the screen.
    let sum = 0, n = 0;
    for (const u of b.units) if (u.state === 'fight' || u.state === 'march') { sum += sheer(u.x, u.y) * (u.side === 0 ? 1.4 : 1); n += u.side === 0 ? 1.4 : 1; }
    const aim = Math.max(0, Math.min(SPAN - vw, (n ? sum / n : SPAN / 2) - vw / 2));
    this.camera = this.camera === 0 ? aim : this.camera + (aim - this.camera) * Math.min(1, dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 14);
    const jolt = this.calm.matches ? 0 : Math.sin(now / 18) * this.shake;
    const cam = Math.round((this.camera + jolt) * scale) / scale;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    const [skyTop] = SKY[b.setup.weather];
    ctx.fillStyle = `rgb(${skyTop.join(',')})`;
    ctx.fillRect(0, 0, vw + 1, vh + 1);
    ctx.drawImage(this.sky as HTMLCanvasElement, -Math.round(cam * 0.5) - 10, ground - HORIZON - 8);
    ctx.fillStyle = `rgb(${shade(b.setup.weather === 'snow' ? GRASS.winter : GRASS[season], 0.97).map(Math.round).join(',')})`;
    ctx.fillRect(0, ground + 440, vw + 1, vh);
    ctx.drawImage(this.field as HTMLCanvasElement, -Math.round(cam) - 40, ground - 10, SPAN + 80, 460);
    ctx.translate(-cam, ground);

    this.drawFallen(b, now);
    this.drawStanding(b, now);
    this.drawShots(b);
    this.drawSmoke(b);
    this.drawSparks(now);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawWeather(b, now, cw, ch, ratio);
    this.drawBanners(now, cw, ratio, clearAbove);
  }

  private put(sprite: Sprite, x: number, y: number, face: number, tilt = 0): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (face < 0) ctx.scale(-1, 1);
    if (tilt) ctx.rotate(tilt);
    ctx.drawImage(sprite.image, -sprite.ax, -sprite.ay);
    ctx.restore();
  }

  private spriteOf(b: Battle, u: BattleUnit, step: number): Sprite {
    const colour = b.setup.colours[u.side];
    // Generals are drawn from the full-size portraits, twice as tall as their men.
    return u.hero && b.squads[u.squad].boss ? this.atlas.portrait(u.cls, colour) : this.atlas.unit(u.cls, colour, step);
  }

  private drawFallen(b: Battle, now: number): void {
    const { ctx } = this;
    for (const u of b.units) {
      if (u.state !== 'dead') continue;
      const since = this.died.get(u.id);
      if (since === undefined) this.died.set(u.id, now);
      const t = (now - (since ?? now)) / 1000;
      if (t > 5) continue;
      ctx.globalAlpha = t > 3.5 ? (5 - t) / 1.5 : 1;
      this.put(this.spriteOf(b, u, 0), sheer(u.x, u.y), u.y, u.face, -Math.min(1, t * 4) * 1.45);
    }
    ctx.globalAlpha = 1;
  }

  private drawStanding(b: Battle, now: number): void {
    const { ctx } = this;
    const items: { y: number; draw: () => void }[] = [];
    if (b.gate) {
      const gate = b.gate;
      const share = gate.hp / gate.maxHp;
      for (let y0 = -8; y0 < FIELD_D + 40; y0 += SLICE) {
        const mid = y0 + SLICE / 2;
        const off = Math.abs(mid - GATE_Y);
        const kind = off < GATE_HALF - 6 ? (gate.hp > 0 ? 'gate' : 'rubble') : off < GATE_HALF + 12 ? 'tower' : 'wall';
        const tall = kind === 'tower' ? 84 : kind === 'gate' ? 46 : kind === 'rubble' ? 7 : WALL_H;
        const rattle = kind === 'gate' && this.shake > 0.5 ? Math.round(Math.sin(now / 20)) : 0;
        items.push({ y: y0 + SLICE, draw: () => ctx.drawImage(this.wallSlice(kind, y0), Math.round(sheer(gate.x, y0 + SLICE)) - 4 + rattle, y0 - tall - 12) });
      }
      if (gate.hp > 0) items.push({
        y: 400, draw: () => {
          const x = Math.round(sheer(gate.x, GATE_Y)) - 26;
          ctx.fillStyle = '#1f1826';
          ctx.fillRect(x, -10, 60, 7);
          ctx.fillStyle = share > 0.5 ? '#e3b43c' : '#d8552f';
          ctx.fillRect(x + 1, -9, Math.round(58 * share), 5);
        },
      });
    }
    for (const u of b.units) {
      if (u.state === 'dead' || u.state === 'gone') continue;
      items.push({ y: u.y + (u.onWall ? 14 : 0), draw: () => this.drawUnit(b, u, now) });
    }
    items.sort((p, q) => p.y - q.y);
    for (const i of items) i.draw();
  }

  private drawUnit(b: Battle, u: BattleUnit, now: number): void {
    const { ctx } = this;
    const s = b.squads[u.squad];
    const at = this.eased(u);
    const lift = u.onWall ? WALL_H + 2 : 0;
    const walking = u.state !== 'fight' && (Math.abs(u.x - u.homeX) + Math.abs(u.y - u.homeY) > 5 || u.state === 'rout');
    const step = walking ? Math.floor(now / 130 + u.id) % 2 : 0;
    const ranged = u.cls === 'archer' || u.cls === 'gunner';
    // Blades lunge into the blow; guns and bows kick back from it.
    const jab = u.sinceAct < 0.22 ? Math.sin((u.sinceAct / 0.22) * Math.PI) * (ranged ? -4 : 8) : 0;
    const x = sheer(at.x, at.y) + jab * u.face + (u.onWall ? 8 : 0);
    const y = at.y - lift - (step ? 2 : 0) * (u.cls === 'cavalry' ? 2 : 1);
    ctx.fillStyle = 'rgba(28,34,30,.28)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), at.y - lift, u.cls === 'cavalry' ? 19 : 10, u.cls === 'cavalry' ? 5 : 3.5, 0, 0, 7);
    ctx.fill();
    if (s.skillActive > 0 && (s.skill === 'shieldWall' || s.skill === 'cavalryCharge')) {
      ctx.strokeStyle = s.skill === 'shieldWall' ? '#8fd6ff' : '#ffb14a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (u.hero) this.drawFlag(x - u.face * (u.cls === 'cavalry' ? 16 : 9), y - (s.boss ? 40 : 14), b.setup.colours[u.side], s.boss, now + u.id * 90);
    const sprite = this.spriteOf(b, u, step);
    if (u.state === 'rout') ctx.globalAlpha = 0.75;
    this.put(sprite, x, y, u.face);
    if (u.sinceHurt < 0.1) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      this.put(sprite, x, y, u.face);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    if (u.hero) {
      const w = s.boss ? 46 : 26;
      const top = Math.round(y - sprite.h - 6);
      ctx.fillStyle = '#1f1826';
      ctx.fillRect(Math.round(x - w / 2), top, w, 4);
      ctx.fillStyle = u.side === 0 ? '#7ed067' : '#e2583e';
      ctx.fillRect(Math.round(x - w / 2) + 1, top + 1, Math.max(0, Math.round((w - 2) * (u.hp / u.maxHp))), 2);
    }
    if (u.cls === 'gunner' && u.sinceAct < 0.09) {
      ctx.fillStyle = '#fff0b0';
      ctx.fillRect(Math.round(x + u.face * 28) - 4, Math.round(y - 32), 8, 5);
      ctx.fillStyle = '#ff9b3c';
      ctx.fillRect(Math.round(x + u.face * 34) - 3, Math.round(y - 31), 6, 3);
    }
  }

  /** The tall narrow banner captains wear on their backs. */
  private drawFlag(x: number, y: number, colour: string, boss: boolean, now: number): void {
    const { ctx } = this;
    const h = boss ? 58 : 34;
    const w = boss ? 15 : 10;
    const px = Math.round(x), top = Math.round(y - h - 10);
    ctx.fillStyle = '#4b321f';
    ctx.fillRect(px, top - 2, 2, h + 14);
    for (let i = 0; i < h; i += 2) {
      const wave = Math.round(Math.sin(now / 160 + i / 7) * (i / h) * 2);
      ctx.fillStyle = colour;
      ctx.fillRect(px + 2 + wave, top + i, w, 2);
    }
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(px + 2 + Math.floor(w / 2) - 2, top + 7, 5, 5);
    if (boss) ctx.fillRect(px + 2 + Math.floor(w / 2) - 2, top + 17, 5, 14);
  }

  private drawShots(b: Battle): void {
    const { ctx } = this;
    for (const p of b.shots) {
      const t = p.t / p.life;
      const at = (k: number): [number, number] => {
        const fx = p.fromX + (p.toX - p.fromX) * k, fy = p.fromY + (p.toY - p.fromY) * k;
        const reach = Math.abs(p.toX - p.fromX);
        const up = p.kind === 'arrow' ? 26 + Math.sin(k * Math.PI) * reach * 0.24 : p.kind === 'star' ? 26 + (1 - k) * 90 : 26;
        return [sheer(fx, fy), fy - up];
      };
      const [x, y] = at(t);
      const [bx, by] = at(Math.max(0, t - (p.kind === 'ball' ? 0.18 : 0.05)));
      if (p.kind === 'star') {
        ctx.fillStyle = '#2b3140';
        ctx.fillRect(Math.round(x) - 4, Math.round(y), 9, 1);
        ctx.fillRect(Math.round(x), Math.round(y) - 4, 1, 9);
        ctx.fillStyle = '#dfe8f2';
        ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
        continue;
      }
      ctx.lineWidth = p.kind === 'ball' ? 1 : 2;
      ctx.strokeStyle = p.kind === 'ball' ? 'rgba(255,236,170,.9)' : '#4a2f1d';
      const len = Math.hypot(x - bx, y - by) || 1;
      const k = p.kind === 'ball' ? 1 : 13 / len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - (x - bx) * k, y - (y - by) * k);
      ctx.stroke();
      ctx.fillStyle = '#f2f6fa';
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 2);
    }
  }

  private drawSmoke(b: Battle): void {
    const { ctx } = this;
    for (const p of b.smoke) {
      const fade = 1 - p.age / p.life;
      const x = sheer(p.x, p.y);
      ctx.fillStyle = `rgba(236,234,226,${0.42 * fade})`;
      for (let i = 0; i < 3; i++) {
        const r = p.r * (0.55 + i * 0.16);
        const q = Math.round(r / 2) * 2;
        const cx = Math.round(x + (i - 1) * p.r * 0.7), cy = Math.round(p.y - 26 - p.age * 3 + (i % 2) * 4);
        ctx.fillRect(cx - q, cy - q / 2, q * 2, q);
        ctx.fillRect(cx - q / 2, cy - q, q, q * 2);
      }
    }
  }

  private drawSparks(now: number): void {
    const { ctx } = this;
    this.sparks = this.sparks.filter((s) => now - s.born < 200);
    for (const s of this.sparks) {
      const t = (now - s.born) / 200;
      const x = Math.round(sheer(s.x, s.y)), y = Math.round(s.y - 24);
      const r = 3 + t * 8;
      ctx.fillStyle = s.kind === 'gate' ? '#d9a35c' : t < 0.5 ? '#fffbe0' : '#ffc44d';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + s.x;
        ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2);
      }
    }
  }

  private drawWeather(b: Battle, now: number, W: number, H: number, k: number): void {
    const { ctx } = this;
    const w = b.setup.weather;
    if (w === 'fog') {
      ctx.fillStyle = 'rgba(214,222,222,.3)';
      ctx.fillRect(0, 0, W, H);
    }
    if (this.calm.matches || w === 'clear' || w === 'fog') return;
    const t = now / 1000;
    ctx.fillStyle = w === 'rain' ? 'rgba(210,228,240,.45)' : w === 'snow' ? '#ffffff' : 'rgba(240,226,180,.8)';
    for (let i = 0; i < (w === 'wind' ? 26 : 80); i++) {
      const px = hash2(i, 1, 8), py = hash2(i, 2, 8), s = 0.6 + hash2(i, 3, 8) * 0.8;
      const vx = w === 'wind' ? 330 : w === 'rain' ? -60 : 16;
      const vy = w === 'wind' ? 24 : w === 'rain' ? 820 : 62;
      const x = (((px * W + t * vx * s * k) % W) + W) % W, y = (py * H + t * vy * s * k) % H;
      if (w === 'rain') ctx.fillRect(x, y, k, 13 * k);
      else ctx.fillRect(x, y, (w === 'wind' ? 7 : 3) * k * s, (w === 'wind' ? 1.5 : 3) * k * s);
    }
  }

  private drawBanners(now: number, W: number, k: number, clearAbove: number): void {
    const { ctx } = this;
    this.banners = this.banners.filter((q) => now - q.born < 1900);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    this.banners.forEach((q, i) => {
      const t = (now - q.born) / 1900;
      const size = (q.big ? 20 : 16) * k;
      ctx.font = `600 ${size}px 'Pixelify Sans', 'DotGothic16', sans-serif`;
      const half = Math.min(W * 0.48, ctx.measureText(q.text).width / 2 + 18 * k);
      const y = (clearAbove + 24 + i * 36) * k;
      const enter = Math.min(1, t * 9);
      ctx.globalAlpha = t > 0.8 ? (1 - t) / 0.2 : 1;
      ctx.fillStyle = 'rgba(31,24,38,.88)';
      ctx.fillRect(W / 2 - half * enter, y - 15 * k, half * 2 * enter, 30 * k);
      ctx.fillStyle = q.colour;
      ctx.fillRect(W / 2 - half * enter, y - 15 * k, 5 * k, 30 * k);
      if (enter === 1) {
        ctx.fillStyle = '#fff6e0';
        ctx.fillText(q.text, W / 2 + 2 * k, y + k, half * 2 - 14 * k);
      }
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
  }
}
