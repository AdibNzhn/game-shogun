/**
 * What people carry and wear, one picture for each piece of gear. A weapon is painted along a line from the hand,
 * so the same drawing serves the village, the battlefield and the lists; `k` is how much larger it is there.
 */
import type { UnitClass } from '../game/types';
import { grain, hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import type { Drawn } from './proceduralBuildings';

const INK: RGB = hex('#2c1f1f');
const STEEL = hex('#dbe3ea');
const IRON = hex('#a3acb5');
const GOLD = hex('#e6b93f');
const BRASS = hex('#cf9a36');
const WOOD = hex('#94683c');
const BLACK = hex('#3a3342');
const RED = hex('#c23b32');
const CANE = hex('#cfa562');
const BONE = hex('#f4f1e6');
const STRING = hex('#f0e6cf');

/** Copy one picture onto another. */
export function paste(to: Pixels, from: Pixels, dx: number, dy: number): void {
  for (let y = 0; y < from.h; y++) for (let x = 0; x < from.w; x++) {
    const i = (y * from.w + x) * 4;
    if (from.data[i + 3]) to.set(x + dx, y + dy, [from.data[i], from.data[i + 1], from.data[i + 2]], from.data[i + 3]);
  }
}

/** Paint something with a dark edge round the outside, so that thin things keep their colour. */
export function edged(px: Pixels, paint: (on: Pixels) => void): void {
  const own = new Pixels(px.w, px.h);
  paint(own);
  for (let y = 0; y < own.h; y++) for (let x = 0; x < own.w; x++) {
    if (own.alpha(x, y)) continue;
    if (own.alpha(x - 1, y) || own.alpha(x + 1, y) || own.alpha(x, y - 1) || own.alpha(x, y + 1)) px.set(x, y, INK);
  }
  paste(px, own, 0, 0);
}

/** A brush that works along a weapon: `a` runs from the hand to the tip, `p` across it, towards the edge. */
class Brush {
  constructor(private readonly px: Pixels, private readonly x: number, private readonly y: number, private readonly ux: number, private readonly uy: number, readonly k: number) {}
  private at(a: number, p: number): [number, number] {
    return [this.x + (this.ux * a - this.uy * p) * this.k, this.y + (this.uy * a + this.ux * p) * this.k];
  }
  line(a0: number, a1: number, c: RGB, p0 = 0, p1 = p0, wide = 1): void {
    this.px.line(...this.at(a0, p0), ...this.at(a1, p1), c, Math.max(1, Math.round(wide * this.k)));
  }
  dot(a: number, p: number, c: RGB, wide = 1): void {
    const w = Math.max(1, Math.round(wide * this.k));
    const [x, y] = this.at(a, p);
    this.px.rect(Math.round(x), Math.round(y), w, w, c);
  }
  /** A blade whose back is straight or bent by `bend`, as wide at each point as `wide` says. */
  blade(from: number, to: number, wide: (t: number) => number, c: RGB, edge: RGB, bend: (t: number) => number = () => 0): void {
    const n = Math.ceil((to - from) * this.k * 1.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = from + (to - from) * t;
      const w = wide(t);
      for (let p = 0; p <= w; p += 0.5) this.dot(a, bend(t) + p - w / 2, p > w - 0.8 ? edge : c, 0.6);
    }
  }
  bow(reach: number, deep: number, c: RGB, wrap: RGB, every: number, low = reach): void {
    for (let a = -low; a <= reach; a += 0.5) {
      const t = a > 0 ? a / reach : a / low;
      this.dot(a, deep * (1 - t * t), Math.abs(Math.round(a)) % every === 0 ? wrap : c);
    }
    this.line(-low, reach, STRING, 0);
  }
}

const PAINT: Record<string, (b: Brush) => void> = {
  bambooSpear: (b) => {
    b.line(-11, 18, hex('#a9bb52'));
    for (let a = -9; a < 18; a += 5) b.dot(a, 0, hex('#66752c'));
    b.line(17, 20, hex('#f0f4c4'));
  },
  ashSpear: (b) => {
    b.line(-12, 18, WOOD);
    b.dot(17, 0, BLACK);
    b.blade(18, 25, (t) => 2 - t * 1.6, IRON, STEEL);
  },
  lembingBayu: (b) => {
    b.line(-12, 19, hex('#6e452b'));
    b.line(16, 17, RED, -1.5, 1.5);
    b.line(17, 13, RED, 1, 2.5);
    b.line(17, 13, RED, -1, -2);
    b.blade(19, 28, (t) => 3.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), IRON, hex('#ffffff'));
  },
  tombak: (b) => {
    b.line(-12, 20, BLACK);
    for (let a = -8; a < 20; a += 6) b.dot(a, 0, GOLD);
    for (let i = 0; i < 8; i++) b.line(18 - i * 0.2, 12 + i * 0.6, i > 6 ? RED : hex('#f2cb3d'), -1 - i, -1 - i);
    b.blade(20, 28, (t) => 1.8 - t * 1.5, STEEL, hex('#ffffff'));
  },
  glaive: (b) => {
    b.line(-12, 13, hex('#b23a30'));
    b.line(12, 13, GOLD, -1, 1);
    b.blade(14, 25, (t) => 3 - t * 2.2, hex('#7fb7cc'), hex('#f1fbff'), (t) => -t * t * 3.5);
  },
  shortBow: (b) => b.bow(8, 4, hex('#a87442'), hex('#6b4526'), 7),
  longBow: (b) => b.bow(17, 5, BLACK, hex('#d8483a'), 5, 11),
  galeBow: (b) => {
    b.bow(13, 5, hex('#d9eef8'), hex('#4f9ad8'), 6);
    b.line(10, 13, hex('#4f9ad8'), 2.5, 0);
    b.line(-10, -13, hex('#4f9ad8'), 2.5, 0);
    for (const [a, p] of [[7, 7], [0, 8], [-6, 7]]) b.line(a, a + 1, hex('#bfe4f5'), p, p + 1.5);
  },
  busurRimba: (b) => {
    b.bow(12, 6.5, hex('#6f8a3c'), hex('#4c5f2a'), 4);
    for (const [a, p] of [[9, 4.4], [4, 7.4], [-5, 6.8], [-10, 3.6]]) b.dot(a, p, hex('#a7d957'), 1.4);
  },
  ironSword: (b) => {
    b.line(-4, 0, hex('#7a4f2e'));
    b.line(0, 0, BLACK, -1.5, 1.5);
    b.blade(1, 13, (t) => 1.2 - t * 0.6, IRON, hex('#c9d1d8'));
  },
  foldedKatana: (b) => {
    b.line(-5, 0, hex('#3f5fa8'));
    b.dot(-2, 0, STRING);
    b.line(0, 0, GOLD, -1.5, 1.5);
    b.blade(1, 17, (t) => 1.4 - t * 0.5, STEEL, hex('#ffffff'), (t) => -t * t * 2.4);
  },
  moonCleaver: (b) => {
    b.line(-6, 0, hex('#6a4f9c'));
    b.dot(-6, 0, GOLD, 1.5);
    b.line(0, 0, GOLD, -2.5, 2.5);
    b.blade(1, 18, (t) => 1.5 + 5 * Math.sin(Math.PI * t) * (0.5 + t * 0.6), hex('#8fa6ee'), hex('#f3f7ff'), (t) => 2.4 * Math.sin(Math.PI * t) - t * 2);
  },
  keris: (b) => kerisOf(b, 12, STEEL, hex('#ffffff'), WOOD),
  kerisPurnama: (b) => {
    kerisOf(b, 16, hex('#f6c94a'), hex('#fff6cf'), GOLD);
    b.dot(-4, 1, RED, 1.4);
    for (const [a, p] of [[5, 4], [11, -4], [17, 2]]) b.dot(a, p, hex('#fffbe0'), 0.6);
  },
  parangIlang: (b) => {
    b.line(-4, 0, BONE);
    b.line(-5, -8, hex('#2b2430'), 1, 3);
    b.line(-5, -8, RED, 0, 1);
    b.line(0, 0, BRASS, -1, 1);
    b.blade(1, 15, (t) => 1 + t * 3 - (t > 0.85 ? (t - 0.85) * 18 : 0), IRON, hex('#ffffff'), (t) => t * 1.2);
  },
  barong: (b) => {
    b.line(-4, 0, hex('#5a3524'));
    b.dot(-5, -1, hex('#5a3524'), 2);
    b.dot(0, 0, STEEL, 1.4);
    b.blade(1, 12, (t) => 5 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), IRON, hex('#ffffff'));
  },
  throwingStars: (b) => {
    for (const [a, p] of [[3, 0], [9, -3]]) {
      b.line(a - 2.5, a + 2.5, STEEL, p);
      b.line(a, a, STEEL, p - 2.5, p + 2.5);
      b.dot(a, p, BLACK);
    }
  },
  twinFangs: (b) => {
    for (const p of [-2, 2.5]) {
      b.line(-3, 0, RED, p);
      b.blade(1, 9, (t) => 1.6 - t * 1.2, hex('#565068'), hex('#cfd3e6'), () => p);
    }
  },
  sumpit: (b) => {
    b.line(-8, 21, CANE);
    for (let a = -6; a < 20; a += 6) b.dot(a, 0, hex('#7d5230'));
    b.line(20, 21, hex('#7d5230'), -0.5, 0.8);
    b.line(-9, -5, STEEL, 1.5);
  },
  kerambit: (b) => {
    b.line(-3, 0, hex('#8a3f2c'));
    b.line(-4, -4, STEEL, -1, 1);
    b.line(1, 4, STEEL, 0, 1, 1.5);
    b.line(4, 6, hex('#ffffff'), 1, 4, 1.2);
    b.dot(6, 5.5, hex('#ffffff'));
  },
  matchlock: (b) => {
    b.line(-5, 9, hex('#8a5a34'), 0.6, 0.6, 1.5);
    b.line(2, 18, hex('#6b6878'), -0.6);
    b.dot(3, -1.4, BRASS);
  },
  dragonGun: (b) => {
    b.line(-5, 8, hex('#7a2c26'), 0.8, 0.8, 1.5);
    b.line(2, 20, hex('#c9803c'), -0.6, -0.6, 1.5);
    for (const a of [7, 13]) b.line(a, a, GOLD, -1.2, 1);
    b.line(20, 20, hex('#ffb040'), -2, 1.6);
    b.dot(21, -0.4, hex('#ff6a2a'), 1.5);
  },
  istinggar: (b) => {
    b.line(-4, 9, hex('#8a5a34'), 0.6, 0.6, 1.4);
    b.line(-5, -4, hex('#8a5a34'), 2.6, 0.6, 1.4);
    b.line(2, 23, STEEL, -0.6);
    for (const a of [8, 14, 20]) b.line(a, a, GOLD, -1, 0.8);
  },
  pemuras: (b) => {
    b.line(-5, 5, hex('#8a5a34'), 0.6, 0.6, 1.6);
    b.line(3, 12, hex('#e2ae3c'), -0.4, -0.4, 2);
    for (let i = 0; i < 4; i++) b.line(12 + i, 12 + i, i === 3 ? hex('#fff0b0') : hex('#e2ae3c'), -1.2 - i * 0.7, 1.2 + i * 0.7);
  },
};

