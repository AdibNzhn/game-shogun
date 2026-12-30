/**
 * Draws the village.
 *
 * Ground is painted once per 14x14-tile chunk and season, then blitted. Trees, rocks
 * and buildings live in one depth-sorted list that is rebuilt only when the layout
 * changes; each frame culls it to the screen and merges in whoever is walking.
 */
import { saddleHeight } from './proceduralMounts';
import { CALLINGS } from '../game/callings';
import { BUILDINGS } from '../game/data';
import { folkOf, HEROES } from '../game/heroes';
import { hash2 } from '../game/rng';
import { darkness, seasonOf } from '../game/rules';
import { siteProblem } from '../game/commands';
import type { Building, BuildingId, Folk, GameState, GoodId, Layout, SeasonId, SimEvent, Traveller, Villager, WeatherId } from '../game/types';
import { GEAR, TRAVELLERS } from '../game/data';
import { Ground, inWorld, isRock, isTree, layoutOf, Overlay, PLOT, plotOf, PLOTS_ACROSS, sizeOf, tileAt, tileX, tileY, WORLD } from '../game/world';
import { iconImage } from './icons';
import { grain, hex, mix, Pixels, shade, TILE_H, TILE_W } from './pixels';
import type { RGB } from './pixels';
import { looksOf } from './proceduralFolk';
import type { Hat } from './proceduralFolk';
import type { Pose, WalkerLook } from './proceduralFolk';
import { FLIERS } from './proceduralPets';
import { unitClassOf } from '../game/villagers';
import type { Kit, Sprite, SpriteAtlas } from './spriteAtlas';

const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;
export const LIFT = 10;
const CHUNK = 14;
const CHUNKS = WORLD / CHUNK;
const CHUNK_HEAD = 34;
const CHUNK_BUDGET = 3;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;
/** How near the camera comes to somebody it was asked to find. */
const CLOSE = 2.6;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface VillageView {
  hover: number;
  /** Building being placed, road stroke, or a plain cursor. */
  tool: { kind: 'none' } | { kind: 'build'; id: BuildingId } | { kind: 'road'; line: number[]; bad: boolean } | { kind: 'clear'; tiles: number[]; bad: boolean } | { kind: 'move'; id: number | null };
  selectedBuilding: number | null;
  selectedVillager: number | null;
  /** Somebody the camera stays with, and since when. */
  track: { id: number; since: number } | null;
  hoverPlot: number;
  /** What is being placed faces left. */
  flip: boolean;
  weather: WeatherId;
  /** The state one step ago and how far we are past it, for smooth walking. */
  before: GameState;
  blend: number;
}

interface Static {
  depth: number;
  x: number;
  y: number;
  sprite: Sprite;
  building: Building | null;
  /** Where it stands: a building's top corner. */
  tile: number;
  dim: boolean;
}

interface Moving {
  depth: number;
  draw: () => void;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  icon: string | null;
  colour: string;
  born: number;
}

// ---------------------------------------------------------------- ground colours

interface GroundTones {
  grass: [RGB, RGB, RGB];
  road: RGB;
  water: RGB;
  fleck: RGB;
}
const TONES: Record<SeasonId, GroundTones> = {
  spring: { grass: [hex('#8fbe52'), hex('#80b148'), hex('#73a340')], road: hex('#d3ae74'), water: hex('#5aa3bd'), fleck: hex('#f3b9c8') },
  summer: { grass: [hex('#7bb048'), hex('#6da23f'), hex('#5f9438')], road: hex('#d6b077'), water: hex('#4b9bb8'), fleck: hex('#f1df7a') },
  autumn: { grass: [hex('#b8a44c'), hex('#aa9443'), hex('#9a843c')], road: hex('#c99f69'), water: hex('#558fa6'), fleck: hex('#d5702f') },
  winter: { grass: [hex('#f0f5f7'), hex('#e2eaef'), hex('#d3dee6')], road: hex('#c8b79c'), water: hex('#7fb0c6'), fleck: hex('#b9c9d3') },
};
const MIST: RGB = hex('#a9b7b4');
const SOIL: RGB = hex('#8a5f3c');

/** World tile coordinates to unscaled screen pixels at ground level zero. */
export const project = (x: number, y: number): [number, number] => [(x - y) * HALF_W, (x + y) * HALF_H];

export class VillageRenderer {
  readonly camera: Camera;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly chunks = new Map<number, { canvas: HTMLCanvasElement; stamp: string }>();
  private stamps: { tiles: Uint8Array; plots: string; season: SeasonId; list: string[] } | null = null;
  private statics: Static[] = [];
  private readonly masks = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
  /** Buildings by id, for finding a worker's bench. */
  private sites = new Map<number, Building>();
  private staticsFor: { layout: Layout; season: SeasonId; art: number; stages: string } | null = null;
  private floaters: Floater[] = [];
  private readonly motes = Array.from({ length: 70 }, (_, i) => ({ x: hash2(i, 1, 9), y: hash2(i, 2, 9), s: 0.6 + hash2(i, 3, 9) * 0.8 }));
  private readonly glow: HTMLCanvasElement;
  private readonly halves = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
  private far = false;
  /** The picked-out villager, drawn again over everything so that no crowd or roof hides them. */
  private focus: { x: number; y: number; top: number; name: string; draw: (() => void) | null } | null = null;
  private lastDraw = 0;
  private artRev = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Numbers for the performance read-out. */
  stats = { statics: 0, drawn: 0, chunks: 0 };

