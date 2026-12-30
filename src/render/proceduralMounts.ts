/** What villagers ride about the village: smaller than the war horses, to sit well among the houses. */
import { hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import type { Drawn } from './proceduralBuildings';
import { drawWalker } from './proceduralFolk';
import { paste } from './gearArt';
import type { WalkerLook } from './proceduralFolk';

const INK: RGB = hex('#2c1f1f');
const GOLD: RGB = hex('#e6b93f');

interface Steed {
  px: Pixels;
  ax: number;
  ay: number;
  /** How far the rider's own picture moves to sit on its back. */
  dx: number;
  dy: number;
}

const COATS: Record<string, { coat: string; mane: string; cloth: string }> = {
  packPony: { coat: '#b98a55', mane: '#6b4526', cloth: '#7f8f4e' },
  bayHorse: { coat: '#8a4f2c', mane: '#2b1c18', cloth: '#a83a32' },
  greyCharger: { coat: '#b4b8bf', mane: '#5b606c', cloth: '#2f3f6d' },
  kudaBajau: { coat: '#a4683a', mane: '#3a241a', cloth: '#d9a62e' },
  mistStag: { coat: '#dfe3dc', mane: '#a9b7b4', cloth: '#5f9a94' },
};

/** The colour of a horse seen among others. */
export const coatOf = (mount: string | null): string | undefined => (mount ? COATS[mount]?.coat : undefined);

function steed(kind: string, step: number): Steed {
  const px = new Pixels(56, 58);
  const look = COATS[kind] ?? COATS.bayHorse;
  const coat = hex(look.coat), mane = hex(look.mane), cloth = hex(look.cloth);
  const stag = kind === 'mistStag';
  const pony = kind === 'packPony';
  for (const [x, dx, far] of [[13, step ? 2 : -1, 1], [30, step ? -2 : 1, 1], [16, step ? -2 : 1, 0], [33, step ? 2 : -1, 0]]) {
    px.line(x, 41, x + dx, 50, shade(coat, far ? 0.6 : 0.88), 3);
    px.rect(x + dx, 51, 4, 2, INK);
  }
  px.blob(24, 38, 13, 7, [shade(coat, 1.15), coat, shade(coat, 0.76)]);
  if (stag) px.rect(9, 33, 3, 4, hex('#ffffff'));
  else px.line(11, 35, 7, 46, mane, 3);
  // Neck, head and what grows on it.
  if (stag) {
    px.line(32, 34, 38, 21, coat, 6);
    px.blob(43, 22, 6, 4, [shade(coat, 1.12), coat, shade(coat, 0.8)]);
    px.rect(47, 23, 2, 2, shade(coat, 0.62));
    px.rect(39, 16, 2, 4, coat);
  } else {
    // A horse carries its head lower, and its long face slopes down.
    px.line(31, 33, 36, 25, coat, 7);
    px.line(38, 23, 45, 29, coat, 5);
    px.line(38, 23, 43, 26, shade(coat, 1.12), 2);
    px.rect(47, 31, 3, 3, shade(coat, 0.6));
    px.rect(38, 19, 2, 4, coat);
  }
  if (stag) {
    const horn = hex('#c7a86c');
    px.line(39, 16, 35, 6, horn, 2);
    px.line(37, 11, 32, 9, horn);
    px.line(41, 16, 45, 7, horn, 2);
    px.line(43, 11, 48, 9, horn);
    for (const [x, y] of [[17, 35], [20, 39], [30, 36], [27, 41]]) px.rect(x, y, 2, 1, hex('#ffffff'));
  } else px.line(36, 21, 30, 32, mane, 3);
  px.rect(43, stag ? 20 : 25, 1, 2, INK);
  // Saddle cloth, girth and reins; a pony carries panniers instead of trimmings.
  px.rect(18, 32, 11, pony ? 6 : 9, cloth);
  px.rect(18, pony ? 37 : 40, 11, 1, GOLD);
  px.line(stag ? 44 : 45, stag ? 24 : 32, 28, 32, hex('#6b2f26'));
  if (pony) {
    px.rect(10, 34, 8, 8, hex('#c9a05c'));
    px.rect(10, 34, 8, 2, hex('#e0bd7d'));
    px.rect(10, 38, 8, 1, hex('#8d6a38'));
  }
  px.outline(INK, 0.72);
  return { px, ax: 24, ay: 52, dx: 11, dy: 9 };
}

function elephant(step: number): Steed {
  const px = new Pixels(76, 74);
  const hide = hex('#8d8a93');
  const tones = [shade(hide, 1.18), hide, shade(hide, 0.76)];
  const s = step ? 2 : 0;
  for (const [x, dx, far] of [[18, s, 1], [40, -s, 1], [14, -s, 0], [36, s, 0]]) {
    px.line(x, 52, x + dx, 62, shade(hide, far ? 0.58 : 0.86), 7);
    px.rect(x + dx, 67, 7, 1, hex('#e9e0cc'));
  }
  px.blob(30, 45, 20, 14, tones, 0.04);
  px.line(11, 42, 8, 56, shade(hide, 0.7), 2);
  for (let i = 0; i < 24; i++) for (let j = 0; j < 17; j++) px.set(18 + i, 33 + j, j > 14 ? GOLD : i % 7 === 3 && j % 6 === 3 ? GOLD : shade(hex('#b8457c'), i < 7 ? 1.15 : i > 18 ? 0.78 : 1));
  px.blob(53, 38, 10, 11, tones, 0.04);
  const trunk = [[60, 42], [63, 49], [63, 56], [61 + step, 61], [65 + step, 62]];
  for (let i = 1; i < trunk.length; i++) px.line(trunk[i - 1][0], trunk[i - 1][1], trunk[i][0], trunk[i][1], shade(hide, 0.98 - i * 0.04), 6 - i);
  px.line(60, 48, 69, 50, hex('#fff6dc'), 2);
  px.blob(48, 40, 6, 10, [shade(hide, 1.05), shade(hide, 0.82), shade(hide, 0.62)]);
  px.rect(58, 36, 2, 2, INK);
  px.rect(50, 27, 9, 3, hex('#b8457c'));
  px.rect(50, 30, 9, 1, GOLD);
  px.outline(INK, 0.72);
  return { px, ax: 32, ay: 68, dx: 17, dy: 8 };
}

/** How much taller somebody is in the saddle. */
export const saddleHeight = (mount: string | null): number => (mount === 'gajah' ? 30 : mount ? 14 : 0);

const beastOf = (mount: string, step: number): Steed => (mount === 'gajah' ? elephant(step) : steed(mount, step));

/** The animal alone, waiting for its rider. */
export function drawMount(mount: string, step: number): Drawn {
  const s = beastOf(mount, step);
  s.px.shadow(s.ax, s.ay - 1, mount === 'gajah' ? 24 : 17, 4);
  return { px: s.px, ax: s.ax, ay: s.ay };
}

/** Somebody in the saddle. Their picture may stand well above the animal, spear and all. */
export function mounted(mount: string, step: number, rider: Pixels, dx: number, dy: number, leg: RGB): Drawn {
  const s = beastOf(mount, step);
  const over = 40;
  const px = new Pixels(s.px.w + 40, s.px.h + over);
  paste(px, s.px, 16, over);
  paste(px, rider, 16 + s.dx + dx, over + s.dy + dy);
  // One leg over the near side.
  px.rect(16 + s.dx + 14, over + s.dy + 26, 4, 6, leg);
  px.rect(16 + s.dx + 14, over + s.dy + 31, 6, 2, hex('#dcc090'));
  px.shadow(16 + s.ax, over + s.ay - 1, mount === 'gajah' ? 24 : 17, 4);
  return { px, ax: 16 + s.ax, ay: over + s.ay };
}

export function drawRider(look: WalkerLook, mount: string, step: number): Drawn {
  return mounted(mount, step, drawWalker({ ...look, pose: 'stand' }, true).px, -14, -22, shade(hex(look.robe), 0.5));
}
