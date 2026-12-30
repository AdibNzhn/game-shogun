/**
 * The people and country of Tanah Melayu, drawn in code: soldiers in baju, sampin and tanjak
 * with keris, lembing and istinggar, their war elephants, palms, a palace and a timber fort.
 * Soldiers share the canvas and footing of the island soldiers, so the battle treats both alike.
 */
import type { UnitClass } from '../game/types';
import type { Drawn } from './proceduralBuildings';
import { horse } from './proceduralFolk';
import { grain, hex, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';

const INK: RGB = hex('#2c1f1f');
const SKIN = hex('#bd8152');
const STEEL = hex('#d3dbe2');
const GOLD = hex('#e6b93f');
const BRASS = hex('#c8963a');
const WOOD = hex('#7d5230');
const RATTAN = hex('#c79c58');
/** Songket is wine red, whatever the house wears above it. */
const SONGKET = hex('#6e2138');

/** Cloth checked with gold thread. */
function songket(px: Pixels, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const thread = (i + j) % 4 === 0 && (i - j + 40) % 4 === 0;
    px.set(x + i, y + j, thread ? GOLD : shade(SONGKET, i < w * 0.3 ? 1.35 : i > w * 0.72 ? 0.7 : 1));
  }
  px.rect(x, y + h - 1, w, 1, GOLD);
}

export function cloth(px: Pixels, x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.set(x + i, y + j, shade(c, i < w * 0.3 ? 1.2 : i > w * 0.75 ? 0.72 : 1));
}

/** A keris: the blade ripples along its length. Drawn after the outline, which would swallow it. */
function keris(px: Pixels, x: number, y: number, dx: number, dy: number, length: number): void {
  const n = Math.hypot(dx, dy);
  const ux = dx / n, uy = dy / n;
  const along = (paint: (px: number, py: number, wide: number, i: number) => void): void => {
    for (let i = 0; i < length; i++) {
      const wave = Math.sin(i * 0.95) * 1.5;
      paint(Math.round(x + ux * i - uy * wave), Math.round(y + uy * i + ux * wave), i < length * 0.75 ? 2 : 1, i);
    }
  };
  along((bx, by, wide) => px.rect(bx, by, wide + 1, wide + 1, hex('#5a4a4c')));
  along((bx, by, wide, i) => px.rect(bx, by, wide, wide, i % 6 < 4 ? hex('#f2f6fa') : STEEL));
  // The flared guard, and a hilt bent like a bird's head.
  px.line(x - uy * 3, y + ux * 3, x + uy * 3, y - ux * 3, GOLD, 2);
  px.line(x - ux * 2, y - uy * 2, x - ux * 5, y - uy * 5, WOOD, 2);
  px.rect(Math.round(x - ux * 5 - uy * 2), Math.round(y - uy * 5 + ux * 2), 2, 2, WOOD);
}

/** A folded headcloth with one corner standing up. */
function tanjak(px: Pixels, x: number, y: number, c: RGB, grand: boolean): void {
  px.rect(x, y + 1, 12, 4, c);
  px.rect(x, y + 4, 12, 1, GOLD);
  px.rect(x + 1, y + 1, 3, 3, shade(c, 1.25));
  // The cloth climbs towards the back and ends in a tip that leans away.
  const h = grand ? 7 : 5;
  for (let j = 0; j < h; j++) {
    const w = Math.max(2, 9 - Math.round((j * 8) / h));
    px.rect(x - Math.floor(j / 2) + (j < 2 ? 1 : 0), y - j, w, 1, shade(c, 1.2 - j * 0.06));
    px.set(x - Math.floor(j / 2) + w, y - j, GOLD);
  }
  px.rect(x + 8, y - 1, 3, 2, shade(c, 1.1));
  px.rect(x - 1, y + 4, 2, 3, shade(c, 0.7));
  if (grand) px.rect(x + 8, y + 1, 3, 3, hex('#e9f3f7'));
}

/** A plain cloth tied round the brow, ends hanging. */
function semutar(px: Pixels, x: number, y: number, c: RGB): void {
  px.rect(x, y + 1, 11, 4, c);
  px.line(x, y + 4, x + 10, y + 1, shade(c, 1.4));
  px.rect(x + 1, y, 8, 1, shade(c, 1.2));
  px.rect(x - 2, y + 3, 2, 5, shade(c, 0.75));
}

export function head(px: Pixels, x: number, y: number): void {
  px.rect(x + 1, y + 4, 9, 9, SKIN);
  px.rect(x + 1, y + 4, 2, 8, hex('#231a1a'));
  px.rect(x + 7, y + 7, 1, 2, INK);
  px.rect(x + 6, y + 10, 4, 1, shade(SKIN, 0.62));
}