  constructor(readonly canvas: HTMLCanvasElement, private readonly atlas: SpriteAtlas) {
    this.ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
    const [x, y] = project(40, 42.5);
    this.camera = { x, y, zoom: 2 };
    this.glow = document.createElement('canvas');
    this.glow.width = this.glow.height = 96;
    const g = this.glow.getContext('2d') as CanvasRenderingContext2D;
    const fade = g.createRadialGradient(48, 48, 2, 48, 48, 48);
    fade.addColorStop(0, 'rgba(255,214,130,.62)');
    fade.addColorStop(0.45, 'rgba(255,186,92,.24)');
    fade.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 96, 96);
  }

  /** Forget prepared pictures after the art setting changes. */
  artChanged(): void {
    this.artRev++;
    this.staticsFor = null;
  }

  // -------------------------------------------------------------- camera

  private get dpr(): number {
    return this.canvas.width / Math.max(1, this.canvas.clientWidth);
  }

  resize(): void {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  pan(dx: number, dy: number): void {
    this.camera.x -= dx / this.camera.zoom;
    this.camera.y -= dy / this.camera.zoom;
    this.clamp();
  }

  zoomAt(factor: number, sx: number, sy: number): void {
    const before = this.toWorldPx(sx, sy);
    this.camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camera.zoom * factor));
    const after = this.toWorldPx(sx, sy);
    this.camera.x += before[0] - after[0];
    this.camera.y += before[1] - after[1];
    this.clamp();
  }

  centreOn(x: number, y: number): void {
    [this.camera.x, this.camera.y] = project(x + 0.5, y + 0.5);
    this.clamp();
  }

  /** Glide towards somebody, near enough to tell them from their neighbours. */
  private chase(s: GameState, view: VillageView, layout: Layout, now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.lastDraw) / 1000));
    this.lastDraw = now;
    const v = view.track && s.villagers.find((o) => o.id === view.track?.id);
    if (!v) return;
    const at = this.seatOf(v, this.eased(view, v)) ?? this.doorOf(s, v);
    const [x, y] = project(at.x + 0.5, at.y + 0.5);
    const k = this.calm.matches ? 1 : 1 - Math.exp(-dt * 7);
    const { camera } = this;
    camera.x += (x - camera.x) * k;
    camera.y += (y - 14 - layout.terrain.height[tileAt(Math.round(at.x), Math.round(at.y))] * LIFT - camera.y) * k;
    // Only on arrival: after that the wheel is the player's.
    if (now - (view.track?.since ?? 0) < 900 && camera.zoom < CLOSE) camera.zoom += (CLOSE - camera.zoom) * k;
    this.clamp();
  }

  /** The building somebody is inside, or where they stand. */
  private doorOf(s: GameState, v: Villager): { x: number; y: number; building: Building | null } {
    let b = v.task.kind === 'work' && v.workId !== null ? this.sites.get(v.workId) : undefined;
    if (!b && v.task.kind === 'rest') {
      let least = 3.5;
      for (const o of s.buildings) {
        if (!BUILDINGS[o.kind].beds) continue;
        const half = BUILDINGS[o.kind].size / 2 - 0.5;
        const d = Math.hypot(o.x + half - v.x, o.y + half - v.y);
        if (d < least) { least = d; b = o; }
      }
    }
    if (!b) return { x: v.x, y: v.y, building: null };
    const half = BUILDINGS[b.kind].size / 2 - 0.5;
    return { x: b.x + half, y: b.y + half, building: b };
  }

  private clamp(): void {
    const edge = WORLD * HALF_W;
    this.camera.x = Math.max(-edge, Math.min(edge, this.camera.x));
    this.camera.y = Math.max(0, Math.min(WORLD * TILE_H, this.camera.y));
  }

  private toWorldPx(sx: number, sy: number): [number, number] {
    const { x, y, zoom } = this.camera;
    return [x + (sx - this.canvas.clientWidth / 2) / zoom, y + (sy - this.canvas.clientHeight / 2) / zoom];
  }

  /** Tile under a point on the canvas, taking raised ground into account; -1 off the map. */
  pick(sx: number, sy: number, layout: Layout): number {
    const [px, py] = this.toWorldPx(sx, sy);
    for (let h = 2; h >= 0; h--) {
      const gy = py + h * LIFT;
      const x = Math.floor((px / HALF_W + gy / HALF_H) / 2);
      const y = Math.floor((gy / HALF_H - px / HALF_W) / 2);
      if (inWorld(x, y) && layout.terrain.height[tileAt(x, y)] === h) return tileAt(x, y);
    }
    return -1;
  }

  /** The building, tree or rock whose picture is under a point. They stand taller than the tile they are on. */
  pickThing(sx: number, sy: number): { tile: number; building: Building | null } | null {
    const [px, py] = this.toWorldPx(sx, sy);
    for (let k = this.statics.length - 1; k >= 0; k--) {
      const o = this.statics[k];
      const x = Math.floor(px - o.x + o.sprite.ax), y = Math.floor(py - o.y + o.sprite.ay);
      if (x >= 0 && y >= 0 && x < o.sprite.image.width && y < o.sprite.image.height && this.solid(o.sprite.image, x, y)) return { tile: o.tile, building: o.building };
    }
    return null;
  }

  /** False for the empty parts of a picture and its soft shadow. */
  private solid(image: HTMLCanvasElement, x: number, y: number): boolean {
    let data = this.masks.get(image);
    if (!data) {
      data = (image.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, image.width, image.height).data;
      this.masks.set(image, data);
    }
    return data[(y * image.width + x) * 4 + 3] > 150;
  }

  /** Plot under a point, whatever the ground height; -1 off the map. */
  pickPlot(sx: number, sy: number): number {
    const [px, py] = this.toWorldPx(sx, sy);
    const x = Math.floor((px / HALF_W + py / HALF_H) / 2);
    const y = Math.floor((py / HALF_H - px / HALF_W) / 2);
    return inWorld(x, y) ? plotOf(x, y) : -1;
  }

  /** Visible corners in tile coordinates, for the minimap. */
  viewCorners(): [number, number][] {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    return ([[0, 0], [w, 0], [w, h], [0, h]] as const).map(([sx, sy]) => {
      const [px, py] = this.toWorldPx(sx, sy);
      return [(px / HALF_W + py / HALF_H) / 2, (py / HALF_H - px / HALF_W) / 2];
    });
  }

  // -------------------------------------------------------------- ground chunks

  /** One short string per chunk that changes when its picture would. */
  private stampChunks(s: GameState, season: SeasonId): string[] {
    const plots = s.plots.map(Number).join('');
    if (this.stamps && this.stamps.tiles === s.tiles && this.stamps.plots === plots && this.stamps.season === season) return this.stamps.list;
    const list: string[] = [];
    for (let cy = 0; cy < CHUNKS; cy++) for (let cx = 0; cx < CHUNKS; cx++) {
      let h = 17;
      for (let y = cy * CHUNK - 1; y <= (cy + 1) * CHUNK; y++) for (let x = cx * CHUNK - 1; x <= (cx + 1) * CHUNK; x++) {
        h = (Math.imul(h, 31) + (inWorld(x, y) ? s.tiles[tileAt(x, y)] === Overlay.road ? 1 : 0 : 7)) | 0;
      }
      list.push(`${s.seed}:${season}:${s.plots[plotOf(cx * CHUNK, cy * CHUNK)] ? 1 : 0}:${h}`);
    }
    this.stamps = { tiles: s.tiles, plots, season, list };
    return list;
  }

  private paintChunk(s: GameState, layout: Layout, season: SeasonId, cx: number, cy: number): HTMLCanvasElement {
    const px = new Pixels(CHUNK * TILE_W, CHUNK * TILE_H + CHUNK_HEAD + 14);
    const { ground, height } = layout.terrain;
    const tones = TONES[season];
    const locked = !s.plots[plotOf(cx * CHUNK, cy * CHUNK)];
    const veil = (c: RGB): RGB => (locked ? mix(c, MIST, 0.6) : c);
    const isRoad = (x: number, y: number): boolean => (inWorld(x, y) ? s.tiles[tileAt(x, y)] === Overlay.road : y === 42);
    const isWater = (x: number, y: number): boolean => inWorld(x, y) && ground[tileAt(x, y)] === Ground.water;
    const level = (x: number, y: number): number => (inWorld(x, y) ? height[tileAt(x, y)] : -1);

    for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) {
      const x = cx * CHUNK + tx, y = cy * CHUNK + ty;
      const h = level(x, y);
      const ox = (tx - ty) * HALF_W + CHUNK * HALF_W;
      const oy = (tx + ty) * HALF_H + CHUNK_HEAD - h * LIFT;
      const water = isWater(x, y);
      const road = isRoad(x, y);
      const bridge = water && road;
      const n = { w: isRoad(x - 1, y), e: isRoad(x + 1, y), n: isRoad(x, y - 1), s: isRoad(x, y + 1) };
      const wet = { w: isWater(x - 1, y), e: isWater(x + 1, y), n: isWater(x, y - 1), s: isWater(x, y + 1) };
      const alongX = n.w || n.e;

      // Bare earth where the next tile down is lower.
      for (const [drop, right] of [[h - level(x, y + 1), false], [h - level(x + 1, y), true]] as const) {
        for (let i = 0; drop > 0 && i < HALF_W; i++) {
          const sx = right ? ox + i : ox - HALF_W + i;
          const top = right ? oy + TILE_H - Math.floor(i / 2) : oy + HALF_H + Math.floor(i / 2);
          for (let j = 0; j < drop * LIFT; j++) {
            const c = j < 2 ? tones.grass[2] : shade(SOIL, (right ? 0.72 : 0.95) + (grain(sx + x * 7, j + y * 5) - 0.5) * 0.3);
            px.set(sx, top + j, veil(c));
          }
        }
      }

      for (let sy = 0; sy < TILE_H; sy++) {
        const half = sy < HALF_H ? (sy + 1) * 2 : (TILE_H - sy) * 2;
        for (let sx = -half; sx < half; sx++) {
          const u = ((sx + 0.5) / HALF_W + (sy + 0.5) / HALF_H) / 2;
          const v = ((sy + 0.5) / HALF_H - (sx + 0.5) / HALF_W) / 2;
          const wx = (x - y) * HALF_W + sx + 4096, wy = (x + y) * HALF_H + sy;
          const g = grain(wx, wy);
          const patch = hash2(Math.floor((x + u) * 1.7), Math.floor((y + v) * 1.7), 5);
          let c: RGB = tones.grass[(patch + (g - 0.5) * 0.5) * 3 | 0] ?? tones.grass[1];
          const rough = 0.1 + grain(wx >> 1, wy) * 0.08;

          if (water) {
            const bank = Math.min(wet.w || !inWorld(x - 1, y) ? 9 : u, wet.e || !inWorld(x + 1, y) ? 9 : 1 - u, wet.n || !inWorld(x, y - 1) ? 9 : v, wet.s || !inWorld(x, y + 1) ? 9 : 1 - v);
            if (bank < rough * 0.8) c = shade(SOIL, 0.8 + g * 0.25);
            else if (bank < rough * 0.8 + 0.09) c = mix(tones.water, [255, 255, 255], 0.55);
            else c = shade(tones.water, 0.94 + (grain(wx >> 2, wy) > 0.86 ? 0.16 : 0) + (bank < 0.35 ? 0.06 : 0));
            if (season === 'winter' && bank < 0.45 && bank >= rough && g > 0.35) c = hex('#dcebf1');
          } else if (road) {
            const side = Math.min(n.w ? 9 : u, n.e ? 9 : 1 - u, n.n ? 9 : v, n.s ? 9 : 1 - v);
            // Inner corners of a bend round off too.
            if (side > rough) {
              c = shade(tones.road, 0.94 + (g > 0.88 ? -0.16 : g < 0.1 ? 0.1 : 0) + (grain(wx >> 3, wy >> 1) - 0.5) * 0.07);
              if (side < rough + 0.06) c = shade(c, 0.88);
            }
          } else if (g > 0.9975) c = tones.fleck;
          else if (g > 0.984 && season !== 'winter') c = shade(c, 0.8);
          px.set(ox + sx, oy + sy, veil(c));

          if (bridge) {
            const across = alongX ? v : u;
            const along = alongX ? u : v;
            if (across > 0.1 && across < 0.9) {
              const board = Math.floor(along * 7);
              const deck = along * 7 - board < 0.16 ? hex('#5e3d24') : shade(hex('#a3733f'), 0.86 + grain(board + x * 7 + y * 3, 2) * 0.26);
              px.set(ox + sx, oy + sy - 3, veil(deck));
            }
          }
        }
      }
      if (bridge) {
        // Handrails on both sides of the deck.
        for (const edge of [0.12, 0.88]) for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          const [u, v] = alongX ? [t, edge] : [edge, t];
          const rx = ox + (u - v) * HALF_W, ry = oy + (u + v) * HALF_H - 3;
          px.rect(Math.round(rx), Math.round(ry) - 7, 1, 2, veil(hex('#8d6238')));
          if (k % 8 === 0) px.rect(Math.round(rx), Math.round(ry) - 8, 2, 9, veil(hex('#5e3d24')));
        }
      }
    }
    return px.toCanvas();
  }

  // -------------------------------------------------------------- standing things

  private rebuildStatics(s: GameState, layout: Layout, season: SeasonId): void {
    const { terrain } = layout;
    const list: Static[] = [];
    this.sites = new Map(s.buildings.map((b) => [b.id, b]));
    for (let y = 0; y < WORLD; y++) for (let x = 0; x < WORLD; x++) {
      const i = tileAt(x, y);
      const tree = isTree(terrain, s.tiles, i);
      if (!tree && !isRock(terrain, s.tiles, i)) continue;
      const roll = hash2(x, y, s.seed + 3);
      const variant = Math.floor(hash2(x, y, s.seed + 4) * 3);
      const grove = hash2(Math.floor(x / 9), Math.floor(y / 9), s.seed + 6);
      const sprite = !tree ? this.atlas.rock(variant, season)
        : grove > 0.72 ? this.atlas.tree('bamboo', season, variant)
          : roll < 0.55 ? this.atlas.tree('cedar', season, variant) : this.atlas.tree('maple', season, variant);
      const [px, py] = project(x + 0.5, y + 0.5);
      list.push({ depth: x + y + 1, x: Math.round(px + (roll - 0.5) * 10), y: Math.round(py + 3 + (variant - 1) * 3 - terrain.height[i] * LIFT), sprite, building: null, tile: i, dim: !s.plots[plotOf(x, y)] });
    }
    for (const b of s.buildings) {
      const sprite = this.spriteFor(b, season);
      const [px, py] = this.footOf(b, sprite);
      list.push({ depth: b.x + b.y + sizeOf(b.kind), x: px, y: py - terrain.height[tileAt(b.x, b.y)] * LIFT, sprite, building: b, tile: tileAt(b.x, b.y), dim: false });
    }
    this.statics = list.sort((a, b) => a.depth - b.depth || a.y - b.y);
  }

  private spriteFor(b: Building, season: SeasonId): Sprite {
    const sprite = this.atlas.building(b.kind, season, b.crop ? cropStage(b) : 0, b.crop ?? 'rice');
    return b.flip ? this.atlas.mirrored(sprite) : sprite;
  }

  /** Where a building's anchor pixel goes, centring sheet art on its footprint. */
  private footOf(b: { kind: BuildingId; x: number; y: number }, sprite: Sprite): [number, number] {
    const size = sizeOf(b.kind);
    if (size === 1) {
      const [x, y] = project(b.x + 0.5, b.y + 0.5);
      return [Math.round(x), Math.round(y + (b.kind === 'watchtower' ? 11 : 6))];
    }
    const [x, y] = project(b.x + size, b.y + size);
    if (!sprite.fromSheet) return [x, y];
    const mx = Math.max(0, (size - (sprite.w - sprite.ax) / HALF_W) / 2);
    const my = Math.max(0, (size - sprite.ax / HALF_W) / 2);
    return [Math.round(x + (my - mx) * HALF_W), Math.round(y - (mx + my) * HALF_H)];
  }

  // -------------------------------------------------------------- events

  note(events: SimEvent[], now: number): void {
    for (const e of events) {
      if (this.floaters.length > 46) break;
      if (e.kind === 'sale') this.floaters.push({ x: e.x + 1, y: e.y + 1, text: `+${e.coins}`, icon: 'coins', colour: '#ffe28a', born: now });
      else if (e.kind === 'made' && e.qty > 0) this.floaters.push({ x: e.x + 1, y: e.y + 1, text: `${e.qty}`, icon: e.good, colour: '#ffffff', born: now });
      else if (e.kind === 'levelUp') this.floaters.push({ x: e.x, y: e.y, text: `${e.name} level up`, icon: null, colour: '#a8f0c0', born: now });
    }
  }

  // -------------------------------------------------------------- the frame

  draw(s: GameState, view: VillageView, now: number): void {
    this.resize();
    const { ctx, camera } = this;
    const layout = layoutOf(s);
    this.chase(s, view, layout, now);
    const season = seasonOf(s.day);
    const scale = camera.zoom * this.dpr;
    const w = this.canvas.width / scale, h = this.canvas.height / scale;
    const left = camera.x - w / 2, top = camera.y - h / 2;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = season === 'winter' ? '#90a7b3' : '#7f9c98';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // Whole device pixels keep neighbouring chunks from showing a seam.
    ctx.setTransform(scale, 0, 0, scale, Math.round(-left * scale), Math.round(-top * scale));
    this.far = scale <= 0.75;
    // At exactly half size the copies land pixel for pixel.
    ctx.imageSmoothingEnabled = scale < 1 && scale !== 0.5;

    this.drawGround(s, layout, season, left, top, w, h, now);

    // Crops are the only standing things that change without a new layout.
    let stages = '';
    for (const b of s.buildings) if (b.crop) stages += cropStage(b);
    const was = this.staticsFor;
    if (!was || was.layout !== layout || was.season !== season || was.art !== this.artRev || was.stages !== stages) {
      this.rebuildStatics(s, layout, season);
      this.staticsFor = { layout, season, art: this.artRev, stages };
    }

    this.drawMarks(s, layout, view);
    const inView = (x: number, y: number, m = 70): boolean => x > left - m && x < left + w + m && y > top - 20 && y < top + h + 120;
    const movers = this.collectMovers(s, layout, inView, view, now);
    let m = 0;
    let drawn = 0;
    for (const o of this.statics) {
      if (!inView(o.x, o.y)) continue;
      while (m < movers.length && movers[m].depth < o.depth) movers[m++].draw();
      ctx.globalAlpha = o.dim || (o.building && view.tool.kind === 'move' && o.building.id === view.tool.id) ? 0.32 : 1;
      this.blit(o.sprite.image, o.x - o.sprite.ax, o.y - o.sprite.ay);
      drawn++;
      if (o.building && o.building.level > 1) this.drawLevel(o);
    }
    ctx.globalAlpha = 1;
    while (m < movers.length) movers[m++].draw();
    this.stats = { statics: this.statics.length, drawn: drawn + movers.length, chunks: this.chunks.size };

    this.drawGhost(s, layout, view, season);
    this.drawPlots(s, view);
    this.drawNight(s, inView, left, top, w, h);
    this.drawBadges(s, layout, inView, now);
    this.drawFloaters(layout, now);
    this.drawFocus(s, layout, view, left, top, w, h, now);
    this.drawWeather(season, view.weather, now);
  }

  private drawGround(s: GameState, layout: Layout, season: SeasonId, left: number, top: number, w: number, h: number, now: number): void {
    const stamps = this.stampChunks(s, season);
    let budget = CHUNK_BUDGET;
    const cw = CHUNK * TILE_W, ch = CHUNK * TILE_H + CHUNK_HEAD + 14;
    for (let cy = 0; cy < CHUNKS; cy++) for (let cx = 0; cx < CHUNKS; cx++) {
      const x = (cx - cy) * CHUNK * HALF_W - CHUNK * HALF_W;
      const y = (cx + cy) * CHUNK * HALF_H - CHUNK_HEAD;
      if (x > left + w || x + cw < left || y > top + h || y + ch < top) continue;
      const id = cy * CHUNKS + cx;
      let chunk = this.chunks.get(id);
      if (!chunk || (chunk.stamp !== stamps[id] && budget > 0)) {
        budget--;
        chunk = { canvas: this.paintChunk(s, layout, season, cx, cy), stamp: stamps[id] };
        this.chunks.set(id, chunk);
      }
      this.blit(chunk.canvas, x, y);
    }
    // Glints that drift down the river.
    if (this.camera.zoom < 1) return;
    this.ctx.fillStyle = 'rgba(255,255,255,.55)';
    const t = now / 1000;
    for (let y = 0; y < WORLD; y++) for (let x = 40; x < 60; x++) {
      if (layout.terrain.ground[tileAt(x, y)] !== Ground.water || !s.plots[plotOf(x, y)] || s.tiles[tileAt(x, y)] === Overlay.road) continue;
      const phase = (t * 0.22 + hash2(x, y, 3)) % 1;
      const [px, py] = project(x + 0.3 + hash2(x, y, 4) * 0.4, y + phase);
      if (px < left || px > left + w || py < top || py > top + h) continue;
      if (phase > 0.15 && phase < 0.85) this.ctx.fillRect(Math.round(px), Math.round(py), 5, 1);
    }
  }

  /** Draw an image, from a half-size copy when zoomed far out: quicker, and it shimmers less. */
  private blit(image: HTMLCanvasElement, x: number, y: number): void {
    if (!this.far) {
      this.ctx.drawImage(image, x, y);
      return;
    }
    let half = this.halves.get(image);
    if (!half) {
      half = document.createElement('canvas');
      half.width = Math.ceil(image.width / 2);
      half.height = Math.ceil(image.height / 2);
      (half.getContext('2d') as CanvasRenderingContext2D).drawImage(image, 0, 0, image.width / 2, image.height / 2);
      this.halves.set(image, half);
    }
    this.ctx.drawImage(half, x, y, half.width * 2, half.height * 2);
  }

  private diamond(x: number, y: number, size: number, lift: number, fill: string | null, stroke: string | null): void {
    const { ctx } = this;
    const [ax, ay] = project(x, y);
    const up = lift * LIFT;
    ctx.beginPath();
    ctx.moveTo(ax, ay - up);
    ctx.lineTo(ax + size * HALF_W, ay + size * HALF_H - up);
    ctx.lineTo(ax, ay + size * TILE_H - up);
    ctx.lineTo(ax - size * HALF_W, ay + size * HALF_H - up);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private drawMarks(s: GameState, layout: Layout, view: VillageView): void {
    const { height } = layout.terrain;
    const b = s.buildings.find((o) => o.id === view.selectedBuilding);
    if (b) this.diamond(b.x, b.y, sizeOf(b.kind), height[tileAt(b.x, b.y)], 'rgba(255,240,170,.35)', '#fff3b0');
    if (view.tool.kind === 'road') {
      for (const i of view.tool.line) this.diamond(tileX(i), tileY(i), 1, height[i], view.tool.bad ? 'rgba(214,60,48,.45)' : 'rgba(255,232,170,.6)', null);
    }
    if (view.tool.kind === 'move' && view.hover >= 0) {
      const over = view.tool.id === null ? s.buildings.find((o) => o.id === layout.occupied[view.hover]) : undefined;
      if (over) this.diamond(over.x, over.y, sizeOf(over.kind), height[tileAt(over.x, over.y)], 'rgba(255,240,170,.45)', '#fff3b0');
      if (over || view.tool.id !== null) return;
    }
    if (view.hover >= 0 && view.tool.kind !== 'build') {
      this.diamond(tileX(view.hover), tileY(view.hover), 1, height[view.hover], null, view.tool.kind === 'clear' ? '#d63c30' : 'rgba(255,255,255,.7)');
    }
  }

  private drawGhost(s: GameState, layout: Layout, view: VillageView, season: SeasonId): void {
    const { tool } = view;
    // Over the trees and rocks, which would otherwise hide what is about to go.
    if (tool.kind === 'clear') for (const i of tool.tiles) this.diamond(tileX(i), tileY(i), 1, layout.terrain.height[i], tool.bad ? 'rgba(60,14,10,.6)' : 'rgba(214,60,48,.45)', '#ffc7bf');
    const moving = tool.kind === 'move' ? s.buildings.find((b) => b.id === tool.id) : undefined;
    const kind = tool.kind === 'build' ? tool.id : moving?.kind;
    if (!kind || view.hover < 0) return;
    const { ctx } = this;
    const x = tileX(view.hover), y = tileY(view.hover);
    const lift = layout.terrain.height[view.hover];
    const fine = siteProblem(s, kind, x, y, moving?.id) === null;
    this.diamond(x, y, sizeOf(kind), lift, fine ? 'rgba(120,220,130,.5)' : 'rgba(214,60,48,.5)', fine ? '#d9ffd2' : '#ffc7bf');
    const glow = BUILDINGS[kind].charm;
    if (glow) {
      const [cx, cy] = project(x + sizeOf(kind) / 2, y + sizeOf(kind) / 2);
      ctx.strokeStyle = 'rgba(255,190,210,.8)';
      ctx.beginPath();
      ctx.ellipse(cx, cy - lift * LIFT, (glow.radius + 0.5) * TILE_W * 0.71, (glow.radius + 0.5) * TILE_H * 0.71, 0, 0, 7);
      ctx.stroke();
    }
    const plain = this.atlas.building(kind, season, moving ? (moving.crop ? cropStage(moving) : 0) : 1, moving?.crop ?? (kind === 'field' ? 'buckwheat' : 'rice'));
    const sprite = view.flip ? this.atlas.mirrored(plain) : plain;
    const [px, py] = this.footOf({ kind, x, y }, sprite);
    ctx.globalAlpha = 0.72;
    ctx.drawImage(sprite.image, px - sprite.ax, py - sprite.ay - lift * LIFT);
    ctx.globalAlpha = 1;
  }

  /** Outline land that can be bought when the pointer is over it. */
  private drawPlots(s: GameState, view: VillageView): void {
    const p = view.hoverPlot;
    if (p < 0 || s.plots[p]) return;
    this.diamond((p % PLOTS_ACROSS) * PLOT, Math.floor(p / PLOTS_ACROSS) * PLOT, PLOT, 0, 'rgba(255,244,200,.16)', '#fff3b0');
  }

  // -------------------------------------------------------------- people

  private collectMovers(s: GameState, layout: Layout, inView: (x: number, y: number) => boolean, view: VillageView, now: number): Moving[] {
    const out: Moving[] = [];
    const { ctx } = this;
    const beat = Math.floor(now / 150);
    const stand = (x: number, y: number): [number, number] => {
      const [px, py] = project(x + 0.5, y + 0.5);
      const i = tileAt(Math.round(x), Math.round(y));
      const deck = s.tiles[i] === Overlay.road && layout.terrain.ground[i] === Ground.water ? 3 : 0;
      return [Math.round(px), Math.round(py) - layout.terrain.height[i] * LIFT - deck];
    };
    const put = (sprite: Sprite, x: number, y: number, dir: number): void => {
      if (dir > 0) this.blit(sprite.image, x - sprite.ax, y - sprite.ay);
      else {
        ctx.save();
        ctx.translate(x, 0);
        ctx.scale(-1, 1);
        this.blit(sprite.image, -sprite.ax, y - sprite.ay);
        ctx.restore();
      }
    };
    const stride = (id: number, moving: boolean): Pose => (!moving ? 'stand' : (['stand', 'stepA', 'stand', 'stepB'] as const)[(beat + id) % 4]);

    const chosen = view.track?.id ?? view.selectedVillager;
    this.focus = null;
    for (const v of s.villagers) {
      const seat = this.seatOf(v, this.eased(view, v));
      if (!seat) continue;
      const [px, py] = stand(seat.x, seat.y);
      if (!inView(px, py)) continue;
      const moving = v.path.length > v.leg && !seat.working;
      const look = villagerLook(v, seat.working && beat % 6 < 3 ? 'work' : stride(v.id, moving));
      // Nobody hoes a field from the saddle.
      const mount = seat.working ? null : v.gear.mount;
      const sprite = mount ? this.atlas.rider(look, mount, moving && (beat + v.id) % 2 ? 1 : 0) : this.atlas.walker(look);
      const rise = saddleHeight(mount);
      const draw = (): void => {
        const { pet } = v.gear;
        // Set down for the work, a mount waits close by.
        if (seat.working && v.gear.mount) put(this.atlas.mount(v.gear.mount), px - (v.gear.mount === 'gajah' ? 40 : 30), py - 2, v.dir);
        // Birds keep beating their wings; everyone else walks when their owner does.
        if (pet) put(this.atlas.pet(pet, (FLIERS[pet] || moving) && (beat + v.id) % 2 ? 1 : 0), px - v.dir * (mount === 'gajah' ? 42 : mount ? 32 : 19), py + 1 - (FLIERS[pet] ?? 0), v.dir);
        put(sprite, px, py, v.dir);
        if (v.task.kind === 'deliver') ctx.drawImage(iconImage(v.task.good), px - 5, py - 41 - rise);
      };
      if (v.id === chosen) this.focus = { x: px, y: py, top: py - 32 - rise - (v.task.kind === 'deliver' ? 12 : 0), name: v.name, draw };
      out.push({ depth: seat.x + seat.y + 1.02, draw });
    }
    for (const t of s.travellers) {
      const at = this.eased(view, t);
      const [px, py] = stand(at.x + sway(t.id, 1), at.y + sway(t.id, 2));
      if (!inView(px, py)) continue;
      const sprite = this.atlas.walker(travellerLook(t, stride(t.id, t.wait <= 0)));
      out.push({
        depth: t.x + t.y + 1.01,
        draw: () => {
          put(sprite, px, py, t.dir);
          if (t.mood !== 'plain' && t.leaving && t.wait <= 0) ctx.drawImage(iconImage(t.mood === 'happy' ? 'happy' : 'sad'), px - 5, py - 40);
        },
      });
    }
    return out.sort((a, b) => a.depth - b.depth);
  }

  /** Where a walker is between one step and the next. */
  private eased(view: VillageView, w: { id: number; x: number; y: number }): { x: number; y: number } {
    const p = this.placesIn(view.before).get(w.id);
    if (!p || Math.abs(p.x - w.x) + Math.abs(p.y - w.y) > 2.5) return w;
    return { x: p.x + (w.x - p.x) * view.blend, y: p.y + (w.y - p.y) * view.blend };
  }

  private places: { of: GameState; map: Map<number, { x: number; y: number }> } | null = null;
  private placesIn(s: GameState): Map<number, { x: number; y: number }> {
    if (this.places?.of !== s) {
      const map = new Map<number, { x: number; y: number }>();
      for (const v of s.villagers) map.set(v.id, v);
      for (const t of s.travellers) map.set(t.id, t);
      this.places = { of: s, map };
    }
    return this.places.map;
  }

  /** Where to draw a villager, or null while they are indoors or away. */
  private seatOf(v: Villager, at: { x: number; y: number }): { x: number; y: number; working: boolean } | null {
    if (v.task.kind === 'away' || v.task.kind === 'rest') return null;
    if (v.task.kind !== 'work') return { x: at.x, y: at.y, working: false };
    const b = v.workId === null ? undefined : this.sites.get(v.workId);
    if (!b) return { x: at.x, y: at.y, working: false };
    if (!b.crop && b.kind !== 'lumberCamp' && b.kind !== 'dojo') return null;
    const spot = v.id % 3;
    return b.crop ? { x: b.x + 0.3 + spot * 0.25, y: b.y + 0.95 - spot * 0.15, working: true } : { x: b.x + 1.35 + (spot % 2) * 0.5, y: b.y + 1.75, working: true };
  }

  // -------------------------------------------------------------- overlays

  /** Pick one person out of the crowd: a moment of dimmed surroundings, then an arrow and their name. */
  private drawFocus(s: GameState, layout: Layout, view: VillageView, left: number, top: number, w: number, h: number, now: number): void {
    const id = view.track?.id ?? view.selectedVillager;
    const v = id === null ? undefined : s.villagers.find((o) => o.id === id);
    if (!v || v.task.kind === 'away') return;
    let f = this.focus;
    if (!f) {
      // Indoors: point at the roof they are under.
      const { building: b } = this.doorOf(s, v);
      const o = b && this.statics.find((q) => q.building?.id === b.id);
      if (!b || !o) return;
      this.diamond(b.x, b.y, sizeOf(b.kind), layout.terrain.height[tileAt(b.x, b.y)], 'rgba(255,240,170,.35)', '#fff3b0');
      f = { x: Math.round(o.x), y: Math.round(o.y) - 14, top: Math.round(o.y - o.sprite.ay) + 6, name: `${v.name}, ${v.task.kind === 'rest' ? 'asleep' : 'inside'}`, draw: null };
    }
    const { ctx } = this;
    const age = view.track ? now - view.track.since : Infinity;
    const veil = Math.max(0, Math.min(1, (3200 - age) / 700)) * 0.58;
    if (veil > 0) {
      const r = f.draw ? 34 : 62;
      ctx.fillStyle = `rgba(18,16,34,${veil})`;
      ctx.beginPath();
      ctx.rect(left - 2, top - 2, w + 4, h + 4);
      ctx.ellipse(f.x, f.y - (f.draw ? 14 : 10), r, r, 0, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    }
    if (f.draw) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d63c30';
      ctx.fillStyle = 'rgba(255,240,150,.55)';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, 15, 7.5, 0, 0, 7);
      ctx.fill();
      ctx.stroke();
      f.draw();
    }
    // The label keeps its size on screen however far out the map is.
    const k = 1 / this.camera.zoom;
    const bob = this.calm.matches ? 0 : Math.abs(Math.sin(now / 260)) * 5 * k;
    const tip = f.top - 2 * k - bob;
    ctx.beginPath();
    ctx.moveTo(f.x, tip);
    ctx.lineTo(f.x - 10 * k, tip - 13 * k);
    ctx.lineTo(f.x + 10 * k, tip - 13 * k);
    ctx.closePath();
    ctx.fillStyle = '#ffd24a';
    ctx.fill();
    ctx.lineWidth = 2 * k;
    ctx.strokeStyle = '#2c1f1f';
    ctx.stroke();
    ctx.font = `${16 * k}px 'DotGothic16', monospace`;
    ctx.textBaseline = 'middle';
    const wide = ctx.measureText(f.name).width + 14 * k;
    const y = f.top - 45 * k;
    ctx.fillStyle = '#22315f';
    ctx.fillRect(f.x - wide / 2, y, wide, 24 * k);
    ctx.fillStyle = '#fff6e0';
    ctx.fillText(f.name, f.x - wide / 2 + 7 * k, y + 12 * k);
  }

  private drawLevel(o: Static): void {
    const n = (o.building as Building).level;
    for (let i = 0; i < n - 1; i++) {
      this.ctx.fillStyle = '#3a2416';
      this.ctx.fillRect(o.x - (n - 1) * 3 + i * 6, o.y - 5, 5, 5);
      this.ctx.fillStyle = '#ffd24a';
      this.ctx.fillRect(o.x - (n - 1) * 3 + i * 6 + 1, o.y - 4, 3, 3);
    }
  }

  private drawNight(s: GameState, inView: (x: number, y: number) => boolean, left: number, top: number, w: number, h: number): void {
    const dark = darkness(s.hour);
    const { ctx } = this;
    if (dark <= 0) return;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${255 - dark * 155},${255 - dark * 140},${255 - dark * 62})`;
    ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = dark;
    for (const o of this.statics) {
      const b = o.building;
      if (!b || !inView(o.x, o.y)) continue;
      const def = BUILDINGS[b.kind];
      if (b.kind === 'lantern') ctx.drawImage(this.glow, o.x - 48, o.y - 82);
      else if (def.sells || b.kind === 'house' || b.kind === 'manor' || b.kind === 'smithy' || b.kind === 'shrine') ctx.drawImage(this.glow, o.x - 44, o.y - 66, 84, 70);
    }
    ctx.globalAlpha = 1;
  }

  /** Small warnings over buildings that cannot work. */
  private drawBadges(s: GameState, layout: Layout, inView: (x: number, y: number) => boolean, now: number): void {
    if (this.camera.zoom < 0.9) return;
    const staffed = new Set(s.villagers.map((v) => v.workId));
    const bob = Math.round(Math.sin(now / 300) * 2);
    for (const o of this.statics) {
      const b = o.building;
      if (!b || !inView(o.x, o.y)) continue;
      const def = BUILDINGS[b.kind];
      const link = layout.links.get(b.id);
      const icon = def.role === 'decor' ? null
        : link && link.door < 0 ? 'blocked'
          : def.sells && link && !link.onRoad ? 'road'
            : def.workers > 0 && !staffed.has(b.id) ? 'nobody' : null;
      if (icon) this.ctx.drawImage(iconImage(icon), o.x - 6, o.y - o.sprite.h + 2 + bob);
    }
  }

  private drawFloaters(layout: Layout, now: number): void {
    const { ctx } = this;
    this.floaters = this.floaters.filter((f) => now - f.born < 1500);
    if (this.camera.zoom < 0.9) return;
    ctx.font = "10px 'DotGothic16', monospace";
    ctx.textBaseline = 'middle';
    for (const f of this.floaters) {
      const t = (now - f.born) / 1500;
      const [px, py] = project(f.x, f.y);
      const y = Math.round(py - 44 - t * 24 - layout.terrain.height[tileAt(Math.min(WORLD - 1, Math.floor(f.x)), Math.min(WORLD - 1, Math.floor(f.y)))] * LIFT);
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      if (f.icon) ctx.drawImage(iconImage(f.icon), Math.round(px) - 13, y - 6);
      ctx.fillStyle = '#2c1f1f';
      ctx.fillText(f.text, Math.round(px) + 2, y + 1);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, Math.round(px) + 1, y);
    }
    ctx.globalAlpha = 1;
  }

  /** Petals, leaves, rain or snow, drawn over the screen rather than the world. */
  private drawWeather(season: SeasonId, weather: WeatherId, now: number): void {
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height, k = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (weather === 'fog') {
      ctx.fillStyle = 'rgba(214,224,226,.22)';
      ctx.fillRect(0, 0, W, H);
    }
    if (this.calm.matches) return;
    const t = now / 1000;
    const rain = weather === 'rain', snowing = weather === 'snow';
    const count = rain ? 70 : snowing ? 60 : season === 'spring' || season === 'autumn' ? 18 : 0;
    ctx.fillStyle = rain ? 'rgba(210,228,240,.5)' : snowing ? 'rgba(255,255,255,.9)' : season === 'spring' ? '#fbc0cc' : '#d5702f';
    const wind = weather === 'wind' ? 190 : 34;
    for (let i = 0; i < count; i++) {
      const p = this.motes[i];
      const fall = rain ? 760 : snowing ? 60 : 36;
      const x = (((p.x * W + t * wind * p.s * k + Math.sin(t + i) * 10 * k) % W) + W) % W;
      const y = (p.y * H + t * fall * p.s * k) % H;
      if (rain) ctx.fillRect(x, y, k, 12 * k);
      else ctx.fillRect(x, y, (snowing ? 3 : 4) * k * p.s, 3 * k * p.s);
    }
  }
}

const sway = (id: number, k: number): number => (hash2(id, k, 5) - 0.5) * 0.36;

/** 0 sown, 1 sprouting, 2 tall, 3 ripe. A field with a harvest waiting looks ripe. */
export const cropStage = (b: Building): number => {
  let waiting = 0;
  for (const g in b.output) waiting += b.output[g as GoodId] as number;
  return waiting >= 36 ? 3 : b.progress < 0.18 ? 0 : b.progress < 0.45 ? 1 : b.progress < 0.76 ? 2 : 3;
};

const HEADWEAR: Record<Folk, Hat> = { melayu: 'tanjak', iban: 'hornbill', sabah: 'dastar' };

export function villagerLook(v: Villager, pose: Pose): WalkerLook {
  const own = looksOf(v.look);
  const l = v.calling ? { ...own, robe: CALLINGS[v.calling].robe, hat: CALLINGS[v.calling].hat } : own;
  const stealthy = v.gear.weapon !== null && GEAR[v.gear.weapon].unit === 'ninja';
  const home = v.hero ? HEROES[v.hero] : null;
  const folk = folkOf(v);
  const abroad = folk !== 'isles';
  return {
    ...l, robe: abroad ? home?.robe ?? l.robe : l.robe, hat: v.hero === 'siti' ? 'sanggul' : folk !== 'isles' ? HEADWEAR[folk] : stealthy ? 'hood' : l.hat, pose,
    load: v.task.kind === 'deliver' ? LOAD[v.task.good] : null,
    weapon: v.gear.weapon, armour: v.gear.armor, helmet: !abroad,
  };
}

/** Somebody dressed for battle. */
export const kitOf = (v: Villager): Kit => ({ look: { ...villagerLook(v, 'stand'), load: null }, unit: unitClassOf(v), mount: v.gear.mount, pet: v.gear.pet });

const LOAD: Record<GoodId, string> = {
  rice: '#d9b23c', tea: '#5d9a45', soy: '#c9b277', buckwheat: '#a58a6a', wood: '#8d6238', ore: '#7f6a62', polishedRice: '#efe8d6', soba: '#b79a72',
  miso: '#a05a34', sake: '#dfe6ea', planks: '#c79a5e', iron: '#8b95a1', tools: '#6f7782', blades: '#c3ced8', plates: '#a83a32',
};

function travellerLook(t: Traveller, pose: Pose): WalkerLook {
  const l = looksOf(t.look);
  const hat = t.kind === 'courtier' ? 'court' : t.kind === 'performer' ? 'bun' : t.kind === 'ronin' ? 'band' : 'straw';
  return { ...l, robe: TRAVELLERS[t.kind].robe, hat, pose, load: null, weapon: t.kind === 'ronin' ? 'ironSword' : null, armour: null, helmet: false };
}
