/** Your own captains on the battlefield: the same person as in the village, in what they really carry and wear. */
import type { UnitClass } from '../game/types';
import { hasPicture, paintArmour, paintHorns, paintWeapon } from './gearArt';
import { hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import type { Drawn } from './proceduralBuildings';
import { paintHead } from './proceduralFolk';
import type { WalkerLook } from './proceduralFolk';
import { drawGajah } from './proceduralMelayu';
import { mounted } from './proceduralMounts';

const INK: RGB = hex('#2c1f1f');
const SIZE = 1.45;

/** Where each kind of weapon is held in a fight, from the captain's corner, and where it points. */
const GRIP: Record<UnitClass, [number, number, number, number]> = {
  militia: [13, 23, 0.92, -0.4], samurai: [16, 22, 0.8, -0.6], archer: [19, 18, 0, -1], gunner: [13, 18, 1, -0.07], ninja: [16, 22, 0.92, -0.4], cavalry: [16, 22, 0.8, -0.6], beast: [16, 22, 1, 0],
};

/** From the shoulders up to the hat, and down to the hem. Returns what must wait until the edges are inked. */
function upper(px: Pixels, l: WalkerLook, unit: UnitClass, house: RGB, ox: number, oy: number, deep: number): () => void {
  const robe = hex(l.robe), skin = hex(l.skin);
  for (let j = 0; j < deep; j++) for (let i = 0; i < 13; i++) px.set(ox + 3 + i, oy + 15 + j, shade(robe, i < 4 ? 1.18 : i > 9 ? 0.74 : 1));
  px.line(ox + 10, oy + 15, ox + 7, oy + 22, shade(robe, 1.5));
  if (l.armour) paintArmour(px, l.armour, ox + 3, oy + 15, 13, deep);
  // A sash in the clan's colour, tied at the back.
  px.rect(ox + 3, oy + 25, 13, 2, house);
  px.rect(ox + 1, oy + 26, 2, 6, shade(house, 0.8));
  paintHead(px, l, ox + 4, oy + 4);
  const [gx, gy, dx, dy] = GRIP[unit];
  return () => {
    if (l.weapon && hasPicture(l.weapon)) paintWeapon(px, l.weapon, ox + gx, oy + gy, dx, dy, SIZE);
    px.line(ox + 6, oy + 18, ox + gx - 3, oy + gy - 1, INK, 4);
    px.line(ox + 7, oy + 18, ox + gx - 3, oy + gy - 1, shade(robe, 0.9), 2);
    px.rect(ox + gx - 2, oy + gy - 1, 3, 3, skin);
    if (l.helmet && l.armour) paintHorns(px, l.armour, ox + 5, oy + 6);
  };
}

export function drawCaptain(l: WalkerLook, unit: UnitClass, mount: string | null, colour: string, step: number): Drawn {
  const house = hex(colour);
  if (mount === 'gajah') return drawGajah(colour, step, false, (px) => upper(px, l, unit, house, 39, 1, 14));
  const px = new Pixels(100, 104);
  const ox = 38, oy = 56;
  if (!mount) {
    const a = step ? 3 : 0;
    const leg = shade(hex(l.robe), 0.55);
    px.rect(ox + 3 - a, oy + 32, 5, 8, leg);
    px.rect(ox + 10 + a, oy + 32, 5, 8, shade(leg, 1.2));
    px.rect(ox + 3 - a, oy + 38, 4, 3, shade(house, 0.7));
    px.rect(ox + 11 + a, oy + 38, 4, 3, shade(house, 0.7));
    px.rect(ox + 2 - a, oy + 41, 6, 2, hex('#e8dcc0'));
    px.rect(ox + 10 + a, oy + 41, 6, 2, hex('#e8dcc0'));
  }
  const after = upper(px, l, unit, house, ox, oy, mount ? 18 : 20);
  px.outline(INK, 0.8);
  after();
  // Hips on the saddle.
  if (mount) return mounted(mount, step, px, 8 - ox + 1, -oy - 5, shade(hex(l.robe), 0.5));
  px.shadow(ox + 8, 98, 12, 3);
  return { px, ax: ox + 8, ay: 99 };
}