function perisai(px: Pixels, cx: number, cy: number, r: number, rim: RGB): void {
  px.blob(cx, cy, r, r, [shade(rim, 1.2), rim, shade(rim, 0.75)]);
  px.blob(cx, cy, r - 2, r - 2, [shade(RATTAN, 1.15), RATTAN, shade(RATTAN, 0.78)]);
  for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 4], [4, 4]]) px.rect(Math.round(cx + (dx * r) / 9), Math.round(cy + (dy * r) / 9), 2, 2, BRASS);
  px.blob(cx, cy, 3, 3, [hex('#ffe9a8'), GOLD, BRASS]);
}

/** From the shoulders to the hem of the sampin. */
function torso(px: Pixels, ox: number, oy: number, c: RGB, songketTo: number): void {
  cloth(px, ox + 3, oy + 15, 12, 12, c);
  px.line(ox + 9, oy + 15, ox + 9, oy + 21, GOLD);
  px.rect(ox + 2, oy + 15, 4, 6, shade(c, 1.15));
  px.rect(ox + 13, oy + 15, 3, 6, shade(c, 0.8));
  songket(px, ox + 2, oy + 26, 14, songketTo);
  px.rect(ox + 2, oy + 25, 14, 2, GOLD);
  px.rect(ox + 2, oy + 26, 14, 1, BRASS);
}

/** Three crescent plates, worn on the chest by those of rank. */
const dokoh = (px: Pixels, x: number, y: number): void => {
  for (let i = 0; i < 3; i++) {
    px.rect(x - 1 + (i === 2 ? 1 : 0), y + i * 3, i === 2 ? 2 : 4, 1, GOLD);
    px.rect(x, y + i * 3 + 1, 2, 1, BRASS);
  }
};

/** The Raja's yellow umbrella. */
function payung(px: Pixels, x: number, y: number): void {
  px.line(x, y + 8, x, y + 44, BRASS, 2);
  for (let j = 0; j < 8; j++) px.rect(x - 2 - j * 2 + 1, y + j, 5 + j * 4 - 2, 1, shade(hex('#f0c63c'), 1.15 - j * 0.06));
  for (let i = -15; i <= 15; i += 3) px.rect(x + i, y + 8, 2, 2 + (Math.abs(i) % 2), hex('#c8452f'));
  px.rect(x, y - 3, 2, 3, GOLD);
}

