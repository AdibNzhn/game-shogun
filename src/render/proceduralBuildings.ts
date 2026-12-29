/** Buildings, trees and rocks drawn in code. */
import type { BuildingId, SeasonId } from '../game/types';
import { grain, hex, Iso, mix, Pixels, shade } from './pixels';
import type { Paint, RGB } from './pixels';

export interface Drawn {
  px: Pixels;
  ax: number;
  ay: number;
}

const WOOD = hex('#8d6238');
const WOOD_DARK = hex('#5e3d24');
const PLASTER = hex('#e6d5a8');
const KURA = hex('#ece7da');
const TILE = hex('#3f6399');
const THATCH = hex('#ab8748');
const BOARD = hex('#9a6b3d');
const RED = hex('#b8392f');
const STONE = hex('#8b8d88');
const NAVY = hex('#2b4377');
const LIT = 1;
const DIM = 0.84;

// ---------------------------------------------------------------- surfaces

const planks = (base: RGB, k: number): Paint => (_u, _v, a, b) => {
  const board = Math.floor(a / 5);
  if (a % 5 < 1) return shade(base, 0.62 * k);
  return shade(base, (0.88 + grain(board, 3) * 0.2 + (grain(a, b * 0.4) - 0.5) * 0.1) * k);
};

/** Plaster between posts, over a boarded skirt. */
const timbered = (k: number, bays: number, base: RGB = PLASTER): Paint => (u, v, a, b) => {
  const bay = (u * bays) % 1;
  if (bay < 0.09 || u > 0.97) return shade(WOOD, 0.8 * k);
  if (b < 8) return planks(WOOD, k * 0.92)(u, v, a, b);
  if (b < 9.5 || v > 0.93) return shade(WOOD_DARK, k);
  return shade(base, (0.95 + grain(a, b) * 0.07) * k);
};

const roofing = (kind: 'tile' | 'thatch' | 'board' | 'red', k: number): Paint => (_u, v, a, b) => {
  if (kind === 'thatch') return shade(THATCH, (0.8 + grain(a * 0.9, b * 0.35) * 0.36 - (v > 0.92 ? 0.25 : 0)) * k);
  if (kind === 'board') {
    if (a % 5 < 1) return shade(BOARD, 0.6 * k);
    return shade(BOARD, (0.86 + grain(Math.floor(a / 5), 9) * 0.22 + (grain(a, b * 0.3) - 0.5) * 0.12) * k);
  }
  const base = kind === 'red' ? hex('#7f8f9c') : TILE;
  const rib = a % 4;
  if (b % 5 < 1) return shade(base, 0.72 * k);
  return shade(base, (rib < 1 ? 0.7 : rib < 2 ? 1.22 : 1) * k);
};

interface HouseSpec {
  m?: number;
  z0?: number;
  tall: number;
  rise: number;
  over?: number;
  roof: 'tile' | 'thatch' | 'board' | 'red';
  left: Paint;
  right: Paint;
  gable?: RGB;
}

/** A gabled house: ridge runs away up-right, gable end faces down-left. */
function gabled(iso: Iso, spec: HouseSpec): void {
  const m = spec.m ?? 0.22;
  const o = spec.over ?? 0.2;
  const z0 = spec.z0 ?? 0;
  const top = z0 + spec.tall;
  const lo = m, hi = 2 - m, half = (hi - lo) / 2;
  const drop = (spec.rise * o) / half;
  const ridge = top + spec.rise;
  const len = hi - lo + o * 2;
  // Far slope first; it only shows on shallow roofs.
  iso.face([1, hi + o, ridge], [0, -len, 0], [-(half + o), 0, -(spec.rise + drop)], roofing(spec.roof, 1.08));
  iso.box(lo, lo, hi, hi, z0, top, spec.left, spec.right, null);
  const gable = spec.gable ?? PLASTER;
  iso.face([lo, hi, top], [hi - lo, 0, 0], [0, 0, spec.rise], (u, v, a, b) => {
    const edge = 1 - Math.abs(u * 2 - 1);
    if (v > edge) return null;
    if (v > edge - 0.14 || b < 1.5 || Math.abs(u - 0.5) < 0.035) return shade(WOOD, 0.85);
    return shade(gable, 0.93 + grain(a, b) * 0.08);
  });
  iso.face([1, hi + o, ridge], [0, -len, 0], [half + o, 0, -(spec.rise + drop)], (u, v, a, b) => (u < 0.03 || v > 0.95 ? shade(spec.roof === 'tile' ? TILE : WOOD_DARK, 0.66) : roofing(spec.roof, 0.98)(u, v, a, b)), true);
  // Barge board along the near gable, and the ridge cap.
  const [ex, ey] = iso.at(lo - o, hi + o, top - drop);
  const [rx, ry] = iso.at(1, hi + o, ridge);
  const [fx, fy] = iso.at(1, lo - o, ridge);
  const trim = spec.roof === 'tile' ? shade(TILE, 0.8) : spec.roof === 'red' ? hex('#5d6b78') : shade(WOOD, 0.8);
  iso.px.line(ex, ey, rx, ry, trim, 3);
  iso.px.line(rx, ry - 2, fx, fy - 2, spec.roof === 'tile' ? shade(TILE, 1.25) : spec.roof === 'thatch' ? shade(THATCH, 0.72) : trim, 3);
  if (spec.roof === 'thatch') {
    for (let i = 0; i < 5; i++) {
      const x = rx + ((fx - rx) * (i + 0.5)) / 5;
      const y = ry + ((fy - ry) * (i + 0.5)) / 5;
      iso.px.line(x - 3, y - 5, x + 4, y + 4, shade(WOOD, 0.75), 2);
    }
  }
}