function kerisOf(b: Brush, long: number, c: RGB, edge: RGB, hilt: RGB): void {
  b.line(-3, 0, hilt);
  b.line(-4, -4, hilt, 0, 1.5);
  b.line(0, 0, GOLD, -2, 2);
  b.blade(1, long, (t) => 1.7 - t * 1.1, c, edge, (t) => Math.sin(t * long * 1.05) * 1.1);
}

export const hasPicture = (weapon: string): boolean => weapon in PAINT;

/** Hold a weapon at x, y, pointing along dx, dy. */
export function paintWeapon(px: Pixels, weapon: string, x: number, y: number, dx: number, dy: number, k = 1): void {
  const n = Math.hypot(dx, dy) || 1;
  edged(px, (on) => PAINT[weapon]?.(new Brush(on, x, y, dx / n, dy / n, k)));
}

/** Which way each kind of weapon points when its owner simply walks about. */
export const CARRY: Record<UnitClass, [number, number]> = {
  militia: [0.1, -1], samurai: [0.5, -0.87], archer: [0, -1], gunner: [0.36, -0.93], ninja: [0.8, -0.6], cavalry: [0.5, -0.87], beast: [0, -1],
};

// ---------------------------------------------------------------- armour

/** Armour over a body whose shoulders are at y. Drawn before the outline, as part of the person. */
export function paintArmour(px: Pixels, id: string, x: number, y: number, w: number, h: number): void {
  const big = h > 14;
  const lit = (i: number): number => (i < w * 0.3 ? 1.2 : i > w * 0.72 ? 0.74 : 1);
  const fill = (from: number, to: number, paint: (i: number, j: number) => RGB): void => {
    for (let j = from; j < to; j++) for (let i = 0; i < w; i++) px.set(x + i, y + j, paint(i, j));
  };
  /** Plates that hang from the shoulders. */
  const shoulders = (deep: number, wide: number, paint: (j: number) => RGB): void => {
    for (let j = 0; j < deep; j++) {
      px.rect(x - 2, y + j, wide, 1, shade(paint(j), 1.15));
      px.rect(x + w + 2 - wide, y + j, wide, 1, shade(paint(j), 0.8));
    }
  };
  switch (id) {
    case 'strawCoat': {
      const straw = [hex('#e0c274'), hex('#c4a251'), hex('#9b7d3a')];
      for (let i = -2; i < w + 2; i++) {
        const drop = Math.round(h * 0.78 + grain(i, 3) * 4 - (i < 0 || i >= w ? 3 : 0));
        for (let j = i < 0 || i >= w ? 2 : 0; j < drop; j++) px.set(x + i, y + j, shade(straw[Math.floor(grain(i, j >> 2) * 3)], j % 5 === 4 ? 0.72 : lit(i)));
      }
      break;
    }
    case 'paddedVest':
      fill(0, Math.round(h * 0.74), (i, j) => shade(hex('#5f8fc0'), ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0 ? 0.68 : 1.08) * lit(i)));
      px.rect(x, y + Math.round(h * 0.74) - 1, w, 1, hex('#efe6d0'));
      px.line(x + Math.round(w * 0.55), y, x + Math.round(w * 0.55), y + Math.round(h * 0.7), hex('#efe6d0'));
      break;
    case 'ironCuirass': {
      const c = hex('#98a4b0');
      const waist = Math.round(h * 0.52);
      fill(0, waist, (i) => shade(c, i === Math.round(w * 0.35) ? 1.5 : lit(i)));
      px.rect(x, y, w, 1, shade(c, 0.6));
      px.rect(x + 1, y + 2, 1, 1, shade(c, 0.5));
      px.rect(x + w - 2, y + 2, 1, 1, shade(c, 0.5));
      px.rect(x, y + waist, w, 1, hex('#6b4526'));
      for (let i = 0; i < w; i++) if (i % (big ? 5 : 4) !== (big ? 4 : 3)) px.rect(x + i, y + waist + 1, 1, Math.round(h * 0.3), shade(c, 0.78 * lit(i)));
      break;
    }
    case 'lacedArmour': {
      const c = hex('#b5342c');
      const row = (j: number): RGB => (j % 3 === 2 ? hex('#5a1d1c') : c);
      fill(0, Math.round(h * 0.86), (i, j) => (j === Math.round(h * 0.5) ? hex('#f0e2bd') : j % 3 === 1 && i % 3 === 1 ? hex('#f0b48a') : shade(row(j), lit(i))));
      shoulders(Math.round(h * 0.5), big ? 5 : 3, row);
      break;
    }
    case 'shadowGarb': {
      const c = hex('#3d3658');
      fill(0, h, (i) => shade(c, lit(i)));
      px.line(x, y + 1, x + w - 1, y + Math.round(h * 0.5), hex('#8d78cf'), big ? 2 : 1);
      px.rect(x, y + Math.round(h * 0.5), w, big ? 2 : 1, hex('#8d78cf'));
      break;
    }
    case 'stormPlate': {
      const row = (j: number): RGB => (j % 3 === 2 ? hex('#27325c') : hex('#e2b03a'));
      fill(0, Math.round(h * 0.9), (i, j) => shade(row(j), lit(i)));
      px.rect(x, y + Math.round(h * 0.5), w, big ? 2 : 1, hex('#27325c'));
      shoulders(Math.round(h * 0.56), big ? 6 : 4, row);
      px.rect(x + Math.round(w * 0.45), y + 2, big ? 3 : 2, big ? 3 : 2, hex('#7fd0f0'));
      break;
    }
    case 'bajuLamina': {
      const c = hex('#d8a43c');
      fill(0, Math.round(h * 0.82), (i, j) => ((j % 3 === 2) || (i + (Math.floor(j / 3) % 2) * 2) % 4 === 3 ? hex('#6d4a1c') : shade(j % 3 === 0 ? hex('#f3d27a') : c, lit(i))));
      px.rect(x, y + Math.round(h * 0.82), w, 1, hex('#a8322c'));
      break;
    }
  }
}

