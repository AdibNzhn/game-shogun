/** The campaign islands as a small pixel picture, redrawn when a province changes hands. */
import { CLANS, HOME_AT, NEIGHBOURS } from '../game/data';
import { inReach, isAlly } from '../game/campaign';
import { clansOf } from '../game/rules';
import { hash2 } from '../game/rng';
import type { GameState, ProvinceTerrain } from '../game/types';
import { grain, hex, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';

const SCALE = 5;
export const MAP_W = 100 * SCALE;
export const MAP_H = 64 * SCALE;

const LAND: Record<ProvinceTerrain, RGB> = { plain: hex('#a9bd68'), forest: hex('#7d9f58'), mountain: hex('#a49b84'), coast: hex('#c5bd84'), marsh: hex('#8ba884') };

let known: { stamp: string; url: string } | null = null;

/** Smooth wandering offset, so borders look surveyed rather than ruled. */
const wobble = (x: number, y: number, k: number): number => {
  const gx = x / 22, gy = y / 22;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy;
  const at = (a: number, b: number): number => hash2(a, b, k);
  return ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy - 0.5) * 26;
};

export function campaignImage(s: GameState): string {
  const ids = clansOf(s);
  const standing = (id: string): number => (s.provinces[id].owned ? 1 : isAlly(s, id) ? 2 : s.provinces[id].tribute > 0 ? 3 : inReach(s, id) ? 4 : 0);
  const stamp = `${s.lesson === null}${s.clanColour}${ids.map(standing).join('')}`;
  if (known?.stamp === stamp) return known.url;

  const sites = [{ at: HOME_AT, id: 'home' }, ...ids.map((id) => ({ at: CLANS[id].at, id }))];
  const owner = new Int16Array(MAP_W * MAP_H).fill(-1);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const px = x + wobble(x, y, 31) + (grain(x >> 1, y >> 1) - 0.5) * 4, py = y + wobble(x, y, 47);
    let best = Infinity, who = -1;
    for (let i = 0; i < sites.length; i++) {
      const dx = px - sites[i].at[0] * SCALE, dy = (py - sites[i].at[1] * SCALE) * 1.12;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; who = i; }
    }
    if (best < 37 * 37) owner[y * MAP_W + x] = who;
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
    let c = shade(LAND[terrain], 0.94 + grain(x, y) * 0.12);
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
  // Mountains, woods, reeds and the roads between neighbours.
  const road = (a: [number, number], b: [number, number]): void => {
    const n = Math.hypot(a[0] - b[0], a[1] - b[1]) * SCALE;
    for (let i = 0; i < n; i++) if (i % 5 < 3) {
      const x = Math.round((a[0] + (b[0] - a[0]) * (i / n)) * SCALE), y = Math.round((a[1] + (b[1] - a[1]) * (i / n)) * SCALE);
      px.rect(x, y, 2, 2, at(x, y) < 0 ? hex('#dfeee9') : hex('#6d5238'));
    }
  };
  const siteAt = (id: string): [number, number] => (id === 'home' ? HOME_AT : CLANS[id].at);
  for (const id of ids) for (const n of NEIGHBOURS[id]) if (n === 'home' || (n < id && ids.includes(n))) road(siteAt(id), siteAt(n));
  for (const id of ids) {
    const { terrain, at: [cx, cy] } = CLANS[id];
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + hash2(cx, cy, 3) * 6;
      const x = Math.round(cx * SCALE + Math.cos(a) * 24), y = Math.round(cy * SCALE + Math.sin(a) * 17);
      if (at(x, y) < 0 || sites[at(x, y)].id !== id) continue;
      if (terrain === 'mountain') for (let r = 0; r < 9; r++) {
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
  known = { stamp, url: px.toCanvas().toDataURL() };
  return known.url;
}