/** A soldier of Tanah Melayu in the colours of a house. */
export function drawMelayu(cls: Exclude<UnitClass, 'beast'>, colour: string, step: number, grand = false, coat = '#5d3b28'): Drawn {
  const px = new Pixels(64, 62);
  const house = hex(colour);
  // Pendekar wear black for silat, with the house in their sash and headcloth.
  const c = cls === 'ninja' ? hex('#35303c') : house;
  const mounted = cls === 'cavalry';
  const ox = mounted ? 18 : 24;
  const oy = mounted ? 2 : 16;
  const a = step ? 3 : 0;
  if (grand && !mounted) payung(px, ox + 24, 4);
  if (mounted) horse(px, hex(coat), house, step);
  else {
    // Loose trousers and bare feet.
    const seluar = shade(c, 0.62);
    px.rect(ox + 3 - a, oy + 34, 5, 6, seluar);
    px.rect(ox + 10 + a, oy + 34, 5, 6, shade(seluar, 1.15));
    px.rect(ox + 4 - a, oy + 40, 3, 2, SKIN);
    px.rect(ox + 11 + a, oy + 40, 3, 2, SKIN);
    px.rect(ox + 4 - a, oy + 42, 5, 1, shade(SKIN, 0.8));
    px.rect(ox + 11 + a, oy + 42, 5, 1, shade(SKIN, 0.8));
  }
  torso(px, ox, oy, c, mounted ? 7 : cls === 'ninja' ? 5 : 10);
  if (cls === 'ninja') {
    px.rect(ox + 3, oy + 31, 12, 4, shade(c, 0.7));
    px.rect(ox + 2, oy + 25, 14, 3, house);
    px.rect(ox + 1, oy + 27, 3, 7, shade(house, 0.8));
  }
  head(px, ox + 4, oy + 2);
  if (cls === 'samurai' || cls === 'gunner' || mounted) tanjak(px, ox + 4, oy + 2, shade(house, cls === 'gunner' ? 0.7 : 0.95), grand);
  else semutar(px, ox + 4, oy + 2, cls === 'militia' ? hex('#efe3c8') : cls === 'archer' ? shade(house, 0.8) : house);

  const sleeve = shade(c, 0.9);
  switch (cls) {
    case 'militia':
      // A long lembing with a leaf blade and a red tassel, and a rattan shield on the other arm.
      px.line(ox - 13, oy + 34, ox + 37, oy + 9, WOOD, 2);
      px.line(ox + 32, oy + 10, ox + 40, oy + 6, STEEL, 3);
      px.rect(ox + 40, oy + 6, 2, 1, STEEL);
      px.rect(ox + 29, oy + 13, 3, 6, hex('#cf3d2e'));
      px.line(ox + 6, oy + 18, ox + 14, oy + 21, sleeve, 3);
      px.rect(ox + 14, oy + 20, 3, 3, SKIN);
      perisai(px, ox + 3, oy + 25, 8, house);
      break;
    case 'samurai':
      px.line(ox + 5, oy + 18, ox - 3, oy + 15, sleeve, 3);
      px.rect(ox - 5, oy + 12, 3, 3, SKIN);
      dokoh(px, ox + 8, oy + 16);
      px.line(ox + 11, oy + 18, ox + 18, oy + 21, sleeve, 3);
      perisai(px, ox + 20, oy + 24, 9, house);
      break;
    case 'archer':
      px.line(ox + 7, oy + 18, ox + 20, oy + 18, SKIN, 3);
      px.rect(ox + 7, oy + 17, 4, 4, sleeve);
      px.rect(ox + 20, oy + 17, 3, 3, SKIN);
      // A short, deep-bellied forest bow.
      for (let j = -14; j <= 14; j++) px.rect(ox + 24 - Math.round((j * j) / 26), oy + 18 + j, 2, 1, j % 5 === 0 ? RATTAN : WOOD);
      px.line(ox + 17, oy + 4, ox + 9, oy + 18, hex('#e3d8c0'));
      px.line(ox + 9, oy + 18, ox + 17, oy + 32, hex('#e3d8c0'));
      px.line(ox + 9, oy + 17, ox + 29, oy + 17, RATTAN);
      px.rect(ox + 29, oy + 16, 3, 3, STEEL);
      px.rect(ox - 2, oy + 13, 5, 13, RATTAN);
      px.rect(ox - 2, oy + 17, 5, 1, shade(RATTAN, 0.6));
      px.rect(ox - 1, oy + 9, 1, 4, hex('#f3efe2'));
      px.rect(ox + 1, oy + 10, 1, 3, hex('#cf3d2e'));
      break;
    case 'gunner':
      px.line(ox + 6, oy + 18, ox + 18, oy + 17, sleeve, 3);
      // Longer in the barrel than an island gun, with a curled butt and silver bands.
      px.line(ox + 6, oy + 15, ox + 38, oy + 12, hex('#5b5660'), 2);
      px.line(ox + 3, oy + 18, ox + 22, oy + 15, WOOD, 2);
      px.rect(ox + 1, oy + 18, 4, 5, WOOD);
      for (const i of [12, 20, 29]) px.rect(ox + i, oy + 14 - Math.round((i - 6) / 11) + 1, 2, 3, STEEL);
      px.rect(ox + 18, oy + 16, 3, 3, SKIN);
      px.line(ox + 4, oy + 16, ox + 14, oy + 24, hex('#3a2a22'), 2);
      for (let i = 0; i < 4; i++) px.rect(ox + 5 + i * 2, oy + 17 + i * 2, 1, 2, BRASS);
      break;
    case 'ninja':
      // Low open silat guard: keris forward, kerambit hooked behind.
      px.line(ox + 7, oy + 18, ox + 17, oy + 20, sleeve, 3);
      px.rect(ox + 17, oy + 19, 3, 3, SKIN);
      px.line(ox + 5, oy + 18, ox - 3, oy + 13, shade(sleeve, 0.85), 3);
      px.rect(ox - 5, oy + 10, 3, 3, SKIN);
      px.line(ox - 5, oy + 9, ox - 8, oy + 5, STEEL, 2);
      px.line(ox - 8, oy + 5, ox - 5, oy + 2, STEEL);
      break;
    case 'cavalry':
      px.line(ox - 12, oy + 34, ox + 40, oy + 9, WOOD, 2);
      px.line(ox + 36, oy + 10, ox + 43, oy + 6, STEEL, 3);
      px.rect(ox + 32, oy + 13, 3, 5, hex('#cf3d2e'));
      px.line(ox + 5, oy + 18, ox + 13, oy + 23, sleeve, 3);
      px.rect(ox + 8, oy + 31, 5, 9, shade(c, 0.6));
      dokoh(px, ox + 8, oy + 16);
      break;
  }
  px.outline(INK, 0.8);
  // Raised behind the shoulder, or held out in front.
  if (cls === 'samurai') keris(px, ox - 4, oy + 10, -0.25, -1, grand ? 21 : 18);
  if (cls === 'ninja') keris(px, ox + 21, oy + 19, 1, -0.4, 16);
  const ax = mounted ? 25 : ox + 8;
  px.shadow(ax, 58, mounted ? 22 : 12, 3);
  return { px, ax, ay: 59 };
}

