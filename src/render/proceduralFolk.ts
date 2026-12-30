/** Villagers, travellers, pets and the fallback soldiers, drawn in code. Everyone faces right. */
import type { BeastId, UnitClass } from '../game/types';
import type { Drawn } from './proceduralBuildings';
import { GEAR } from '../game/data';
import { CARRY, HELMETS, paintArmour, paintHelmet, paintHorns, paintWeapon } from './gearArt';
import { hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';

export type Hat = 'none' | 'straw' | 'bun' | 'band' | 'court' | 'hood' | 'tanjak' | 'sanggul' | 'hornbill' | 'dastar';
export type Pose = 'stand' | 'stepA' | 'stepB' | 'work';

export interface WalkerLook {
  robe: string;
  hat: Hat;
  hair: string;
  skin: string;
  pose: Pose;
  /** Colour of a carried bundle, or null for empty hands. */
  load: string | null;
  /** Gear ids of what they carry and wear. */
  weapon: string | null;
  armour: string | null;
  /** Whether armour covers the head too. Those from across the sea keep their own headcloth. */
  helmet: boolean;
}

const INK: RGB = hex('#2c1f1f');
const HAIR = ['#2b2230', '#3a2a24', '#54382a', '#8d8a88'];
const SKINS = ['#f0c79a', '#e3b184', '#cf9a6c'];
const THREAD = hex('#e6b93f');
const ROBES = ['#6d8a5a', '#8a6a4a', '#5a7896', '#a0785a', '#7d6a8c', '#9c5a4c', '#4f7f7a', '#b09a5a'];
const HATS: Hat[] = ['straw', 'none', 'bun', 'band', 'straw', 'none'];

/** A person's fixed looks from their saved number. */
export function looksOf(look: number): { robe: string; hat: Hat; hair: string; skin: string } {
  return {
    robe: ROBES[look % ROBES.length],
    hat: HATS[(look >> 4) % HATS.length],
    hair: HAIR[(look >> 8) % HAIR.length],
    skin: SKINS[(look >> 12) % SKINS.length],
  };
}

/** Face, hair and whatever is worn on top. The crown is two pixels below y; `x + 1` is the back of the head. */
export function paintHead(px: Pixels, l: WalkerLook, x: number, y: number): void {
  const robe = hex(l.robe), skin = hex(l.skin), hair = hex(l.hair);
  px.rect(x + 1, y + 3, 9, 8, skin);
  px.rect(x + 1, y + 3, 3, 7, hair);
  px.rect(x + 1, y + 2, 9, 3, hair);
  px.rect(x + 7, y + 6, 1, 2, INK);
  px.rect(x + 9, y + 9, 1, 1, shade(skin, 0.8));
  if (l.helmet && l.armour && HELMETS.includes(l.armour)) return paintHelmet(px, l.armour, x + 1, y + 2);
  switch (l.hat) {
    case 'straw':
      for (let j = 0; j < 5; j++) px.rect(x + 5 - j - (j > 2 ? 1 : 0), y - 1 + j, 2 + j * 2 + (j > 2 ? 2 : 0), 1, shade(hex('#dcb866'), 1.12 - j * 0.09));
      break;
    case 'bun': px.rect(x + 3, y - 1, 4, 3, hair); px.rect(x + 7, y, 2, 1, hex('#d8483a')); break;
    case 'band': px.rect(x + 1, y + 4, 9, 1, hex('#efe6d0')); px.rect(x - 1, y + 4, 2, 2, hex('#efe6d0')); break;
    case 'court': px.rect(x + 3, y - 3, 5, 5, hex('#26222e')); px.rect(x + 1, y + 1, 9, 1, hex('#26222e')); break;
    case 'hood': px.rect(x, y + 2, 9, 4, shade(robe, 0.7)); px.rect(x, y + 5, 3, 6, shade(robe, 0.7)); px.rect(x + 3, y + 8, 7, 3, shade(robe, 0.6)); break;
    // The folded headcloth of Tanah Melayu.
    case 'tanjak':
      px.rect(x + 1, y + 1, 10, 3, shade(robe, 0.9));
      px.rect(x + 1, y + 3, 10, 1, THREAD);
      for (let j = 0; j < 4; j++) px.rect(x + 1 - (j >> 1), y - j, 8 - j * 2, 1, shade(robe, 1.15));
      break;
    // A bun pinned with jasmine.
    case 'sanggul':
      px.rect(x - 1, y + 3, 4, 5, hair);
      px.rect(x, y + 2, 2, 2, hex('#fffaf0'));
      px.rect(x + 2, y + 1, 1, 1, THREAD);
      break;
    // The Iban cap of woven cane, with hornbill feathers standing up behind.
    case 'hornbill':
      px.rect(x + 1, y + 1, 9, 3, hex('#b98d4c'));
      px.rect(x + 1, y + 3, 9, 1, hex('#a8322c'));
      for (const [dx, tall] of [[1, 7], [3, 9], [5, 6]]) {
        px.rect(x + dx, y + 1 - tall, 1, tall, hex('#f4f1e6'));
        px.rect(x + dx, y + 3 - tall, 1, 2, INK);
      }
      break;
    // The bright folded headcloth of Sabah, with a stiff peak in front.
    case 'dastar':
      px.rect(x + 1, y + 1, 10, 3, hex('#a8322c'));
      px.rect(x + 1, y + 2, 10, 1, THREAD);
      for (let j = 0; j < 4; j++) px.rect(x + 6 + (j >> 1), y - j, 4 - j, 1, j % 2 ? hex('#2f6d8a') : THREAD);
      break;
    case 'none': break;
  }
}

/** `seated` leaves out the legs and shadow, for somebody in a saddle. */
export function drawWalker(l: WalkerLook, seated = false): Drawn {
  const px = new Pixels(56, 60);
  const robe = hex(l.robe), skin = hex(l.skin);
  const x = 22;
  const lift = l.pose === 'stepA' || l.pose === 'stepB' ? 0 : 1;
  const y = 26 + lift;
  const trousers = shade(robe, 0.58);
  const kind = l.weapon ? GEAR[l.weapon].unit ?? 'samurai' : null;
  const busy = l.pose === 'work' || l.load !== null;
  // With their hands full, people sling it on their back.
  if (l.weapon && kind && busy) {
    const long = kind === 'militia' || kind === 'archer' || kind === 'gunner';
    paintWeapon(px, l.weapon, x + (long ? 5 : 9), y + 17, long ? -0.42 : -0.92, long ? -0.9 : 0.36);
  }
  // Legs
  const [back, front] = l.pose === 'stepA' ? [-2, 3] : l.pose === 'stepB' ? [2, -1] : [0, 0];
  if (!seated) {
    px.rect(x + 2 + back, 47, 3, 4, shade(trousers, 0.8));
    px.rect(x + 6 + front, 47, 3, 4, trousers);
    px.rect(x + 2 + back, 51, 4, 1, hex('#c9a97a'));
    px.rect(x + 6 + front, 51, 4, 1, hex('#dcc090'));
  }
  // Robe
  for (let j = 0; j < 12; j++) {
    const w = j < 2 ? 8 : j < 8 ? 9 : 10;
    for (let i = 0; i < w; i++) px.set(x + 1 + i, y + 11 + j, shade(robe, i < 3 ? 1.16 : i > 6 ? 0.76 : 1));
  }
  px.line(x + 6, y + 11, x + 4, y + 16, shade(robe, 1.5));
  px.rect(x + 1, y + 17, 9, 2, shade(robe, 0.55));
  if (l.armour) paintArmour(px, l.armour, x + 1, y + 11, 10, 13);
  paintHead(px, l, x, y);
  if (l.hat === 'hornbill') {
    // A woven red cloth hanging at the front, and beads.
    px.rect(x + 1, y + 17, 10, 2, hex('#a8322c'));
    px.rect(x + 5, y + 19, 4, 6, hex('#a8322c'));
    for (let j = 0; j < 6; j += 2) px.rect(x + 6, y + 19 + j, 2, 1, hex('#f0dfb4'));
    px.rect(x + 5, y + 10, 4, 1, THREAD);
  } else if (l.hat === 'dastar') {
    px.rect(x + 1, y + 17, 10, 2, hex('#2b2430'));
    for (let i = 0; i < 10; i += 3) px.rect(x + 1 + i, y + 17, 2, 1, hex('#c8452f'));
    px.rect(x + 1, y + 23, 10, 1, THREAD);
  }
  if (l.hat === 'tanjak' || l.hat === 'sanggul') {
    // Songket at the waist.
    for (let j = 0; j < 5; j++) for (let i = 0; i < 10; i++) px.set(x + 1 + i, y + 18 + j, (i + j) % 3 === 0 && (i - j + 9) % 3 === 0 ? THREAD : shade(hex('#6e2138'), i < 3 ? 1.3 : i > 7 ? 0.75 : 1));
    px.rect(x + 1, y + 17, 10, 1, THREAD);
  }
  // Arms and what they hold
  if (l.pose === 'work') {
    px.line(x + 8, y + 13, x + 13, y + 9, shade(robe, 0.85), 2);
    px.rect(x + 13, y + 8, 2, 2, skin);
    px.line(x + 9, y + 3, x + 15, y + 15, hex('#8d6238'));
    px.rect(x + 13, y + 15, 4, 2, hex('#aeb6bd'));
  } else if (l.load) {
    const c = hex(l.load);
    px.rect(x + 8, y + 12, 8, 8, c);
    px.rect(x + 8, y + 12, 8, 2, shade(c, 1.35));
    px.rect(x + 13, y + 14, 3, 6, shade(c, 0.72));
    px.rect(x + 7, y + 15, 3, 2, skin);
  } else {
    const swing = l.pose === 'stepA' ? -1 : l.pose === 'stepB' ? 1 : 0;
    if (!l.weapon) {
      if (!l.armour) px.rect(x + 4 + swing, y + 12, 3, 6, shade(robe, 0.86));
      px.rect(x + 4 + swing, y + 18, 2, 2, skin);
    }
  }
  px.outline(INK, 0.72);
  if (l.weapon && kind && !busy) {
    paintWeapon(px, l.weapon, x + 13, y + 16, ...CARRY[kind]);
    px.line(x + 8, y + 13, x + 12, y + 15, shade(robe, 0.7), 2);
    px.rect(x + 12, y + 15, 2, 2, skin);
  }
  if (l.helmet && l.armour) paintHorns(px, l.armour, x + 1, y + 2);
  if (!seated) px.shadow(x + 6, 51, 8, 3);
  return { px, ax: x + 5, ay: 52 };
}

// ---------------------------------------------------------------- beasts

const COATS: Record<BeastId, RGB> = { boar: hex('#7d563a'), wolf: hex('#8b93a3'), bear: hex('#573c2e'), monkey: hex('#a9795a') };

/** A wild animal, much the size of a soldier. */
export function drawBeast(kind: BeastId, step: number): Drawn {
  const px = new Pixels(64, 52);
  const c = COATS[kind];
  const tones = [shade(c, 1.25), c, shade(c, 0.72)];
  const leg = (x: number, y: number, dx: number, thick: number, dark: boolean): void => {
    px.line(x, y, x + dx, 46, shade(c, dark ? 0.55 : 0.85), thick);
    px.rect(x + dx, 46, thick + 1, 2, INK);
  };
  const s = step ? 3 : 0;
  switch (kind) {
    case 'boar':
      leg(18, 36, -s, 4, true); leg(38, 36, s, 4, true); leg(22, 37, s, 4, false); leg(42, 37, -s, 4, false);
      px.blob(29, 30, 17, 10, tones, 0.12);
      px.blob(44, 32, 9, 8, tones);
      px.rect(51, 33, 6, 6, shade(c, 1.15));
      px.rect(56, 34, 2, 4, hex('#d99a86'));
      px.line(50, 39, 54, 34, hex('#fff4d8'), 2);
      for (let i = 0; i < 9; i++) px.line(15 + i * 3, 22 - (i % 2), 13 + i * 3, 18 - (i % 3), shade(c, 0.5), 2);
      px.rect(40, 22, 3, 5, shade(c, 0.7));
      px.rect(47, 29, 2, 2, INK);
      px.line(12, 28, 8, 24 + step, shade(c, 0.6), 1);
      break;
    case 'wolf':
      leg(17, 34, -s - 1, 3, true); leg(37, 34, s + 1, 3, true); leg(20, 35, s, 3, false); leg(41, 35, -s, 3, false);
      px.blob(28, 29, 15, 7, tones);
      px.blob(38, 27, 8, 8, tones, 0.1);
      px.blob(47, 21, 6, 5, tones);
      px.rect(51, 21, 7, 4, shade(c, 1.2));
      px.rect(57, 21, 2, 2, INK);
      px.line(43, 17, 42, 11, shade(c, 0.7), 3);
      px.line(47, 16, 48, 11, shade(c, 0.9), 2);
      px.rect(49, 19, 2, 1, hex('#ffd65a'));
      px.rect(53, 25, 4, 1, hex('#fff4d8'));
      px.line(14, 27, 4, 22 + step * 3, tones[1], 4);
      px.rect(3, 21 + step * 3, 3, 3, hex('#e9edf2'));
      px.rect(33, 34, 9, 2, hex('#d7dce4'));
      break;
    case 'bear':
      leg(15, 34, -s, 7, true); leg(38, 34, s, 7, true); leg(20, 35, s, 7, false); leg(43, 35, -s, 7, false);
      px.blob(29, 26, 20, 14, tones, 0.08);
      px.blob(48, 20, 9, 9, tones);
      px.rect(54, 21, 7, 6, shade(c, 1.5));
      px.rect(59, 21, 3, 3, INK);
      px.blob(42, 11, 3, 3, [shade(c, 0.8)]);
      px.blob(51, 11, 3, 3, [shade(c, 0.95)]);
      px.rect(52, 17, 2, 2, INK);
      px.line(36, 33, 43, 36, hex('#e9dcc0'), 2);
      px.rect(55, 27, 4, 1, hex('#fff4d8'));
      break;
    case 'monkey':
      leg(24, 38, -s, 4, true); leg(33, 38, s, 4, false);
      px.blob(29, 32, 9, 9, tones, 0.1);
      px.blob(35, 19, 9, 8, [shade(c, 1.35), shade(c, 1.15), c]);
      px.rect(36, 16, 8, 8, hex('#d8604c'));
      px.rect(38, 21, 7, 4, hex('#e58a72'));
      px.rect(38, 18, 1, 2, INK);
      px.rect(42, 18, 1, 2, INK);
      px.line(35, 29, 47, 27 - step * 3, shade(c, 0.95), 4);
      px.rect(47, 26 - step * 3, 4, 4, hex('#d8604c'));
      px.line(27, 30, 18, 38 + step, shade(c, 0.65), 3);
      px.line(21, 36, 12, 29 + step * 2, shade(c, 0.7), 2);
      break;
  }
  px.outline(INK, 0.8);
  px.shadow(31, 48, 18, 3);
  return { px, ax: 31, ay: 48 };
}

// ---------------------------------------------------------------- soldiers

const STEEL = hex('#cfd8e2');
const GOLD = hex('#d9a533');
const FACE = hex('#e6b285');

function lamellar(px: Pixels, x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j % 3 === 2 ? 0.55 : i < w * 0.3 ? 1.25 : i > w * 0.75 ? 0.75 : 1;
    px.set(x + i, y + j, shade(c, k));
  }
}

