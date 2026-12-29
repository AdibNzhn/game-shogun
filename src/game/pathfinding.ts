/**
 * A* over the layout's cost grids, with a path cache.
 *
 * Scratch arrays are allocated once and invalidated by a stamp, so a search costs
 * no garbage beyond its result. Paths are shared and must not be edited.
 */
import { TILES, WORLD, tileX, tileY } from './world';
import type { Layout } from './types';

const gScore = new Float32Array(TILES);
const cameFrom = new Int32Array(TILES);
const seen = new Uint32Array(TILES);
const closed = new Uint32Array(TILES);
const heap = new Int32Array(TILES * 4);
/** Score of each heap entry. Kept beside the entry because a tile can be queued twice. */
const heapF = new Float32Array(TILES * 4);
let stamp = 0;
const MAX_CACHED = 8000;

function push(size: number, node: number, f: number): number {
  let i = size;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heapF[up] <= f) break;
    heap[i] = heap[up];
    heapF[i] = heapF[up];
    i = up;
  }
  heap[i] = node;
  heapF[i] = f;
  return size + 1;
}

/** Drop `node` in at the top of a heap of `size` entries and let it sink. */
function siftDown(size: number, node: number, f: number): void {
  let i = 0;
  for (;;) {
    let kid = i * 2 + 1;
    if (kid >= size) break;
    if (kid + 1 < size && heapF[kid + 1] < heapF[kid]) kid++;
    if (heapF[kid] >= f) break;
    heap[i] = heap[kid];
    heapF[i] = heapF[kid];
    i = kid;
  }
  heap[i] = node;
  heapF[i] = f;
}

function search(cost: Uint8Array, height: Uint8Array, from: number, to: number): number[] | null {
  stamp++;
  const tx = tileX(to);
  const ty = tileY(to);
  const guess = (i: number): number => Math.abs(tileX(i) - tx) + Math.abs(tileY(i) - ty);
  gScore[from] = 0;
  cameFrom[from] = -1;
  seen[from] = stamp;
  let size = push(0, from, guess(from));
  while (size > 0) {
    const here = heap[0];
    size--;
    if (size > 0) siftDown(size, heap[size], heapF[size]);
    if (closed[here] === stamp) continue;
    closed[here] = stamp;
    if (here === to) {
      const path: number[] = [];
      for (let i = here; i !== from; i = cameFrom[i]) path.push(i);
      return path.reverse();
    }
    const x = tileX(here);
    for (let d = 0; d < 4; d++) {
      let next: number;
      if (d === 0) next = x > 0 ? here - 1 : -1;
      else if (d === 1) next = x < WORLD - 1 ? here + 1 : -1;
      else if (d === 2) next = here - WORLD;
      else next = here + WORLD;
      if (next < 0 || next >= TILES || cost[next] === 0 || closed[next] === stamp) continue;
      const climb = Math.abs(height[next] - height[here]);
      if (climb > 1) continue;
      const g = gScore[here] + cost[next] + climb;
      if (seen[next] === stamp && g >= gScore[next]) continue;
      seen[next] = stamp;
      gScore[next] = g;
      cameFrom[next] = here;
      // A better route to a queued tile is pushed again; the stale copy is skipped when popped.
      if (size < heap.length) size = push(size, next, g + guess(next));
    }
  }
  return null;
}

/**
 * Tiles from `from` (excluded) to `to` (included); empty when already there, null when unreachable.
 * `grid` picks who is walking: villagers cross grass, travellers keep to the road.
 */
export function findPath(layout: Layout, from: number, to: number, grid: 'walk' | 'road'): readonly number[] | null {
  if (from === to) return [];
  if (from < 0 || to < 0) return null;
  const cost = grid === 'walk' ? layout.walk : layout.road;
  if (cost[to] === 0) return null;
  const key = (from * TILES + to) * 2 + (grid === 'road' ? 1 : 0);
  const known = layout.paths.get(key);
  if (known !== undefined) return known;
  if (layout.paths.size >= MAX_CACHED) layout.paths.clear();
  const path = search(cost, layout.terrain.height, from, to);
  layout.paths.set(key, path);
  return path;
}
