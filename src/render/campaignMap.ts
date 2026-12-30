/** Japan and Tanah Melayu as a small pixel picture, redrawn when a province changes hands. */
import { COUNTIES, FAR_SHORE, HOME_AT, PEAKS, SEA_LANES, SHEET } from '../game/atlas';
import { CLANS, MELAYU_IDS, NEIGHBOURS } from '../game/data';
import { inReach, isAlly } from '../game/campaign';
import { clansOf } from '../game/rules';
import { hash2 } from '../game/rng';
import type { GameState, Land, ProvinceTerrain } from '../game/types';
import { ATLAS } from './atlasData';
import { grain, hex, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';

const LAND: Record<ProvinceTerrain, RGB> = { plain: hex('#a9bd68'), forest: hex('#7d9f58'), mountain: hex('#a49b84'), coast: hex('#c5bd84'), marsh: hex('#8ba884') };

/** The far country is greener. */
const FAR_LAND: Record<ProvinceTerrain, RGB> = { plain: hex('#9cc257'), forest: hex('#4f8f45'), mountain: hex('#8d9a66'), coast: hex('#d8cd8c'), marsh: hex('#7ba676') };
const known = new Map<Land, { stamp: string; url: string }>();

/** Provinces shown on each map. */
export const onMap = (s: GameState, land: Land): string[] => (land === 'melayu' ? MELAYU_IDS : clansOf(s));

const SEA = -1;
const ABROAD = -2;
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const read = new Map<Land, Int16Array>();

/** The county under every pixel, or SEA, or ABROAD. */
export function countiesOf(land: Land): Int16Array {
  const kept = read.get(land);
  if (kept) return kept;
  const { width, height, runs } = ATLAS[land];
  const out = new Int16Array(width * height);
  let i = 0;
  for (const [, ink, n] of runs.matchAll(/([a-zA-Z.*])(\d*)/g)) {
    const next = i + (n ? Number(n) : 1);
    out.fill(ink === '.' ? SEA : ink === '*' ? ABROAD : LETTERS.indexOf(ink), i, next);
    i = next;
  }
  read.set(land, out);
  return out;
}

export function campaignImage(s: GameState, land: Land = 'isles'): string {
  const far = land === 'melayu';
  const ids = onMap(s, land);
  const shown = new Set(ids);
  const standing = (id: string): number => (id === 'home' ? 1 : !shown.has(id) ? 0 : s.provinces[id].owned ? 1 : isAlly(s, id) ? 2 : s.provinces[id].tribute > 0 ? 3 : inReach(s, id) ? 4 : 0);
  const ground = far ? FAR_LAND : LAND;
  const stamp = `${s.lesson === null}${s.clanColour}${ids.map(standing).join('')}`;
  const last = known.get(land);
  if (last?.stamp === stamp) return last.url;

  const { width: W, height: H, counties } = ATLAS[land];
  const scale = W / SHEET[land][0];
  const county = countiesOf(land);
  const owners = counties.map((c) => Object.keys(COUNTIES).find((id) => COUNTIES[id].includes(c)) as string);
  const looks = owners.map((id) => {
    const state = standing(id);
    const base = ground[id === 'home' ? 'plain' : CLANS[id].terrain];
    const mine = hex(s.clanColour);
    return {
      id, state,
      face: state === 1 ? mix(base, mine, 0.42) : state === 0 ? mix(base, hex('#8f9a97'), 0.45) : base,
      rim: id === 'home' ? null : state === 1 ? mine : hex(CLANS[id].colour),
    };
  });
  const px = new Pixels(W, H);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? SEA : county[y * W + x]);
  const ownerAt = (x: number, y: number): string => { const c = at(x, y); return c === SEA ? 'sea' : c === ABROAD ? 'abroad' : owners[c]; };
  const FOAM = hex('#e8f0e2'), SHALLOW = hex('#8fc3cc'), SHELF = hex('#6fafc0'), CREST = hex('#76b4c6'), DEEP = hex('#5f9fb5'), OTHER = hex('#a9ada0'), BANK = hex('#6d5a42');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = at(x, y);
    if (c === SEA) {
      const shore = [1, 3, 6].findIndex((r) => at(x - r, y) !== SEA || at(x + r, y) !== SEA || at(x, y - r) !== SEA || at(x, y + r) !== SEA);
      const wave = (y + Math.round(Math.sin(x / 9) * 2)) % 14 === 0 && grain(x >> 3, y) > 0.55;
      px.set(x, y, shore === 0 ? FOAM : shore === 1 ? SHALLOW : shore === 2 ? SHELF : wave ? CREST : DEEP);
      continue;
    }
    if (c === ABROAD) { px.set(x, y, shade(OTHER, 0.96 + grain(x, y) * 0.08)); continue; }
    const { id, face, rim } = looks[c];
    let ink = shade(face, 0.94 + grain(x, y) * 0.12);
    const right = ownerAt(x + 1, y), below = ownerAt(x, y + 1);
    if (below === 'sea') ink = BANK;
    else if ((right !== id && right !== 'sea') || below !== id) ink = shade(ink, 0.42);
    else if (rim && (ownerAt(x + 2, y) !== id || ownerAt(x - 2, y) !== id || ownerAt(x, y + 2) !== id || ownerAt(x, y - 2) !== id)) ink = mix(ink, rim, 0.7);
    else if ((at(x + 1, y) !== c || at(x, y + 1) !== c) && (x + y) % 3) ink = shade(ink, 0.8);
    px.set(x, y, ink);
  }

  const palm = (x: number, y: number): void => {
    px.line(x, y, x + 1, y - 7, hex('#7c6244'), 1);
    for (const [dx, dy] of [[-5, -5], [-4, -9], [1, -11], [6, -8], [6, -4]]) px.line(x + 1, y - 8, x + 1 + dx, y + dy + 1, hex(dy < -7 ? '#6fa544' : '#3f7a38'), 1);
  };
  const peak = (x: number, y: number, tall: number, snow: number): void => {
    for (let r = 0; r < tall; r++) {
      px.rect(x - r, y - tall + r, r, 1, r < snow ? hex('#f3f5f5') : hex('#8b8478'));
      px.rect(x, y - tall + r, r + 1, 1, r < snow ? hex('#d4dbe0') : hex('#645d55'));
    }
  };
  // Woods, hills and paddies, scattered over whatever each province is made of.
  for (let gy = 0; gy * 15 < H; gy++) for (let gx = 0; gx * 17 < W; gx++) {
    const x = Math.round((gx + 0.2 + hash2(gx, gy, 5) * 0.6) * 17), y = Math.round((gy + 0.2 + hash2(gx, gy, 9) * 0.6) * 15);
    const c = at(x, y);
    if (c < 0 || hash2(gx, gy, 13) < 0.3 || [[-6, 0], [6, 0], [0, -8]].some(([dx, dy]) => ownerAt(x + dx, y + dy) !== owners[c])) continue;
    const terrain = owners[c] === 'home' ? 'plain' : CLANS[owners[c]].terrain;
    const k = Math.floor(hash2(gx, gy, 21) * 4);
    if (far && (terrain === 'coast' || terrain === 'forest' || k === 0)) palm(x, y);
    else if (terrain === 'mountain') peak(x, y, 7 + (k % 2) * 2, far ? 0 : 3);
    else if (terrain === 'forest') {
      px.rect(x, y - 2, 2, 3, hex('#5b3f28'));
      px.blob(x + 1, y - 5, 4, 4, [hex('#6f9a4a'), hex('#4f7a38'), hex('#3a5e2e')]);
    } else if (terrain === 'marsh') {
      px.rect(x - 4, y, 9, 2, hex('#6aa3a8'));
      px.rect(x - 2, y - 5, 1, 5, hex('#566f3a'));
      px.rect(x + 2, y - 4, 1, 4, hex('#566f3a'));
    } else if (terrain === 'plain') px.rect(x - 4, y, 9, 4, k % 2 ? hex('#d8c263') : hex('#8fb35a'));
  }
  // Fuji and Kinabalu.
  peak(Math.round(PEAKS[land][0] * scale), Math.round(PEAKS[land][1] * scale) + 6, 14, far ? 0 : 6);

  const road = (a: [number, number], b: [number, number]): void => {
    const n = Math.hypot(a[0] - b[0], a[1] - b[1]) * scale;
    for (let i = 0; i < n; i++) if (i % 5 < 3) {
      const x = Math.round((a[0] + (b[0] - a[0]) * (i / n)) * scale), y = Math.round((a[1] + (b[1] - a[1]) * (i / n)) * scale);
      px.rect(x, y, 2, 2, at(x, y) === SEA ? hex('#dfeee9') : hex('#6d5238'));
    }
  };
  const siteAt = (id: string): [number, number] => (id === 'home' ? HOME_AT : CLANS[id].at);
  for (const id of ids) for (const n of NEIGHBOURS[id]) if ((n === 'home' && !far) || (n < id && ids.includes(n))) {
    const bend = SEA_LANES[[id, n].sort().join(' ')];
    if (bend) { road(siteAt(id), bend); road(bend, siteAt(n)); } else road(siteAt(id), siteAt(n));
  }
  if (far) ship(px, 45 * scale, 9 * scale);
  else if (s.lesson === null) {
    // A green smudge on the horizon, and the ship that goes there.
    const [fx, fy] = [FAR_SHORE[0] * scale, FAR_SHORE[1] * scale];
    px.blob(fx, fy + 3, 27, 11, [hex('#e8f0e2')]);
    px.blob(fx, fy + 2, 24, 9, [hex('#a5c866'), hex('#7fae55'), hex('#5d8f49')], 0.1);
    for (const [dx, dy] of [[-15, 1], [-6, -2], [5, 0], [14, 3]]) palm(Math.round(fx + dx), Math.round(fy + dy));
    ship(px, fx - 46, fy + 3);
  }
  const url = px.toCanvas().toDataURL();
  known.set(land, { stamp, url });
  return url;
}

/** A small ship under sail. */
function ship(px: Pixels, x: number, y: number): void {
  x = Math.round(x);
  y = Math.round(y);
  px.rect(x - 9, y, 19, 3, hex('#6d4327'));
  px.rect(x - 7, y + 3, 15, 2, hex('#4c2e1c'));
  px.rect(x - 11, y - 2, 3, 3, hex('#8a5a36'));
  px.rect(x + 9, y - 2, 3, 3, hex('#8a5a36'));
  px.line(x, y - 17, x, y, hex('#4c2e1c'), 1);
  for (let j = 0; j < 13; j++) px.rect(x + 2, y - 16 + j, 3 + Math.floor(j * 0.7), 1, hex(j % 4 === 3 ? '#cdbb95' : '#f5ead0'));
  for (let j = 0; j < 9; j++) px.rect(x - 2 - Math.floor(j * 0.6), y - 12 + j, 1 + Math.floor(j * 0.6), 1, hex('#e3d3ac'));
  px.rect(x - 12, y + 6, 26, 1, hex('#dfeee9'));
}