/** Pent roof wrapped round the two visible walls. */
function skirt(iso: Iso, z: number, m: number, roof: 'tile' | 'board'): void {
  const hi = 2 - m, lo = m, o = 0.3;
  iso.face([lo - o, hi + o, z - 6], [hi - lo + o * 2, 0, 0], [0, -o, 9], (u, v, a, b) => roofing(roof, 1.05)(u, 1 - v, a, b));
  iso.face([hi + o, hi + o, z - 6], [0, -(hi - lo + o * 2), 0], [-o, 0, 9], (u, v, a, b) => roofing(roof, 0.92)(u, 1 - v, a, b));
}

// ---------------------------------------------------------------- fittings

/** Something hung on a wall: a door, a window or a strip of cloth. */
type Side = 'left' | 'right';
function onWall(iso: Iso, side: Side, m: number, from: number, to: number, z0: number, z1: number, paint: Paint): void {
  const hi = 2 - m + 0.012;
  if (side === 'left') iso.face([from, hi, z0], [to - from, 0, 0], [0, 0, z1 - z0], paint);
  else iso.face([hi, 2 - from, z0], [0, from - to, 0], [0, 0, z1 - z0], paint);
}
const doorway: Paint = (u, v, a, b) => (u < 0.1 || u > 0.9 || v > 0.92 ? shade(WOOD, 0.75) : a % 4 < 1 ? shade(WOOD_DARK, 0.8) : shade(WOOD_DARK, 1.05 + grain(a, b) * 0.1));
const dark: Paint = (u, _v, _a, b) => (u < 0.06 || u > 0.94 ? shade(WOOD, 0.75) : mix(hex('#2a1d1b'), hex('#4a3226'), Math.min(1, b / 18)));
const paperScreen: Paint = (u, v, a, b) => (u < 0.06 || u > 0.94 || v < 0.06 || v > 0.92 || a % 5 < 1 || b % 5 < 1 ? shade(WOOD, 0.85) : hex('#f6ecc8'));
const lattice: Paint = (_u, v, a) => (v < 0.1 || v > 0.9 || a % 3 < 1 ? shade(WOOD_DARK, 0.95) : hex('#2d2220'));
const cloth = (c: RGB, bays: number): Paint => (u, v) => {
  const p = (u * bays) % 1;
  if (p < 0.08 && v < 0.75) return null;
  const mx = p - 0.52, my = (v - 0.5) * 0.9;
  if (mx * mx + my * my < 0.035) return hex('#efe6d0');
  return shade(c, 0.9 + p * 0.2);
};