/** A war elephant: rider, howdah and a caparison in the colours of the house. */
export function drawGajah(colour: string, step: number, grand = false, rider?: (px: Pixels) => () => void): Drawn {
  const px = new Pixels(116, 104);
  const c = hex(colour);
  const hide = hex('#8d8a93');
  const tones = [shade(hide, 1.18), hide, shade(hide, 0.76)];
  const s = step ? 4 : 0;
  const leg = (x: number, dx: number, far: boolean): void => {
    px.line(x, 66, x + dx, 90, shade(hide, far ? 0.58 : 0.86), 11);
    for (let i = 0; i < 3; i++) px.rect(x + dx + 1 + i * 4, 98, 3, 2, hex('#e9e0cc'));
    if (!far) px.rect(x + dx, 91, 11, 2, GOLD);
  };
  leg(25, s, true);
  leg(63, -s, true);
  px.blob(46, 54, 31, 21, tones, 0.05);
  leg(18, -s, false);
  leg(56, s, false);
  px.line(15, 50, 10, 72 + step * 2, shade(hide, 0.7), 2);
  px.rect(9, 72 + step * 2, 3, 5, INK);
  // Caparison
  for (let i = 0; i < 40; i++) {
    const drop = 26 + Math.round(Math.sin((i / 40) * Math.PI) * 5);
    for (let j = 0; j < drop; j++) {
      const edge = j > drop - 4;
      const star = (i % 10 === 5 && j % 9 === 5) || (Math.abs((i % 10) - 5) + Math.abs((j % 9) - 5) === 1);
      px.set(26 + i, 38 + j, edge ? (i % 3 ? GOLD : SONGKET) : star ? GOLD : shade(c, i < 12 ? 1.15 : i > 30 ? 0.78 : 1));
    }
  }
  // Head, ear, trunk and tusks
  px.blob(82, 46, 15, 16, tones, 0.04);
  px.blob(87, 39, 9, 8, [shade(hide, 1.25), hide]);
  const curl = [[94, 52], [98, 62], [98, 72], [95 + step, 80], [99 + step, 85], [104 + step, 83]];
  for (let i = 1; i < curl.length; i++) px.line(curl[i - 1][0], curl[i - 1][1], curl[i][0], curl[i][1], shade(hide, 0.98 - i * 0.03), 8 - i);
  px.line(92, 60, 107, 66, hex('#fff6dc'), 3);
  px.line(107, 66, 112, 62, hex('#fff6dc'), 2);
  px.rect(97, 61, 2, 4, GOLD);
  px.blob(74, 48, 10, 15, [shade(hide, 1.05), shade(hide, 0.82), shade(hide, 0.62)], 0.05);
  px.rect(90, 43, 2, 3, INK);
  // A gold-fringed cloth over the brow.
  for (let j = 0; j < 9; j++) px.rect(80 + Math.floor(j * 0.8), 29 + j, 13 - j, 1, j % 4 === 3 ? GOLD : c);
  px.rect(85, 37, 3, 3, GOLD);
  // Howdah
  px.rect(32, 31, 28, 8, WOOD);
  for (let i = 0; i < 28; i += 4) px.rect(32 + i, 32, 2, 6, shade(WOOD, 1.4));
  px.rect(30, 29, 32, 2, GOLD);
  px.rect(30, 39, 32, 2, shade(BRASS, 0.8));
  if (grand) payung(px, 34, 0);
  // The rider, waist-deep in the howdah
  let after: (() => void) | undefined;
  if (rider) after = rider(px);
  else {
    cloth(px, 42, 18, 12, 12, c);
    px.line(48, 18, 48, 27, GOLD);
    dokoh(px, 47, 19);
    head(px, 43, 5);
    tanjak(px, 43, 5, shade(c, 0.95), grand);
    px.line(26, 40, 88, 12, WOOD, 2);
    px.line(82, 14, 91, 9, STEEL, 3);
    px.rect(78, 17, 3, 6, hex('#cf3d2e'));
    px.line(45, 21, 57, 25, shade(c, 0.85), 3);
    px.rect(57, 24, 3, 3, SKIN);
  }
  px.outline(INK, 0.8);
  after?.();
  px.shadow(50, 99, 40, 4);
  return { px, ax: 52, ay: 100 };
}

