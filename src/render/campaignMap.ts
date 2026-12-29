/** The campaign islands as a small pixel picture, redrawn when a province changes hands. */
import { CLANS, HOME_AT, MELAYU_IDS, NEIGHBOURS } from '../game/data';
import { inReach, isAlly } from '../game/campaign';
import { clansOf } from '../game/rules';
import { hash2 } from '../game/rng';
import type { GameState, Land, ProvinceTerrain } from '../game/types';
import { grain, hex, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';

const SCALE = 5;
export const MAP_W = 100 * SCALE;
export const MAP_H = 64 * SCALE;

const LAND: Record<ProvinceTerrain, RGB> = { plain: hex('#a9bd68'), forest: hex('#7d9f58'), mountain: hex('#a49b84'), coast: hex('#c5bd84'), marsh: hex('#8ba884') };

/** The far country is greener. */
const FAR_LAND: Record<ProvinceTerrain, RGB> = { plain: hex('#9cc257'), forest: hex('#4f8f45'), mountain: hex('#8d9a66'), coast: hex('#d8cd8c'), marsh: hex('#7ba676') };
/** Where Tanah Melayu shows on the edge of the home map. */
export const FAR_SHORE: [number, number] = [91, 56];

const known = new Map<Land, { stamp: string; url: string }>();

/** Provinces shown on each map. */
export const onMap = (s: GameState, land: Land): string[] => (land === 'melayu' ? MELAYU_IDS : clansOf(s));

/** Smooth wandering offset, so borders look surveyed rather than ruled. */
const wobble = (x: number, y: number, k: number): number => {
  const gx = x / 22, gy = y / 22;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy;
  const at = (a: number, b: number): number => hash2(a, b, k);
  return ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy - 0.5) * 26;
};