function lantern(px: Pixels, x: number, y: number, c: RGB = hex('#d8483a')): void {
  px.rect(x + 1, y - 2, 3, 2, WOOD_DARK);
  px.rect(x, y, 5, 6, c);
  px.rect(x + 1, y + 1, 2, 4, hex('#f6d98a'));
  px.rect(x + 1, y + 6, 3, 1, WOOD_DARK);
}
function barrel(px: Pixels, x: number, y: number): void {
  px.rect(x, y - 9, 8, 9, shade(WOOD, 1.05));
  px.rect(x + 1, y - 9, 2, 9, shade(WOOD, 1.25));
  px.rect(x + 6, y - 9, 2, 9, shade(WOOD, 0.75));
  px.rect(x, y - 7, 8, 1, WOOD_DARK);
  px.rect(x, y - 3, 8, 1, WOOD_DARK);
  px.rect(x + 1, y - 10, 6, 2, shade(WOOD, 0.7));
}
function logs(px: Pixels, x: number, y: number, rows = 3): void {
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < rows + 1 - r; i++) {
      const lx = x + i * 6 + r * 3;
      const ly = y - r * 5;
      px.line(lx + 3, ly - 3, lx + 15, ly - 9, shade(WOOD, 0.95 + r * 0.06), 4);
      px.rect(lx, ly - 5, 5, 5, hex('#d9b27a'));
      px.rect(lx + 1, ly - 4, 3, 3, hex('#b98a50'));
    }
  }
}
function crate(px: Pixels, x: number, y: number, fill: RGB): void {
  px.rect(x, y - 7, 10, 7, WOOD);
  px.rect(x, y - 7, 10, 1, shade(WOOD, 1.3));
  px.rect(x + 4, y - 7, 1, 7, WOOD_DARK);
  for (let i = 0; i < 9; i++) px.rect(x + 1 + i, y - 8 - (grain(i, x) > 0.5 ? 1 : 0), 1, 2, shade(fill, 0.85 + grain(i, 7) * 0.3));
}
function wheel(px: Pixels, cx: number, cy: number, r: number): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x * 1.25, y);
      const spoke = Math.abs(((Math.atan2(y, x * 1.25) / Math.PI) * 4 + 8) % 1 - 0.5) > 0.4;
      if (d < r && d > r - 4) px.set(cx + x, cy + y, shade(WOOD, ((d | 0) + x) % 4 === 0 ? 0.55 : 0.95));
      else if (d <= r - 4 && spoke) px.set(cx + x, cy + y, shade(WOOD, 0.8));
      else if (d < 3) px.set(cx + x, cy + y, WOOD_DARK);
    }
  }
  for (let i = 0; i < 16; i++) px.set(cx - r + 3 + grain(i, 1) * r * 1.6, cy + r - 2 + grain(i, 2) * 5, hex('#cfe8ee'));
}
function chimney(iso: Iso, x: number, y: number, z: number, tall: number): void {
  const brick = (k: number): Paint => (_u, _v, a, b) => shade(STONE, (b % 4 < 1 || (a + (Math.floor(b / 4) % 2) * 3) % 6 < 1 ? 0.65 : 0.95) * k);
  iso.box(x, y, x + 0.3, y + 0.3, z, z + tall, brick(LIT), brick(DIM), () => hex('#2b2a2c'));
}

// ---------------------------------------------------------------- the catalogue

const plinth = (iso: Iso, m: number, z: number, c: RGB = STONE): void =>
  iso.box(m, m, 2 - m, 2 - m, 0, z, (_u, _v, a, b) => shade(c, (a % 9 < 1 || b % 5 < 1 ? 0.7 : 0.98)), (_u, _v, a, b) => shade(c, (a % 9 < 1 || b % 5 < 1 ? 0.62 : 0.84)), () => shade(c, 1.12));

/** Raised earth with a grass lip: the bed of every field. */
function bed(iso: Iso, inner: Paint, lip: RGB): void {
  const soil = (k: number): Paint => (_u, _v, a, b) => shade(hex('#7c5232'), (0.85 + grain(a, b) * 0.25) * k);
  iso.box(0.02, 0.02, 1.98, 1.98, 0, 5, soil(1), soil(0.8), (u, v, a, b) => {
    const e = Math.min(u, v, 1 - u, 1 - v);
    if (e < 0.08) return shade(lip, 0.85 + grain(a, b) * 0.35);
    if (e < 0.1) return hex('#5a3a24');
    return inner(u, v, a, b);
  });
}

const CROP_TONES: Record<string, [RGB, RGB]> = {
  rice: [hex('#5fa53a'), hex('#d9b23c')],
  buckwheat: [hex('#6f9a48'), hex('#ece3d8')],
  soy: [hex('#3f8a3c'), hex('#8fae3c')],
  tea: [hex('#2f7a3f'), hex('#7cc455')],
};
const LIPS: Record<SeasonId, RGB> = { spring: hex('#8fc24a'), summer: hex('#74ad3c'), autumn: hex('#b8a548'), winter: hex('#dfe8ea') };

/** Field or paddy at a growth stage from 0 (sown) to 3 (ripe). */
export function drawField(kind: 'paddy' | 'field', crop: string, stage: number, season: SeasonId): Drawn {
  const iso = new Iso(2, 76);
  const wet = kind === 'paddy';
  bed(iso, (_u, _v, a, b) => {
    if (wet) return shade(hex('#6ba6c4'), 0.92 + (grain(a * 0.3, b) > 0.8 ? 0.16 : 0));
    return shade(hex('#6b452c'), b % 8 < 3 ? 0.8 : 1 + grain(a, b) * 0.12);
  }, LIPS[season]);
  const [young, ripe] = CROP_TONES[crop] ?? CROP_TONES.rice;
  const tone = stage >= 3 ? ripe : mix(young, ripe, stage * 0.12);
  const rows = 6;
  if (stage > 0) for (let i = 0; i < rows; i++) for (let j = 0; j < rows; j++) {
    const [x, y] = iso.at(0.36 + (i * 1.28) / (rows - 1), 0.36 + (j * 1.28) / (rows - 1), 5);
    const tall = crop === 'tea' ? 3 + stage : 2 + stage * 3;
    if (crop === 'tea') iso.px.blob(x, y - 3, 3 + stage, 2 + stage, [shade(tone, 1.25), tone, shade(tone, 0.7)]);
    else for (const [dx, lean] of [[-2, -1], [0, 0], [2, 1]]) {
      iso.px.line(x + dx * 0.6, y, x + dx + lean, y - tall, shade(tone, 0.78 + (dx + 2) * 0.1));
      if (stage >= 3) iso.px.rect(Math.round(x + dx + lean), Math.round(y - tall), 1, 3, shade(ripe, 1.12));
    }
  }
  iso.px.outline([60, 44, 28], 0.55);
  const [ax, ay] = iso.anchor;
  return { px: iso.px, ax, ay };
}