/** Armour that comes with something for the head. */
export const HELMETS: readonly string[] = ['lacedArmour', 'stormPlate', 'shadowGarb'];

/** Over a head whose crown is at x, y and which is nine pixels wide. Horns are left for `paintHorns`. */
export function paintHelmet(px: Pixels, id: string, x: number, y: number): void {
  if (id === 'shadowGarb') {
    const c = hex('#3d3658');
    px.rect(x - 1, y - 1, 11, 5, c);
    px.rect(x - 1, y + 3, 4, 7, shade(c, 0.8));
    px.rect(x + 3, y + 6, 7, 3, shade(c, 0.85));
    return;
  }
  const storm = id === 'stormPlate';
  const c = storm ? hex('#d9a436') : hex('#b5342c');
  const dark = storm ? hex('#27325c') : hex('#5a1d1c');
  px.rect(x + 1, y - 3, 7, 1, shade(c, 1.25));
  px.rect(x, y - 2, 9, 2, shade(c, 1.1));
  px.rect(x - 1, y, 11, 3, c);
  px.rect(x - 1, y + 2, 12, 1, dark);
  px.rect(x - 2, y + 3, 4, 2, c);
  px.rect(x - 3, y + 5, 4, 2, dark);
  px.rect(x - 3, y + 7, 4, 1, c);
  if (storm) px.rect(x + 5, y + 6, 5, 3, dark);
}