export function campaignImage(s: GameState, land: Land = 'isles'): string {
  const far = land === 'melayu';
  const ids = onMap(s, land);
  const standing = (id: string): number => (s.provinces[id].owned ? 1 : isAlly(s, id) ? 2 : s.provinces[id].tribute > 0 ? 3 : inReach(s, id) ? 4 : 0);
  const ground = far ? FAR_LAND : LAND;
  const shoreline = far ? 66 : 37;
  const ragged = far ? 2.3 : 1;
  const stamp = `${s.lesson === null}${s.clanColour}${ids.map(standing).join('')}`;
  const last = known.get(land);
  if (last?.stamp === stamp) return last.url;

  const sites = [...(far ? [] : [{ at: HOME_AT, id: 'home' }]), ...ids.map((id) => ({ at: CLANS[id].at, id }))];
  const owner = new Int16Array(MAP_W * MAP_H).fill(-1);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const px = x + wobble(x, y, 31) * ragged + (grain(x >> 1, y >> 1) - 0.5) * 4, py = y + wobble(x, y, 47) * ragged;
    let best = Infinity, who = -1;
    for (let i = 0; i < sites.length; i++) {
      const dx = px - sites[i].at[0] * SCALE, dy = (py - sites[i].at[1] * SCALE) * 1.12;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; who = i; }
    }
    if (best < shoreline * shoreline) owner[y * MAP_W + x] = who;
  }

  const px = new Pixels(MAP_W, MAP_H);
  const mine = hex(s.clanColour);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? -1 : owner[y * MAP_W + x]);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const who = at(x, y);
    if (who < 0) {
      const shore = [2, 4, 7].findIndex((r) => at(x - r, y) >= 0 || at(x + r, y) >= 0 || at(x, y - r) >= 0 || at(x, y + r) >= 0);
      const wave = (y + Math.round(Math.sin(x / 9) * 2)) % 14 === 0 && grain(x >> 3, y) > 0.55;
      px.set(x, y, shore === 0 ? hex('#e8f0e2') : shore === 1 ? hex('#8fc3cc') : shore === 2 ? hex('#6fafc0') : wave ? hex('#76b4c6') : hex('#5f9fb5'));
      continue;
    }
    const id = sites[who].id;
    const terrain = id === 'home' ? 'plain' : CLANS[id].terrain;
    let c = shade(ground[terrain], 0.94 + grain(x, y) * 0.12);
    const state = id === 'home' ? 1 : standing(id);
    if (state === 1) c = mix(c, mine, 0.42);
    else if (state === 0) c = mix(c, hex('#8f9a97'), 0.45);
    const edge = at(x + 1, y) !== who || at(x, y + 1) !== who;
    const inner = !edge && (at(x + 2, y) !== who || at(x - 2, y) !== who || at(x, y + 2) !== who || at(x, y - 2) !== who);
    if (edge) c = shade(c, 0.42);
    else if (inner && id !== 'home') c = mix(c, state === 1 ? mine : hex(CLANS[id].colour), 0.7);
    if (at(x, y + 1) < 0) c = hex('#6d5a42');
    px.set(x, y, c);
  }
  const palm = (x: number, y: number): void => {
    px.line(x, y, x + 1, y - 7, hex('#7c6244'), 1);
    for (const [dx, dy] of [[-5, -5], [-4, -9], [1, -11], [6, -8], [6, -4]]) px.line(x + 1, y - 8, x + 1 + dx, y + dy + 1, hex(dy < -7 ? '#6fa544' : '#3f7a38'), 1);
  };
  // Mountains, woods, reeds and the roads between neighbours.
  const road = (a: [number, number], b: [number, number]): void => {
    const n = Math.hypot(a[0] - b[0], a[1] - b[1]) * SCALE;
    for (let i = 0; i < n; i++) if (i % 5 < 3) {
      const x = Math.round((a[0] + (b[0] - a[0]) * (i / n)) * SCALE), y = Math.round((a[1] + (b[1] - a[1]) * (i / n)) * SCALE);
      px.rect(x, y, 2, 2, at(x, y) < 0 ? hex('#dfeee9') : hex('#6d5238'));
    }
  };
  const siteAt = (id: string): [number, number] => (id === 'home' ? HOME_AT : CLANS[id].at);
  for (const id of ids) for (const n of NEIGHBOURS[id]) if ((n === 'home' && !far) || (n < id && ids.includes(n))) road(siteAt(id), siteAt(n));
  for (const id of ids) {
    const { terrain, at: [cx, cy] } = CLANS[id];
    for (let k = 0; k < (far ? 15 : 7); k++) {
      const spread = far ? 1.15 + (k % 3) * 0.5 : 1;
      const a = k * 0.9 + hash2(cx, cy, 3) * 6;
      const x = Math.round(cx * SCALE + Math.cos(a) * 24 * spread), y = Math.round(cy * SCALE + Math.sin(a) * 17 * spread);
      if (at(x, y) < 0 || sites[at(x, y)].id !== id) continue;
      if (far && (terrain === 'coast' || terrain === 'forest' || k % 4 === 0)) palm(x, y);
      else if (terrain === 'mountain') for (let r = 0; r < 9; r++) {
        px.rect(x - r, y - 9 + r, r, 1, r < 3 ? hex('#f3f5f5') : hex('#8b8478'));
        px.rect(x, y - 9 + r, r + 1, 1, r < 3 ? hex('#d4dbe0') : hex('#645d55'));
      } else if (terrain === 'forest') {
        px.rect(x, y - 2, 2, 3, hex('#5b3f28'));
        px.blob(x + 1, y - 5, 4, 4, [hex('#6f9a4a'), hex('#4f7a38'), hex('#3a5e2e')]);
      } else if (terrain === 'marsh') {
        px.rect(x - 4, y, 9, 2, hex('#6aa3a8'));
        px.rect(x - 2, y - 5, 1, 5, hex('#566f3a'));
        px.rect(x + 2, y - 4, 1, 4, hex('#566f3a'));
      } else if (terrain === 'plain') px.rect(x - 4, y, 9, 4, k % 2 ? hex('#d8c263') : hex('#8fb35a'));
    }
  }
  if (far) ship(px, 13 * SCALE, 52 * SCALE);
  else if (s.lesson === null) {
    // A green smudge on the horizon, and the ship that goes there.
    const [fx, fy] = [FAR_SHORE[0] * SCALE, FAR_SHORE[1] * SCALE];
    px.blob(fx, fy + 3, 27, 11, [hex('#e8f0e2')]);
    px.blob(fx, fy + 2, 24, 9, [hex('#a5c866'), hex('#7fae55'), hex('#5d8f49')], 0.1);
    for (const [dx, dy] of [[-15, 1], [-6, -2], [5, 0], [14, 3]]) palm(fx + dx, fy + dy);
    ship(px, fx - 46, fy + 3);
  }
  const url = px.toCanvas().toDataURL();
  known.set(land, { stamp, url });
  return url;
}

/** A small ship under sail. */
function ship(px: Pixels, x: number, y: number): void {
  px.rect(x - 9, y, 19, 3, hex('#6d4327'));
  px.rect(x - 7, y + 3, 15, 2, hex('#4c2e1c'));
  px.rect(x - 11, y - 2, 3, 3, hex('#8a5a36'));
  px.rect(x + 9, y - 2, 3, 3, hex('#8a5a36'));
  px.line(x, y - 17, x, y, hex('#4c2e1c'), 1);
  for (let j = 0; j < 13; j++) px.rect(x + 2, y - 16 + j, 3 + Math.floor(j * 0.7), 1, hex(j % 4 === 3 ? '#cdbb95' : '#f5ead0'));
  for (let j = 0; j < 9; j++) px.rect(x - 2 - Math.floor(j * 0.6), y - 12 + j, 1 + Math.floor(j * 0.6), 1, hex('#e3d3ac'));
  px.rect(x - 12, y + 6, 26, 1, hex('#dfeee9'));
}
