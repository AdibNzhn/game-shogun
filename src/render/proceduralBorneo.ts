/**
 * Soldiers of Sarawak and Sabah, drawn in code, none of whom fight with a keris: the Iban of Sarawak
 * have the parang ilang, the tall terabai shield and the sumpit; Sabah has the barong, spears,
 * blowpipes and riders on ponies. Same canvas and footing as every other soldier.
 */
import type { Folk, UnitClass } from '../game/types';
import type { Drawn } from './proceduralBuildings';
import { horse } from './proceduralFolk';
import { hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import { cloth, head } from './proceduralMelayu';

const INK: RGB = hex('#2c1f1f');
const SKIN = hex('#bd8152');
const STEEL = hex('#d3dbe2');
const BRASS = hex('#c8963a');
const GOLD = hex('#e6b93f');
const WOOD = hex('#7d5230');
const CANE = hex('#c79c58');
const BONE = hex('#f4f1e6');
const RED = hex('#a8322c');
const BLACK = hex('#2b2430');

/** The Iban cap: woven cane, a red band and black and white hornbill feathers. */
function hornbillCap(px: Pixels, x: number, y: number, house: RGB): void {
  px.rect(x, y + 1, 12, 4, CANE);
  px.rect(x, y + 4, 12, 1, RED);
  for (let i = 0; i < 12; i += 3) px.rect(x + i, y + 2, 1, 2, shade(house, 0.9));
}

/** Drawn after the outline, which would swallow them. */
function feathers(px: Pixels, x: number, y: number, grand: boolean): void {
  const all = grand ? [[-1, 11, -4], [2, 14, -2], [5, 15, 0], [8, 13, 2], [11, 10, 4]] : [[2, 10, -2], [5, 12, 0], [8, 9, 2]];
  for (const [dx, tall, lean] of all) {
    for (let j = 0; j < tall; j++) {
      const at = Math.round(x + dx + (lean * j) / tall);
      px.rect(at - 1, y - j, 4, 1, INK);
      px.rect(at, y - j, 2, 1, j > tall * 0.5 && j < tall * 0.72 ? hex('#3a3038') : BONE);
    }
  }
}

/** The Sabah headcloth, stiff and bright, folded to a point. */
function dastar(px: Pixels, x: number, y: number, house: RGB, grand: boolean): void {
  px.rect(x, y + 1, 12, 4, house);
  for (let i = 0; i < 12; i += 4) px.rect(x + i, y + 2, 2, 2, i % 8 ? GOLD : RED);
  px.rect(x, y + 4, 12, 1, GOLD);
  const h = grand ? 9 : 6;
  for (let j = 0; j < h; j++) {
    const w = Math.max(1, Math.round(8 - (j * 7) / h));
    px.rect(x + 3 + Math.floor(j / 2), y - j, w, 1, [house, RED, GOLD][j % 3]);
  }
  px.rect(x - 1, y + 4, 2, 4, shade(house, 0.7));
}

/** A tall narrow shield with a carved face. `sabah` shields are plain, with tufts down the edges. */
function shield(px: Pixels, x: number, y: number, folk: Folk, house: RGB): void {
  const tall = 25;
  for (let j = 0; j < tall; j++) {
    const taper = Math.max(0, 4 - j, j - tall + 5);
    const half = 6 - Math.round(taper * 1.1);
    for (let i = -half; i <= half; i++) px.set(x + i, y + j, shade(folk === 'iban' ? shade(house, 0.8) : WOOD, i < -2 ? 1.2 : i > 3 ? 0.72 : 1));
  }
  if (folk === 'iban') {
    // Curling hooks above and below, and a pair of round eyes.
    for (const s of [-1, 1]) {
      px.line(x, y + 4, x + s * 3, y + 7, CANE);
      px.rect(x + s * 3 - (s < 0 ? 1 : 0), y + 9, 2, 3, BONE);
      px.rect(x + s * 3, y + 10, 1, 1, INK);
      px.line(x + s * 4, y + 14, x + s, y + 17, CANE);
      px.line(x + s, y + 18, x + s * 3, y + 21, CANE);
    }
    px.rect(x - 1, y + 14, 3, 2, RED);
    px.rect(x - 2, y + 16, 5, 1, BONE);
  } else {
    px.rect(x - 5, y + 7, 11, 1, BRASS);
    px.rect(x - 5, y + 17, 11, 1, BRASS);
    px.blob(x, y + 12, 3, 3, [shade(BRASS, 1.3), BRASS]);
    for (let j = 5; j < 21; j += 3) { px.rect(x - 8, y + j, 2, 1, BLACK); px.rect(x + 7, y + j, 2, 1, BLACK); }
  }
}

/** A single curved edge, wider at the tip, with a tufted hilt of carved horn. */
function parangIlang(px: Pixels, x: number, y: number, dx: number, dy: number, length: number): void {
  const n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
  const at = (i: number): [number, number] => {
    const bow = (i / length) ** 2 * -4;
    return [Math.round(x + ux * i - uy * bow), Math.round(y + uy * i + ux * bow)];
  };
  for (let i = 0; i < length; i++) { const [a, b] = at(i); const w = i > length * 0.45 && i < length - 2 ? 4 : 3; px.rect(a, b, w, w, hex('#5a4a4c')); }
  for (let i = 0; i < length; i++) { const [a, b] = at(i); const w = i > length * 0.45 && i < length - 2 ? 3 : 2; px.rect(a, b, w, w, i % 5 ? hex('#eef3f7') : STEEL); }
  px.line(x, y, x - ux * 5, y - uy * 5, BONE, 3);
  px.rect(Math.round(x - ux * 7), Math.round(y - uy * 7), 3, 3, RED);
}

/** Short, and as broad as a leaf in the middle. */
function barong(px: Pixels, x: number, y: number, dx: number, dy: number, length: number): void {
  const n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
  for (const [grow, c] of [[1, hex('#5a4a4c')], [0, hex('#eef3f7')]] as const) {
    for (let i = 0; i < length; i++) {
      const half = Math.sin(((i + 1) / (length + 1)) * Math.PI) * 2.6 + grow;
      for (let k = -half; k <= half; k += 0.5) px.rect(Math.round(x + ux * i - uy * k), Math.round(y + uy * i + ux * k), 1, 1, grow || k < 0.6 ? c : shade(STEEL, 0.85));
    }
  }
  px.line(x, y, x - ux * 5, y - uy * 5, hex('#cdb98f'), 3);
  px.rect(Math.round(x - ux * 2), Math.round(y - uy * 2), 3, 2, GOLD);
}

/** A soldier of Sarawak or Sabah in the colours of a house. */
export function drawBorneo(folk: Exclude<Folk, 'melayu'>, cls: Exclude<UnitClass, 'beast'>, colour: string, step: number, grand = false, coat = '#a4683a'): Drawn {
  const px = new Pixels(64, 62);
  const house = hex(colour);
  const iban = folk === 'iban';
  const mounted = cls === 'cavalry';
  const ox = mounted ? 18 : 24;
  const oy = mounted ? 2 : 16;
  const a = step ? 3 : 0;
  const top = cls === 'ninja' ? hex('#4a5a3a') : iban ? shade(house, 0.82) : BLACK;
  const legs = iban ? SKIN : shade(top, 0.85);
  if (mounted) {
    horse(px, hex(coat), house, step);
    // Bells and tassels on the harness.
    for (const [x, y] of [[36, 34], [33, 38], [29, 41]]) { px.rect(x, y, 2, 2, GOLD); px.rect(x, y + 2, 2, 2, RED); }
  } else {
    px.rect(ox + 3 - a, oy + 33, 5, 7, legs);
    px.rect(ox + 10 + a, oy + 33, 5, 7, shade(legs, 1.12));
    if (iban) for (const x of [ox + 3 - a, ox + 10 + a]) { px.rect(x, oy + 36, 5, 1, BLACK); px.rect(x, oy + 38, 5, 1, BLACK); }
    px.rect(ox + 4 - a, oy + 40, 3, 2, SKIN);
    px.rect(ox + 11 + a, oy + 40, 3, 2, SKIN);
    px.rect(ox + 4 - a, oy + 42, 5, 1, shade(SKIN, 0.8));
    px.rect(ox + 11 + a, oy + 42, 5, 1, shade(SKIN, 0.8));
  }
  // Body
  cloth(px, ox + 3, oy + 15, 12, 12, top);
  if (iban) {
    // A sleeveless woven jacket, bands of pattern, and a long cloth hanging in front.
    for (let j = 1; j < 11; j += 3) for (let i = (j % 2) * 2; i < 12; i += 4) px.rect(ox + 3 + i, oy + 15 + j, 2, 1, j % 2 ? hex('#f0dfb4') : RED);
    for (let i = 0; i < 7; i += 2) px.rect(ox + 5 + i, oy + 15 + (i > 1 && i < 5 ? 1 : 0), 1, 2, BONE);
    cloth(px, ox + 3, oy + 26, 12, 7, shade(RED, 0.85));
    px.rect(ox + 7, oy + 27, 5, mounted ? 7 : 12, RED);
    for (let j = 1; j < (mounted ? 6 : 11); j += 3) px.rect(ox + 8, oy + 27 + j, 3, 1, hex('#f0dfb4'));
    px.rect(ox + 2, oy + 25, 14, 2, BRASS);
  } else {
    // Dark cloth edged in gold, with a bright woven sash.
    px.line(ox + 9, oy + 15, ox + 9, oy + 24, GOLD);
    for (let j = 1; j < 9; j += 3) px.rect(ox + 10, oy + 16 + j, 1, 1, BONE);
    cloth(px, ox + 3, oy + 26, 12, 8, shade(top, 0.9));
    for (let i = 0; i < 14; i++) px.rect(ox + 2 + i, oy + 25, 1, 3, [RED, house, GOLD, house][i % 4]);
    px.rect(ox + 2, oy + 28, 3, 7, house);
    px.rect(ox + 2, oy + 34, 3, 1, GOLD);
  }
  head(px, ox + 4, oy + 2);
  if (iban) hornbillCap(px, ox + 4, oy + 2, house);
  else dastar(px, ox + 4, oy + 2, house, grand);

  const arm = iban ? SKIN : shade(top, 1.2);
  switch (cls) {
    case 'militia':
      px.line(ox - 13, oy + 34, ox + 37, oy + 9, WOOD, 2);
      px.line(ox + 32, oy + 10, ox + 40, oy + 6, STEEL, 3);
      px.rect(ox + 29, oy + 12, 3, 4, iban ? BONE : RED);
      px.line(ox + 6, oy + 18, ox + 14, oy + 21, arm, 3);
      px.rect(ox + 14, oy + 20, 3, 3, SKIN);
      shield(px, ox + 1, oy + 14, folk, house);
      break;
    case 'samurai':
      px.line(ox + 5, oy + 18, ox - 3, oy + 15, arm, 3);
      px.rect(ox - 5, oy + 12, 3, 3, SKIN);
      px.line(ox + 11, oy + 18, ox + 18, oy + 21, arm, 3);
      shield(px, ox + 20, oy + 12, folk, house);
      break;
    case 'archer':
      // The blowpipe rises from the lips; a spear blade is lashed beside its mouth.
      px.line(ox + 13, oy + 11, ox + 38, oy - 2, WOOD, 2);
      px.line(ox + 14, oy + 11, ox + 36, oy, shade(WOOD, 1.5));
      px.line(ox + 34, oy - 2, ox + 39, oy - 6, STEEL, 2);
      px.rect(ox + 32, oy, 2, 3, CANE);
      px.line(ox + 6, oy + 18, ox + 15, oy + 12, arm, 3);
      px.line(ox + 11, oy + 19, ox + 21, oy + 9, arm, 3);
      px.rect(ox + 15, oy + 10, 3, 3, SKIN);
      px.rect(ox + 21, oy + 7, 3, 3, SKIN);
      // Bamboo quiver of darts at the hip.
      px.rect(ox - 1, oy + 22, 4, 12, CANE);
      px.rect(ox - 1, oy + 22, 4, 2, shade(CANE, 0.6));
      px.rect(ox - 1, oy + 29, 4, 1, shade(CANE, 0.6));
      break;
    case 'gunner':
      px.line(ox + 6, oy + 18, ox + 18, oy + 17, arm, 3);
      px.line(ox + 6, oy + 15, ox + 36, oy + 13, hex('#5b5660'), 2);
      px.line(ox + 1, oy + 19, ox + 24, oy + 16, WOOD, 3);
      px.rect(ox + 12, oy + 13, 2, 3, BRASS);
      px.rect(ox + 18, oy + 16, 3, 3, SKIN);
      px.line(ox + 4, oy + 16, ox + 14, oy + 24, hex('#5a4030'), 2);
      px.rect(ox + 13, oy + 23, 5, 5, hex('#5a4030'));
      break;
    case 'ninja':
      px.line(ox + 7, oy + 18, ox + 17, oy + 20, arm, 3);
      px.rect(ox + 17, oy + 19, 3, 3, SKIN);
      px.line(ox + 5, oy + 18, ox - 3, oy + 22, arm, 3);
      px.rect(ox - 5, oy + 21, 3, 3, SKIN);
      // Leaves tucked into the belt and shoulder.
      for (const [x, y] of [[1, 14], [4, 13], [13, 14], [2, 25], [12, 26]]) { px.rect(ox + x, oy + y, 4, 2, hex('#6d9a45')); px.rect(ox + x + 1, oy + y - 2, 1, 2, hex('#8fbc58')); }
      break;
    case 'cavalry':
      px.line(ox - 12, oy + 34, ox + 40, oy + 9, WOOD, 2);
      px.line(ox + 36, oy + 10, ox + 43, oy + 6, STEEL, 3);
      for (let j = 0; j < 6; j++) px.rect(ox + 25 + (j >> 1), oy + 17 + j, 8 - j, 1, j % 2 ? GOLD : house);
      px.line(ox + 5, oy + 18, ox + 13, oy + 23, arm, 3);
      px.rect(ox + 8, oy + 31, 5, 9, shade(top, 0.8));
      break;
  }
  px.outline(INK, 0.8);
  if (iban) feathers(px, ox + 4, oy + 2, grand);
  if (cls === 'samurai' || cls === 'ninja') {
    const back = cls === 'samurai';
    const [x, y, dx, dy, size] = back ? [ox - 4, oy + 10, 0, -1, grand ? 22 : 18] : [ox + 21, oy + 19, 1, iban ? 0 : -0.45, 15];
    (iban ? parangIlang : barong)(px, x, y, dx, dy, iban ? size : Math.round(size * 0.85));
  }
  const ax = mounted ? 25 : ox + 8;
  px.shadow(ax, 58, mounted ? 22 : 12, 3);
  return { px, ax, ay: 59 };
}