function torii(px: Pixels, x: number, y: number): void {
  px.rect(x, y - 24, 3, 24, RED);
  px.rect(x + 18, y - 15, 3, 24, RED);
  px.line(x - 5, y - 31, x + 26, y - 16, hex('#3a2a30'), 3);
  px.line(x - 4, y - 28, x + 25, y - 13, RED, 2);
  px.line(x, y - 20, x + 19, y - 10, shade(RED, 0.85), 2);
}

export function drawBuilding(kind: BuildingId): Drawn {
  if (kind === 'sakura' || kind === 'pine') return drawTree(kind, 'spring', 0);
  if (kind === 'lantern') return drawLantern();
  if (kind === 'watchtower') return drawTower();
  if (kind === 'paddy' || kind === 'field') return drawField(kind, kind === 'paddy' ? 'rice' : 'buckwheat', 2, 'spring');
  const iso = new Iso(2, 112);
  const { px } = iso;
  const m = 0.24;
  switch (kind) {
    case 'manor':
      plinth(iso, 0.06, 7, WOOD);
      gabled(iso, { m: 0.28, z0: 7, tall: 22, rise: 22, over: 0.3, roof: 'tile', left: timbered(LIT, 3), right: timbered(DIM, 4) });
      onWall(iso, 'left', 0.28, 0.75, 1.25, 7, 25, paperScreen);
      onWall(iso, 'right', 0.28, 0.4, 0.85, 7, 25, paperScreen);
      onWall(iso, 'right', 0.28, 1, 1.5, 7, 26, dark);
      break;
    case 'house':
      gabled(iso, { m, tall: 22, rise: 25, roof: 'thatch', left: timbered(LIT, 3), right: timbered(DIM, 3) });
      onWall(iso, 'left', m, 0.45, 0.85, 0, 17, dark);
      onWall(iso, 'right', m, 0.45, 0.95, 8, 17, lattice);
      onWall(iso, 'right', m, 1.1, 1.5, 0, 18, doorway);
      break;
    case 'lumberCamp':
      gabled(iso, { m: 0.42, tall: 18, rise: 13, roof: 'board', left: dark, right: dark });
      logs(px, 8, 92, 3);
      logs(px, 68, 98, 2);
      break;
    case 'mine': {
      const tones = [shade(STONE, 1.18), STONE, shade(STONE, 0.78), shade(STONE, 0.58)];
      px.blob(54, 76, 38, 27, tones, 0.08);
      px.blob(36, 84, 23, 18, tones, 0.1);
      px.blob(76, 88, 22, 14, tones, 0.1);
      px.blob(60, 58, 22, 15, tones, 0.1);
      for (let i = 0; i < 12; i++) px.rect(24 + grain(i, 1) * 60, 60 + grain(i, 2) * 34, 2, 2, hex('#c9784a'));
      px.rect(44, 74, 20, 26, hex('#1f1a1d'));
      px.rect(42, 72, 3, 28, WOOD);
      px.rect(63, 72, 3, 28, WOOD);
      px.rect(40, 69, 28, 4, shade(WOOD, 1.1));
      px.line(50, 100, 40, 107, hex('#5b5d63'), 1);
      px.line(60, 100, 50, 107, hex('#5b5d63'), 1);
      crate(px, 72, 103, hex('#a0613f'));
      break;
    }
    case 'mill':
      plinth(iso, 0.2, 5);
      gabled(iso, { m, z0: 5, tall: 24, rise: 18, roof: 'board', left: timbered(LIT, 3), right: planks(WOOD, DIM) });
      onWall(iso, 'left', m, 0.8, 1.2, 5, 23, doorway);
      wheel(px, 82, 82, 18);
      break;
    case 'sawmill':
      gabled(iso, { m, tall: 24, rise: 14, roof: 'board', left: planks(WOOD, LIT), right: (u, v, a, b) => (v < 0.72 && u > 0.12 && u < 0.88 ? dark(u, v, a, b) : planks(WOOD, DIM)(u, v, a, b)) });
      onWall(iso, 'left', m, 0.8, 1.25, 0, 18, doorway);
      logs(px, 66, 102, 2);
      px.line(56, 100, 78, 89, hex('#d9b27a'), 3);
      break;
    case 'smithy':
      gabled(iso, { m, tall: 25, rise: 16, roof: 'board', left: (u, v, a, b) => (v < 0.8 && u > 0.1 && u < 0.9 ? dark(u, v, a, b) : planks(WOOD, LIT)(u, v, a, b)), right: (u, v, a, b) => (v < 0.8 && u > 0.1 && u < 0.9 ? dark(u, v, a, b) : planks(WOOD, DIM)(u, v, a, b)) });
      chimney(iso, 1.2, 0.5, 34, 26);
      px.rect(66, 84, 9, 8, hex('#f2852c'));
      px.rect(68, 86, 5, 5, hex('#ffd95e'));
      px.rect(40, 98, 12, 3, hex('#4a4c55'));
      px.rect(44, 101, 4, 4, hex('#3a3b43'));
      break;
    case 'brewery':
      plinth(iso, 0.2, 4);
      gabled(iso, { m, z0: 4, tall: 27, rise: 18, over: 0.24, roof: 'tile', left: timbered(LIT, 2, KURA), right: timbered(DIM, 4, KURA) });
      onWall(iso, 'left', m, 0.7, 1.3, 4, 24, dark);
      onWall(iso, 'left', m, 0.62, 1.38, 18, 28, cloth(hex('#6b3f7a'), 3));
      px.blob(37, 52, 5, 5, [hex('#9a7a3c'), hex('#7a5c2a')]);
      barrel(px, 64, 104);
      barrel(px, 73, 99);
      barrel(px, 69, 95);
      break;
    case 'teaShop':
      gabled(iso, { m, tall: 24, rise: 16, roof: 'board', left: (u, v, a, b) => (v < 0.4 ? planks(WOOD, LIT)(u, v, a, b) : dark(u, v, a, b)), right: (u, v, a, b) => (v < 0.4 ? planks(WOOD, DIM)(u, v, a, b) : dark(u, v, a, b)) });
      onWall(iso, 'left', m, 0.3, 1.7, 15, 24, cloth(NAVY, 4));
      onWall(iso, 'right', m, 0.3, 1.7, 15, 24, cloth(NAVY, 4));
      lantern(px, 88, 66);
      break;
    case 'inn':
      plinth(iso, 0.1, 4, WOOD);
      iso.box(0.2, 0.2, 1.8, 1.8, 4, 26, timbered(LIT, 4), timbered(DIM, 4), () => WOOD_DARK);
      onWall(iso, 'left', 0.2, 0.55, 1.45, 4, 22, dark);
      onWall(iso, 'left', 0.2, 0.5, 1.5, 15, 24, cloth(NAVY, 4));
      onWall(iso, 'right', 0.2, 0.4, 0.95, 5, 21, paperScreen);
      onWall(iso, 'right', 0.2, 1.05, 1.6, 5, 21, paperScreen);
      skirt(iso, 28, 0.2, 'tile');
      gabled(iso, { m: 0.36, z0: 30, tall: 14, rise: 17, over: 0.28, roof: 'tile', left: timbered(LIT, 3), right: timbered(DIM, 3) });
      onWall(iso, 'right', 0.36, 0.55, 1.45, 33, 42, lattice);
      lantern(px, 10, 76, hex('#e8c070'));
      lantern(px, 92, 76, hex('#e8c070'));
      break;
    case 'armory':
      plinth(iso, 0.16, 5);
      gabled(iso, { m, z0: 5, tall: 26, rise: 18, over: 0.24, roof: 'tile', left: planks(shade(WOOD, 0.8), LIT), right: planks(shade(WOOD, 0.8), DIM), gable: shade(WOOD, 0.9) });
      onWall(iso, 'left', m, 0.65, 1.35, 5, 24, dark);
      onWall(iso, 'left', m, 0.6, 1.4, 19, 28, cloth(RED, 3));
      for (let i = 0; i < 4; i++) {
        px.line(64 + i * 6, 98 - i * 3, 66 + i * 6, 80 - i * 3, hex('#cfd6de'), 1);
        px.rect(63 + i * 6, 97 - i * 3, 4, 2, hex('#b98a2e'));
      }
      px.line(60, 91, 86, 78, WOOD_DARK, 2);
      break;
    case 'market':
      iso.box(0.3, 0.3, 1.7, 1.7, 0, 11, planks(WOOD, LIT), planks(WOOD, DIM), () => shade(WOOD, 1.15));
      for (const [x, y] of [[0.28, 1.72], [1.72, 1.72], [1.72, 0.28]]) { const [a, b] = iso.at(x, y); px.rect(Math.round(a) - 1, Math.round(b) - 34, 3, 34, WOOD_DARK); }
      crate(px, 26, 88, hex('#d9b23c'));
      crate(px, 38, 94, hex('#c8493a'));
      crate(px, 62, 92, hex('#6fae4a'));
      crate(px, 74, 86, hex('#e6dcc0'));
      iso.face([0.1, 1.9, 30], [1.8, 0, 0], [0, -0.9, 13], (u) => (Math.floor(u * 8) % 2 ? hex('#efe6d0') : RED));
      iso.face([1.9, 1.9, 30], [0, -1.8, 0], [-0.9, 0, 13], (u) => shade(Math.floor(u * 8) % 2 ? hex('#efe6d0') : RED, 0.86));
      break;
    case 'storehouse':
      plinth(iso, 0.18, 7);
      gabled(iso, {
        m, z0: 7, tall: 28, rise: 16, over: 0.18, roof: 'tile', gable: KURA,
        left: (_u, _v, a, b) => (b < 11 ? shade(hex('#3f4756'), (a + b) % 8 < 1 || (a - b + 80) % 8 < 1 ? 1.7 : 1) : shade(KURA, 0.97 + grain(a, b) * 0.05)),
        right: (_u, _v, a, b) => (b < 11 ? shade(hex('#3f4756'), (a + b) % 8 < 1 || (a - b + 80) % 8 < 1 ? 1.45 : 0.85) : shade(KURA, 0.84 + grain(a, b) * 0.05)),
      });
      onWall(iso, 'left', m, 0.75, 1.25, 7, 27, doorway);
      onWall(iso, 'right', m, 0.8, 1.1, 24, 31, lattice);
      break;
    case 'studyHall':
      plinth(iso, 0.12, 4, WOOD);
      gabled(iso, { m, z0: 4, tall: 22, rise: 20, over: 0.26, roof: 'thatch', left: timbered(LIT, 3), right: timbered(DIM, 4) });
      onWall(iso, 'left', m, 0.35, 1.0, 5, 22, paperScreen);
      onWall(iso, 'left', m, 1.05, 1.6, 5, 22, paperScreen);
      onWall(iso, 'right', m, 0.35, 1.0, 5, 22, paperScreen);
      onWall(iso, 'right', m, 1.1, 1.6, 4, 23, dark);
      px.rect(9, 84, 3, 16, WOOD);
      px.rect(5, 80, 12, 9, hex('#f0e6c8'));
      px.rect(8, 82, 1, 5, hex('#33262a'));
      px.rect(11, 82, 3, 1, hex('#33262a'));
      px.rect(11, 85, 3, 1, hex('#33262a'));
      break;
    case 'dojo':
      plinth(iso, 0.08, 5);
      gabled(iso, { m: 0.2, z0: 5, tall: 23, rise: 21, over: 0.28, roof: 'tile', left: timbered(LIT, 2), right: timbered(DIM, 4), gable: WOOD });
      onWall(iso, 'left', 0.2, 0.6, 1.4, 5, 25, dark);
      onWall(iso, 'right', 0.2, 0.4, 1.0, 11, 23, lattice);
      onWall(iso, 'right', 0.2, 1.1, 1.65, 11, 23, lattice);
      for (const x of [78, 90]) {
        px.rect(x, 88, 2, 14, WOOD_DARK);
        px.blob(x + 1, 84, 4, 6, [hex('#d8b868'), hex('#b08c44'), hex('#8a6a32')]);
        px.line(x - 5, 84, x + 7, 82, hex('#b08c44'), 2);
        px.blob(x + 1, 76, 3, 3, [hex('#d8b868'), hex('#a5813c')]);
      }
      break;
    case 'stable':
      gabled(iso, { m: 0.18, tall: 23, rise: 15, roof: 'thatch', left: planks(WOOD, LIT), right: (u, v, a, b) => ((u * 3) % 1 < 0.12 ? shade(WOOD, 0.7) : v < 0.4 ? planks(WOOD, DIM)(u, v, a, b) : dark(0.5, v, a, b)) });
      onWall(iso, 'left', 0.18, 0.7, 1.3, 0, 19, doorway);
      for (const [x, y] of [[66, 85], [82, 77]]) {
        px.blob(x, y, 4, 5, [hex('#a06a3c'), hex('#7d4e2b'), hex('#5c3820')]);
        px.rect(x + 1, y - 1, 6, 4, hex('#7d4e2b'));
        px.rect(x - 3, y - 6, 2, 3, hex('#5c3820'));
        px.rect(x + 1, y - 2, 1, 1, hex('#1f1512'));
      }
      px.blob(24, 96, 11, 7, [hex('#e2c468'), hex('#c5a045'), hex('#9a7a34')], 0.2);
      break;
    case 'shrine': {
      plinth(iso, 0.3, 10);
      const beams: Paint = (u, v, a, b) => ((u * 3) % 1 < 0.14 || u > 0.95 || v > 0.86 || v < 0.1 ? shade(RED, 0.98) : shade(PLASTER, 0.95 + grain(a, b) * 0.06));
      gabled(iso, { m: 0.46, z0: 10, tall: 20, rise: 21, over: 0.36, roof: 'red', left: beams, right: (u, v, a, b) => { const c = beams(u, v, a, b); return c && shade(c, 0.84); }, gable: RED });
      onWall(iso, 'left', 0.46, 0.75, 1.25, 11, 27, dark);
      const [gx, gy] = iso.at(1, 0.36, 51);
      px.line(gx - 3, gy - 6, gx + 6, gy + 3, WOOD_DARK, 2);
      px.line(gx + 6, gy - 6, gx - 3, gy + 3, WOOD_DARK, 2);
      torii(px, 11, 95);
      break;
    }
  }
  px.outline();
  px.shadow(iso.anchor[0] + 7, iso.anchor[1] - 19, 41, 18);
  const [ax, ay] = iso.anchor;
  return { px, ax, ay };
}