/** A coconut palm. */
export function drawPalm(variant: number): Drawn {
  const px = new Pixels(76, 92);
  const lean = [-9, 7, 12][variant % 3];
  const top = [20, 26, 16][variant % 3];
  const bark = hex('#8f7354');
  for (let y = 86; y > top; y--) {
    const t = (86 - y) / (86 - top);
    const x = Math.round(38 + lean * t * t);
    const w = t < 0.12 ? 6 : 4;
    px.rect(x - (w >> 1), y, w, 1, shade(bark, y % 5 === 0 ? 0.66 : 1));
    px.rect(x - (w >> 1), y, 1, 1, shade(bark, 1.3));
  }
  const cx = 38 + lean;
  const leaves = [hex('#7fae43'), hex('#578f38'), hex('#3b6f34')];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + variant * 0.4;
    const reach = 23 + grain(k, variant) * 5;
    for (let i = 0; i < reach; i += 0.5) {
      const t = i / reach;
      const x = cx + Math.cos(a) * i, y = top - 2 + Math.sin(a) * i * 0.55 + t * t * 15 - Math.sin(t * Math.PI) * 5;
      const h = Math.max(1, Math.round(Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) * 5));
      px.rect(Math.round(x), Math.round(y), 2, h, leaves[(k + (Math.floor(i) % 3 === 0 ? 1 : 0)) % 3]);
    }
  }
  for (const [dx, dy] of [[-3, 1], [2, 2], [0, 4]]) px.blob(cx + dx, top + dy, 2.5, 2.5, [hex('#c98d3e'), hex('#8f5d28')]);
  px.outline([38, 34, 30], 0.55);
  px.shadow(40, 86, 16, 4);
  return { px, ax: 38, ay: 87 };
}

/** The palace on the skyline: a long raised hall under steep crossed gables. */
export function paintIstana(px: Pixels, cx: number, base: number, walls: number): void {
  const wall = hex('#a9713f'), roof = hex('#6b4a34');
  const hall = (x: number, y: number, w: number, tall: number): void => {
    for (let i = 0; i < w; i += 8) px.rect(x - w / 2 + i, y - 8, 3, 9, shade(WOOD, 0.7));
    px.rect(x - w / 2, y - 24, w, 17, wall);
    for (let i = 3; i < w - 6; i += 9) {
      px.rect(x - w / 2 + i, y - 20, 5, 9, hex('#4a2f22'));
      px.rect(x - w / 2 + i, y - 20, 5, 1, GOLD);
    }
    px.rect(x - w / 2, y - 9, w, 2, GOLD);
    for (let r = 0; r < tall; r++) {
      const half = w / 2 + 7 - r * ((w * 0.36) / tall);
      px.rect(x - half, y - 25 - r, half * 2, 1, shade(roof, r % 4 === 0 ? 0.76 : 1.05 + grain(r, w) * 0.1));
    }
    // Finials that cross where the gables meet.
    const half = w / 2 + 7 - w * 0.36;
    for (const side of [-1, 1]) {
      px.line(x + side * half, y - 25 - tall, x + side * (half + 5), y - 33 - tall, GOLD, 2);
      px.line(x + side * half, y - 25 - tall, x + side * (half - 3), y - 32 - tall, GOLD, 1);
    }
  };
  for (let y = 0; y < 30; y++) px.rect(cx - 74 - Math.floor(y * 0.5), base - 2 + y, 148 + y, 1, shade(mix(hex('#5f7d42'), hex('#8a7a4e'), 0.4), 0.9 + grain(y, 3) * 0.2));
  hall(cx - 48, base, 44, 13);
  hall(cx + 48, base, 44, 13);
  hall(cx, base, 64, 20);
  if (walls > 1) hall(cx, base - 34, 34, 15);
  // Yellow royal pennants.
  for (const side of [-1, 1]) {
    px.line(cx + side * 78, base - 48, cx + side * 78, base, BRASS, 2);
    for (let j = 0; j < 18; j++) px.rect(cx + side * 78 + 2, base - 47 + j, Math.max(1, 9 - Math.floor(j / 2)), 1, hex('#f0c63c'));
  }
}
