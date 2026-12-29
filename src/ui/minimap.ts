/** One pixel per tile, turned to match the view. Terrain is cached; people and the frame are drawn on top. */
import { BUILDINGS } from '../game/data';
import { seasonOf } from '../game/rules';
import type { GameState, Layout } from '../game/types';
import { hex, mix } from '../render/pixels';
import type { RGB } from '../render/pixels';
import { Ground, Overlay, layoutOf, plotOf, sizeOf, tileX, tileY, TILES, WORLD } from '../game/world';

const ROLE: Record<string, RGB> = { civic: hex('#e0524a'), home: hex('#f3ead6'), raw: hex('#d9c24a'), workshop: hex('#6b7fae'), shop: hex('#f0a53a'), decor: hex('#f0a8bd') };

export class Minimap {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base = document.createElement('canvas');
  private stamp: { layout: Layout; season: string } | null = null;

  constructor(readonly canvas: HTMLCanvasElement, private readonly go: (x: number, y: number) => void) {
    canvas.width = canvas.height = WORLD * 2;
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.base.width = this.base.height = WORLD;
    const move = (e: PointerEvent): void => {
      const r = canvas.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 2 - 1, py = ((e.clientY - r.top) / r.height) * 2 - 1;
      // Undo the 45 degree turn.
      const x = ((px + py + 1) / 2) * WORLD, y = ((py - px + 1) / 2) * WORLD;
      this.go(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)));
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      move(e);
    });
    canvas.addEventListener('pointermove', (e) => { if (canvas.hasPointerCapture(e.pointerId)) move(e); });
  }

  private paint(s: GameState, layout: Layout, season: string): void {
    const ctx = this.base.getContext('2d') as CanvasRenderingContext2D;
    const img = ctx.createImageData(WORLD, WORLD);
    const winter = season === 'winter';
    for (let i = 0; i < TILES; i++) {
      const g = layout.terrain.ground[i];
      let c: RGB = g === Ground.water ? hex('#5aa3bd') : g === Ground.rock && s.tiles[i] === Overlay.none ? hex('#8c877f') : g === Ground.forest && s.tiles[i] === Overlay.none ? hex(season === 'autumn' ? '#a0662e' : '#4d7a3a') : hex(winter ? '#e4ebef' : season === 'autumn' ? '#b3a04c' : '#86b14e');
      if (s.tiles[i] === Overlay.road) c = hex('#e6c78e');
      if (!s.plots[plotOf(tileX(i), tileY(i))]) c = mix(c, hex('#5c6a78'), 0.62);
      img.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    for (const b of s.buildings) {
      const c = ROLE[BUILDINGS[b.kind].role];
      for (let dy = 0; dy < sizeOf(b.kind); dy++) for (let dx = 0; dx < sizeOf(b.kind); dx++) img.data.set([c[0], c[1], c[2], 255], ((b.y + dy) * WORLD + b.x + dx) * 4);
    }
    ctx.putImageData(img, 0, 0);
  }

  draw(s: GameState, corners: [number, number][]): void {
    const layout = layoutOf(s);
    const season = seasonOf(s.day);
    if (this.stamp?.layout !== layout || this.stamp.season !== season) {
      this.paint(s, layout, season);
      this.stamp = { layout, season };
    }
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, WORLD * 2, WORLD * 2);
    // Tile (x, y) lands at (x - y, x + y): the same turn as the village view.
    ctx.setTransform(1, 1, -1, 1, WORLD, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.base, 0, 0);
    ctx.fillStyle = '#ffffff';
    for (const v of s.villagers) if (v.task.kind !== 'away') ctx.fillRect(v.x, v.y, 1, 1);
    ctx.strokeStyle = '#d5432f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  }
}