function drawLantern(): Drawn {
  const px = new Pixels(34, 60);
  const s = (k: number): RGB => shade(STONE, k);
  px.rect(8, 50, 18, 6, s(0.85));
  px.rect(10, 46, 14, 4, s(1.05));
  px.rect(13, 32, 8, 14, s(0.92));
  px.rect(13, 32, 3, 14, s(1.15));
  px.rect(10, 29, 14, 3, s(1.05));
  px.rect(11, 20, 12, 9, s(0.8));
  px.rect(13, 22, 3, 5, hex('#f4d35e'));
  px.rect(18, 22, 3, 5, hex('#f4d35e'));
  for (let i = 0; i < 6; i++) px.rect(6 + i * 2, 19 - i * 2, 22 - i * 4, 2, s(1.12 - i * 0.03));
  px.rect(15, 3, 4, 5, s(1));
  px.outline([40, 44, 44]);
  px.shadow(18, 54, 15, 5);
  return { px, ax: 17, ay: 57 };
}

function drawTower(): Drawn {
  const px = new Pixels(56, 104);
  const legs: [number, number, number, number][] = [[14, 48, 8, 90], [40, 48, 48, 90], [27, 50, 27, 99], [27, 44, 27, 78]];
  for (const [a, b, c, d] of legs) px.line(a, b, c, d, shade(WOOD, 0.8), 3);
  px.line(10, 78, 28, 88, WOOD, 2);
  px.line(29, 88, 47, 78, shade(WOOD, 0.75), 2);
  px.line(12, 62, 28, 72, WOOD, 2);
  px.line(29, 72, 44, 62, shade(WOOD, 0.75), 2);
  for (let i = 0; i < 9; i++) px.rect(19, 50 + i * 5, 6, 1, shade(WOOD, 1.2));
  const deck = (x: number, y: number): RGB => shade(WOOD, x % 4 === 0 ? 0.65 : x < 28 ? 1.05 : 0.85 + (y % 5) * 0.01);
  for (let x = 9; x < 48; x++) {
    const drop = x < 28 ? (x - 9) * 0.5 : (47 - x) * 0.5;
    for (let y = 0; y < 14; y++) px.set(x, 34 + drop + y, deck(x, y));
  }
  for (const x of [11, 27, 45]) px.rect(x, 16, 2, 24, shade(WOOD, 0.75));
  for (let x = 4; x < 53; x++) {
    const t = x < 22 ? (22 - x) * 0.75 : (x - 22) * 0.42;
    for (let y = 0; y < 13; y++) px.set(x, 3 + t + y, shade(BOARD, x % 5 === 0 ? 0.6 : x < 22 ? 1.05 : 0.9));
  }
  px.outline();
  px.shadow(28, 90, 25, 10);
  return { px, ax: 28, ay: 100 };
}