export function horse(px: Pixels, coat: RGB, trap: RGB, step: number): void {
  px.blob(24, 42, 15, 8, [shade(coat, 1.2), coat, shade(coat, 0.75)]);
  px.line(35, 38, 42, 25, coat, 7);
  px.blob(46, 26, 6, 4, [shade(coat, 1.15), coat, shade(coat, 0.8)]);
  px.rect(43, 19, 2, 4, coat);
  px.line(37, 24, 33, 36, shade(coat, 0.4), 3);
  px.set(46, 25, INK);
  for (const [x, dx] of [[13, step ? -3 : 1], [18, step ? 2 : -1], [32, step ? 3 : -1], [36, step ? -2 : 2]]) {
    px.line(x, 47, x + dx, 56, shade(coat, 0.85), 3);
    px.rect(x + dx, 56, 4, 2, INK);
  }
  px.line(9, 38, 4, 50, shade(coat, 0.4), 3);
  lamellar(px, 14, 39, 9, 8, trap);
  px.line(44, 28, 28, 33, hex('#b8392f'));
}

/** A soldier in clan colours. */
export function drawSoldier(cls: UnitClass, colour: string, step: number, coat = '#8a5a36'): Drawn {
  if (cls === 'beast') return drawBeast('wolf', step);
  const px = new Pixels(64, 62);
  const c = hex(colour);
  const cloth = shade(c, 0.6);
  const mounted = cls === 'cavalry';
  const ox = mounted ? 18 : 24;
  const oy = mounted ? 2 : 16;
  if (mounted) horse(px, hex(coat), c, step);
  else {
    const a = step ? 3 : 0;
    px.rect(ox + 2 - a, oy + 32, 5, 8, cloth);
    px.rect(ox + 9 + a, oy + 32, 5, 8, shade(cloth, 1.15));
    px.rect(ox + 2 - a, oy + 38, 4, 3, shade(c, 0.45));
    px.rect(ox + 10 + a, oy + 38, 4, 3, shade(c, 0.45));
    px.rect(ox + 1 - a, oy + 41, 6, 2, hex('#e8dcc0'));
    px.rect(ox + 9 + a, oy + 41, 6, 2, hex('#e8dcc0'));
  }
  // Body
  if (cls === 'ninja') {
    px.rect(ox + 3, oy + 15, 11, 18, shade(c, 0.55));
    px.rect(ox + 3, oy + 15, 4, 18, shade(c, 0.75));
    px.rect(ox + 2, oy + 25, 13, 2, shade(c, 1.2));
  } else {
    lamellar(px, ox + 3, oy + 15, 12, 11, c);
    px.rect(ox + 3, oy + 25, 12, 2, hex('#e8dcc0'));
    lamellar(px, ox + 1, oy + 27, 15, 7, shade(c, 0.85));
    if (cls === 'samurai' || mounted) lamellar(px, ox - 1, oy + 15, 5, 9, shade(c, 1.1));
  }
  // Head
  px.rect(ox + 5, oy + 6, 9, 9, FACE);
  px.rect(ox + 11, oy + 10, 1, 2, INK);
  px.rect(ox + 5, oy + 6, 2, 8, hex('#3a2a24'));
  if (cls === 'ninja') {
    px.rect(ox + 4, oy + 3, 11, 5, shade(c, 0.55));
    px.rect(ox + 4, oy + 3, 4, 12, shade(c, 0.55));
    px.rect(ox + 7, oy + 11, 8, 4, shade(c, 0.5));
    px.line(ox + 4, oy + 13, ox - 5, oy + 9 + step * 2, hex('#c23b32'), 2);
  } else if (cls === 'samurai' || mounted) {
    px.blob(ox + 9, oy + 6, 7, 5, [shade(c, 1.2), shade(c, 0.8), shade(c, 0.5)]);
    px.rect(ox + 2, oy + 6, 4, 8, shade(c, 0.7));
    px.line(ox + 9, oy + 4, ox + 5, oy - 1, GOLD, 2);
    px.line(ox + 11, oy + 4, ox + 15, oy - 1, GOLD, 2);
  } else {
    const straw = cls === 'gunner' ? shade(c, 0.8) : cls === 'archer' ? shade(c, 0.7) : hex('#d3ad5c');
    for (let j = 0; j < 6; j++) px.rect(ox + 8 - j * 2, oy + 3 + j, 3 + j * 4, 1, shade(straw, 1.2 - j * 0.1));
  }
  // Weapon and arms
  const sleeve = shade(c, 0.95);
  switch (cls) {
    case 'militia':
      px.line(ox - 12, oy + 33, ox + 36, oy + 12, hex('#8d6238'), 2);
      px.line(ox + 32, oy + 13, ox + 38, oy + 10, STEEL, 2);
      px.line(ox + 5, oy + 18, ox + 12, oy + 23, sleeve, 3);
      px.rect(ox + 12, oy + 22, 3, 3, FACE);
      px.rect(ox + 1, oy + 26, 3, 3, FACE);
      break;
    case 'samurai':
      px.line(ox + 5, oy + 18, ox + 14, oy + 22, sleeve, 3);
      px.rect(ox + 14, oy + 21, 3, 3, FACE);
      px.line(ox + 16, oy + 22, ox + 32, oy + 12, STEEL, 2);
      px.rect(ox + 15, oy + 20, 2, 5, GOLD);
      px.line(ox - 5, oy + 31, ox + 5, oy + 27, INK, 2);
      break;
    case 'archer':
      px.line(ox + 7, oy + 18, ox + 20, oy + 18, sleeve, 3);
      px.rect(ox + 20, oy + 17, 3, 3, FACE);
      for (let j = -17; j <= 17; j++) px.rect(ox + 23 - Math.round((j * j) / 42), oy + 18 + j, 2, 1, hex('#7a4a2a'));
      px.line(ox + 16, oy + 1, ox + 9, oy + 18, hex('#d8cdb8'));
      px.line(ox + 9, oy + 18, ox + 16, oy + 35, hex('#d8cdb8'));
      px.line(ox + 9, oy + 17, ox + 28, oy + 17, hex('#a07850'));
      px.rect(ox - 1, oy + 15, 4, 11, hex('#7a4a2a'));
      break;
    case 'gunner':
      px.line(ox + 6, oy + 18, ox + 18, oy + 17, sleeve, 3);
      px.line(ox + 6, oy + 16, ox + 36, oy + 14, hex('#4a4650'), 2);
      px.line(ox + 4, oy + 18, ox + 20, oy + 16, hex('#7a4a2a'), 2);
      px.rect(ox + 18, oy + 16, 3, 3, FACE);
      px.rect(ox, oy + 25, 5, 5, hex('#8a6238'));
      break;
    case 'cavalry':
      px.line(ox - 12, oy + 36, ox + 40, oy + 9, hex('#6a4428'), 2);
      px.line(ox + 36, oy + 10, ox + 43, oy + 6, STEEL, 3);
      px.line(ox + 5, oy + 18, ox + 13, oy + 23, sleeve, 3);
      px.rect(ox + 8, oy + 30, 5, 10, cloth);
      break;
    case 'ninja':
      px.line(ox + 6, oy + 18, ox + 15, oy + 22, shade(c, 0.7), 3);
      px.line(ox + 15, oy + 22, ox + 27, oy + 17, STEEL, 2);
      px.line(ox + 1, oy + 20, ox - 7, oy + 28, STEEL, 2);
      break;
  }
  px.outline(INK, 0.8);
  const ax = mounted ? 25 : ox + 8;
  px.shadow(ax, 58, mounted ? 22 : 12, 3);
  return { px, ax, ay: 59 };
}