export function paintHorns(px: Pixels, id: string, x: number, y: number): void {
  if (id === 'stormPlate') edged(px, (on) => {
    on.line(x + 1, y - 2, x - 3, y - 6, hex('#ffe08a'), 2);
    on.line(x - 3, y - 7, x - 2, y - 10, hex('#fff6cf'));
    on.line(x + 7, y - 2, x + 11, y - 6, hex('#ffe08a'), 2);
    on.line(x + 12, y - 7, x + 11, y - 10, hex('#fff6cf'));
  });
  else if (id === 'lacedArmour') edged(px, (on) => {
    on.line(x + 5, y - 1, x + 3, y - 5, GOLD);
    on.line(x + 7, y - 1, x + 9, y - 5, GOLD);
  });
}

// ---------------------------------------------------------------- on their own

export function drawWeapon(id: string): Drawn {
  const px = new Pixels(104, 104);
  paintWeapon(px, id, 38, 66, 1, -1, 2);
  return { px, ax: 52, ay: 103 };
}

export function drawArmour(id: string): Drawn {
  const px = new Pixels(30, 40);
  const worn = HELMETS.includes(id);
  if (worn) {
    px.rect(10, 11, 8, 9, INK);
    paintHelmet(px, id, 10, 11);
  }
  paintArmour(px, id, 8, 21, 13, 18);
  px.outline(INK, 0.72);
  if (worn) paintHorns(px, id, 10, 11);
  return { px, ax: 15, ay: 39 };
}