// ---------------------------------------------------------------- nature

const tonesOf = (list: string[]): RGB[] => list.map(hex);
const BLOSSOM: Record<SeasonId, RGB[]> = {
  spring: tonesOf(['#ffe3e8', '#fbc0cc', '#ee9db0', '#cf7a92']),
  summer: tonesOf(['#a5cf5f', '#74ad45', '#4d8a3a', '#356a33']),
  autumn: tonesOf(['#f2b04a', '#e07a33', '#c4502c', '#8f3527']),
  winter: tonesOf(['#ffffff', '#e6eef4', '#c2d0dc', '#98a9ba']),
};
const NEEDLES: Record<SeasonId, RGB[]> = {
  spring: tonesOf(['#8cbf5a', '#578f45', '#39703c', '#264f34']),
  summer: tonesOf(['#7eb352', '#4f8740', '#346a39', '#234a31']),
  autumn: tonesOf(['#8fae52', '#5c8641', '#3d6838', '#294a30']),
  winter: tonesOf(['#f4f9fb', '#7fa38c', '#3f6b50', '#274738']),
};
const LEAVES: Record<SeasonId, RGB[]> = {
  spring: tonesOf(['#b9dc6c', '#83b84c', '#5a9540', '#3f7238']),
  summer: BLOSSOM.summer,
  autumn: tonesOf(['#f4cb55', '#dc9a34', '#b56a2b', '#834723']),
  winter: tonesOf(['#f7fafb', '#c9d3d6', '#8f8b84', '#6a5a4c']),
};
const BARK = tonesOf(['#a07850', '#7a5536', '#573a27']);

