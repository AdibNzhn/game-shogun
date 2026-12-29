/** A small software rasteriser for pixel art: flat pixels, isometric faces, shaded blobs. */
export type RGB = [number, number, number];

export const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const luma = (r: number, g: number, b: number): number => r * 0.3 + g * 0.59 + b * 0.11;

/** Cheap repeatable speckle in [0, 1). */
export const grain = (x: number, y: number): number => {
  const n = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663);
  return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 8) & 1023) / 1024;
};

export const TILE_W = 48;
export const TILE_H = 24;

export class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number, data?: Uint8ClampedArray) {
    this.data = data ?? new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, c: RGB, alpha = 255): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = alpha;
  }

  alpha(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3];
  }

  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGB, thick = 1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), thick, thick, c);
  }

  /** Filled ellipse, lit from the upper left. */
  blob(cx: number, cy: number, rx: number, ry: number, tones: RGB[], rough = 0): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const g = grain(x, y);
        const d = dx * dx + dy * dy;
        if (d > 1 - rough * g) continue;
        const lit = 0.5 + dx * 0.3 + dy * 0.45 + (g - 0.5) * 0.35;
        this.set(x, y, tones[Math.max(0, Math.min(tones.length - 1, Math.floor(lit * tones.length)))]);
      }
    }
  }

  /** Translucent ground shadow; never covers art that is already there. */
  shadow(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1 && this.alpha(x, y) === 0) this.set(x, y, [20, 28, 30], 90);
      }
    }
  }

  /** Darken every solid pixel that touches empty space. */
  outline(c: RGB = [44, 28, 22], strength = 0.82): void {
    const edge: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y) < 255) continue;
        if (this.alpha(x - 1, y) < 255 || this.alpha(x + 1, y) < 255 || this.alpha(x, y - 1) < 255 || this.alpha(x, y + 1) < 255) edge.push((y * this.w + x) * 4);
      }
    }
    for (const i of edge) for (let k = 0; k < 3; k++) this.data[i + k] += (c[k] - this.data[i + k]) * strength;
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    (canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(this.data as Uint8ClampedArray<ArrayBuffer>, this.w, this.h), 0, 0);
    return canvas;
  }
}

type Vec = [number, number, number];
/** Colour at u, v (0..1 across the face) and at a, b (pixels along and up it), or null for a hole. */
export type Paint = (u: number, v: number, a: number, b: number) => RGB | null;

/** Isometric drawing on top of Pixels. x and y are tiles, z is pixels up. */
export class Iso {
  readonly px: Pixels;
  private readonly ox: number;
  private readonly oy: number;

  constructor(readonly size: number, tall: number) {
    const w = size * TILE_W + 16;
    this.px = new Pixels(w, tall);
    this.ox = w / 2;
    this.oy = tall - 4 - size * TILE_H;
  }

  at(x: number, y: number, z = 0): [number, number] {
    return [this.ox + (x - y) * (TILE_W / 2), this.oy + (x + y) * (TILE_H / 2) - z];
  }

  /** Front corner of the footprint. */
  get anchor(): [number, number] {
    return this.at(this.size, this.size);
  }

  /** Paint the parallelogram origin + u*U + v*V. Faces turned away are skipped unless `both`. */
  face(origin: Vec, U: Vec, V: Vec, paint: Paint, both = false): void {
    const [x0, y0] = this.at(...origin);
    const [ux, uy] = this.at(origin[0] + U[0], origin[1] + U[1], origin[2] + U[2]);
    const [vx, vy] = this.at(origin[0] + V[0], origin[1] + V[1], origin[2] + V[2]);
    const ax = ux - x0, ay = uy - y0, bx = vx - x0, by = vy - y0;
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 0.01 || (!both && det > 0)) return;
    const lenA = Math.hypot(ax, ay);
    const lenB = Math.hypot(bx, by);
    const xs = [x0, ux, vx, ux + bx];
    const ys = [y0, uy, vy, uy + by];
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
        const dx = x + 0.5 - x0;
        const dy = y + 0.5 - y0;
        const u = (dx * by - dy * bx) / det;
        const v = (dy * ax - dx * ay) / det;
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        const c = paint(u, v, u * lenA, v * lenB);
        if (c) this.px.set(x, y, c);
      }
    }
  }

  /** Upright box. Left face looks down-left (y max), right face down-right (x max). */
  box(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, left: Paint, right: Paint, top: Paint | null): void {
    this.face([x0, y1, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], left);
    this.face([x1, y1, z0], [0, y0 - y1, 0], [0, 0, z1 - z0], right);
    if (top) this.face([x0, y1, z1], [x1 - x0, 0, 0], [0, y0 - y1, 0], top);
  }
}