export type TreeKind = 'sakura' | 'pine' | 'cedar' | 'maple' | 'bamboo';

export function drawTree(kind: TreeKind, season: SeasonId, variant: number): Drawn {
  const px = new Pixels(76, 82);
  const cx = 38;
  const wob = (n: number, amp: number): number => (grain(n, variant * 31 + 7) - 0.5) * 2 * amp;
  if (kind === 'cedar') {
    px.rect(cx - 2, 58, 4, 18, BARK[1]);
    px.rect(cx - 2, 58, 1, 18, BARK[0]);
    const tiers = 5;
    for (let t = tiers - 1; t >= 0; t--) px.blob(cx + wob(t, 1.5), 20 + t * 9.5, 5 + t * 3.1, 9 + t * 0.6, NEEDLES[season], 0.28);
    px.blob(cx, 11, 3, 8, NEEDLES[season], 0.2);
  } else if (kind === 'maple') {
    px.line(cx, 75, cx + wob(1, 2), 48, BARK[1], 5);
    for (const [dx, dy, r] of [[-13, 44, 11], [13, 45, 11], [0, 48, 12], [-8, 33, 12], [9, 32, 12], [0, 24, 11]]) px.blob(cx + dx + wob(dx, 2), dy, r, r * 0.8, LEAVES[season], 0.3);
  } else if (kind === 'bamboo') {
    const cane = season === 'winter' ? tonesOf(['#b8cf9a', '#87a870']) : tonesOf(['#a9cf5e', '#6d9c3e']);
    const crown = season === 'winter' ? tonesOf(['#cfe0b4', '#9dbb7c', '#7a9a62']) : tonesOf(['#c3de6c', '#93bf4c', '#6c9a3c']);
    for (let i = 0; i < 5; i++) {
      const x = 19 + i * 9.5 + wob(i, 2);
      const foot = 74 - (i % 2) * 6;
      const top = 16 + (i % 3) * 7 + grain(i, variant) * 6;
      px.line(x, foot, x + wob(i + 9, 3), top, cane[i % 2], 3);
      for (let y = foot - 7; y > top + 16; y -= 8) px.rect(x - 1, y, 4, 1, shade(cane[1], 0.62));
      px.blob(x + 1, top + 8, 8, 10, crown, 0.42);
      px.blob(x + (i % 2 ? 6 : -5), top + 20, 6, 6, crown, 0.45);
    }
  } else if (kind === 'pine') {
    px.line(cx - 3, 75, cx + 5, 58, BARK[1], 5);
    px.line(cx + 5, 58, cx - 2, 42, BARK[1], 4);
    px.line(cx - 2, 42, cx + 2, 24, BARK[1], 3);
    px.line(cx + 2, 54, cx + 20, 50, BARK[1], 2);
    px.line(cx, 44, cx - 18, 38, BARK[1], 2);
    for (const [dx, dy, r] of [[0, 18, 15], [-20, 34, 13], [21, 36, 12], [22, 50, 12], [-20, 51, 12], [2, 44, 10]]) px.blob(cx + dx, dy, r, 7, NEEDLES[season], 0.25);
  } else {
    px.line(cx - 1, 75, cx + 1, 50, BARK[1], 6);
    px.line(cx + 1, 54, cx - 14, 40, BARK[1], 3);
    px.line(cx + 2, 52, cx + 15, 40, BARK[1], 3);
    for (const [dx, dy, r] of [[-23, 42, 11], [23, 42, 11], [-12, 46, 12], [12, 47, 12], [-17, 30, 13], [17, 30, 13], [0, 36, 14], [0, 20, 14]]) px.blob(cx + dx, dy, r, r * 0.8, BLOSSOM[season], 0.32);
  }
  px.outline([38, 34, 30], 0.6);
  px.shadow(cx + 2, 74, 20, 6);
  return { px, ax: cx, ay: 76 };
}

export function drawRock(variant: number, season: SeasonId): Drawn {
  const px = new Pixels(52, 46);
  const c = season === 'winter' ? hex('#b4bdc4') : STONE;
  const tones = [season === 'winter' ? hex('#ffffff') : shade(c, 1.25), c, shade(c, 0.78), shade(c, 0.55)];
  const w = grain(variant, 3);
  px.blob(20 + w * 4, 27, 15, 13 + w * 5, tones, 0.06);
  px.blob(34, 31, 12, 9 + w * 3, tones, 0.06);
  px.blob(14, 35, 9, 6, tones, 0.06);
  if (season !== 'winter') for (let i = 0; i < 9; i++) px.rect(9 + grain(i, variant) * 30, 16 + grain(i, variant + 5) * 20, 2, 1, hex('#7d9c4e'));
  px.outline([40, 42, 44], 0.7);
  px.shadow(27, 38, 21, 7);
  return { px, ax: 26, ay: 40 };
}
