/**
 * One place to ask for a picture.
 *
 * Every *.json beside a PNG in src/assets/sprites is a sheet: { image, frames: { name: {x,y,w,h,ax,ay} } }.
 * Later files override earlier ones frame by frame, and any frame no sheet provides,
 * or whose PNG fails to load, is drawn in code instead. Frame names:
 *   building.<kind>   unit.<class>   portrait.<class>
 */
import { GEAR } from '../game/data';
import type { BeastId, BuildingId, Dress, SeasonId, UnitClass } from '../game/types';
import { grain, hex, luma, mix, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import { drawBuilding, drawField, drawRock, drawTree } from './proceduralBuildings';
import type { Drawn, TreeKind } from './proceduralBuildings';
import { drawCaptain } from './proceduralCaptain';
import { drawBeast, drawSoldier, drawWalker } from './proceduralFolk';
import { drawArmour, drawWeapon } from './gearArt';
import { coatOf, drawMount, drawRider } from './proceduralMounts';
import { drawPet } from './proceduralPets';
import type { WalkerLook } from './proceduralFolk';
import { drawBorneo } from './proceduralBorneo';
import { drawGajah, drawMelayu, drawPalm } from './proceduralMelayu';

export interface Sprite {
  image: HTMLCanvasElement;
  w: number;
  h: number;
  /** Pixel that stands on the ground point. */
  ax: number;
  ay: number;
  fromSheet: boolean;
}

interface Frame { x: number; y: number; w: number; h: number; ax: number; ay: number }
interface Sheet { image: string; frames: Record<string, Frame> }

const SHEETS = import.meta.glob<Sheet>('../assets/sprites/*.json', { eager: true, import: 'default' });
const IMAGES = import.meta.glob<string>('../assets/sprites/*.png', { eager: true, import: 'default', query: '?url' });

/** A captain as they really look, for the battlefield and the lists. */
export interface Kit { look: WalkerLook; unit: UnitClass; mount: string | null; pet: string | null }

const lookKey = (l: WalkerLook): string => `${l.robe}:${l.hat}:${l.hair}:${l.skin}:${l.load}:${l.weapon}:${l.armour}:${l.helmet}`;

/** Cut away the empty margin round a picture. */
function trim({ px, ax, ay }: Drawn): Drawn {
  let left = px.w, right = 0, top = px.h, bottom = 0;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) if (px.alpha(x, y)) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < left) return { px, ax, ay };
  const out = new Pixels(right - left + 1, bottom - top + 1);
  for (let y = 0; y < out.h; y++) out.data.set(px.data.subarray(((y + top) * px.w + left) * 4, ((y + top) * px.w + right + 1) * 4), y * out.w * 4);
  return { px: out, ax: ax - left, ay: ay - top };
}

type Recolour = (r: number, g: number, b: number, x: number, y: number) => RGB | null;

export class SpriteAtlas {
  private readonly frames = new Map<string, { sheet: HTMLCanvasElement; frame: Frame }>();
  private readonly cache = new Map<string, Sprite>();
  private readonly urls = new Map<string, string>();
  private readonly mirrors = new WeakMap<Sprite, Sprite>();
  private useSheets = true;
  /** Whether the project has any sheets; without one the setting is hidden. */
  readonly hasSheets = Object.keys(SHEETS).length > 0;
  /** Sheets that did not load, for the settings panel. */
  readonly failed: string[] = [];

  async load(): Promise<void> {
    await Promise.all(Object.entries(SHEETS).map(async ([path, sheet]) => {
      const file = path.slice(0, path.lastIndexOf('/') + 1) + sheet.image;
      try {
        const url = IMAGES[file];
        if (!url) throw new Error(`${file} is missing`);
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
        ctx.drawImage(img, 0, 0);
        ctx.getImageData(0, 0, 1, 1);
        for (const [name, frame] of Object.entries(sheet.frames)) {
          if (frame.x < 0 || frame.y < 0 || frame.x + frame.w > canvas.width || frame.y + frame.h > canvas.height) continue;
          this.frames.set(name, { sheet: canvas, frame });
        }
      } catch (error) {
        console.warn(`Sprite sheet ${file} could not be used; drawing those sprites in code.`, error);
        this.failed.push(file);
      }
    }));
  }

  setSheetArt(on: boolean): void {
    if (on === this.useSheets) return;
    this.useSheets = on;
    this.cache.clear();
    this.urls.clear();
  }

  // -------------------------------------------------------------- lookups

  private cut(name: string): { px: Pixels; frame: Frame } | null {
    const hit = this.useSheets ? this.frames.get(name) : undefined;
    if (!hit) return null;
    const { x, y, w, h } = hit.frame;
    const data = (hit.sheet.getContext('2d') as CanvasRenderingContext2D).getImageData(x, y, w, h).data;
    return { px: new Pixels(w, h, data), frame: hit.frame };
  }

  private keep(key: string, make: () => Drawn & { fromSheet?: boolean }): Sprite {
    const known = this.cache.get(key);
    if (known) return known;
    const { px, ax, ay, fromSheet = false } = make();
    const sprite: Sprite = { image: px.toCanvas(), w: px.w, h: px.h, ax, ay, fromSheet };
    this.cache.set(key, sprite);
    return sprite;
  }

  building(kind: BuildingId, season: SeasonId = 'spring', stage = 2, crop = 'rice'): Sprite {
    const field = kind === 'paddy' || kind === 'field';
    return this.keep(`b:${kind}:${season}:${field ? `${stage}:${crop}` : ''}`, () => {
      const cut = this.cut(`building.${kind}`);
      if (cut) {
        const { px, frame } = cut;
        if (kind === 'paddy') ripen(px, stage, season);
        else if (kind === 'sakura') recolour(px, blossomFor(season));
        else if (season === 'winter') snow(px, kind === 'lantern' ? 2 : 3);
        return { px, ax: frame.ax, ay: frame.ay, fromSheet: true };
      }
      if (field) return drawField(kind, crop, stage, season);
      if (kind === 'sakura' || kind === 'pine') return drawTree(kind, season, 0);
      const drawn = drawBuilding(kind);
      if (season === 'winter') snow(drawn.px, 3);
      return drawn;
    });
  }

  /** The same picture seen in a mirror, for buildings turned to face left. */
  mirrored(sprite: Sprite): Sprite {
    const known = this.mirrors.get(sprite);
    if (known) return known;
    const image = document.createElement('canvas');
    image.width = sprite.image.width;
    image.height = sprite.image.height;
    const ctx = image.getContext('2d') as CanvasRenderingContext2D;
    ctx.translate(image.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite.image, 0, 0);
    const made = { ...sprite, image, ax: sprite.w - sprite.ax };
    this.mirrors.set(sprite, made);
    return made;
  }

  tree(kind: TreeKind, season: SeasonId, variant: number): Sprite {
    return this.keep(`t:${kind}:${season}:${variant}`, () => drawTree(kind, season, variant));
  }

  rock(variant: number, season: SeasonId): Sprite {
    return this.keep(`r:${variant}:${season}`, () => drawRock(variant, season));
  }

  walker(look: WalkerLook): Sprite {
    return this.keep(`w:${look.pose}:${lookKey(look)}`, () => trim(drawWalker(look)));
  }

  /** A villager in the saddle. */
  rider(look: WalkerLook, mount: string, step: number): Sprite {
    return this.keep(`h:${mount}:${step}:${lookKey(look)}`, () => trim(drawRider(look, mount, step)));
  }

  /** A mount standing by while its owner works. */
  mount(id: string, step = 0): Sprite {
    return this.keep(`s:${id}:${step}`, () => trim(drawMount(id, step)));
  }

  captain({ look, unit, mount }: Kit, colour: string, step: number): Sprite {
    return this.keep(`c:${unit}:${mount}:${colour}:${step}:${lookKey(look)}`, () => trim(drawCaptain(look, unit, mount, colour, step)));
  }

  /** A piece of gear by itself. */
  item(id: string): Sprite {
    const { slot } = GEAR[id];
    if (slot === 'mount') return this.mount(id);
    if (slot === 'pet') return this.pet(id, 0);
    return this.keep(`g:${id}`, () => trim(slot === 'weapon' ? drawWeapon(id) : drawArmour(id)));
  }

  pet(id: string, step: number): Sprite {
    return this.keep(`p:${id}:${step}`, () => trim(drawPet(id, step)));
  }

  beast(kind: BeastId, step: number): Sprite {
    return this.keep(`a:${kind}:${step}`, () => drawBeast(kind, step));
  }

  palm(variant: number): Sprite {
    return this.keep(`palm:${variant}`, () => drawPalm(variant));
  }

  /** A soldier or captain dressed for their country. `grand` marks a commander. */
  soldier(cls: UnitClass, colour: string, step: number, dress: Dress, grand = false, mount: string | null = null): Sprite {
    if (dress === 'isles' || cls === 'beast') return grand ? this.portrait(cls, colour) : this.unit(cls, colour, step, mount);
    const coat = cls === 'cavalry' ? coatOf(mount) : undefined;
    return this.keep(`m:${dress}:${cls}:${colour}:${step}:${grand}:${coat}`, () => (dress === 'gajah' ? drawGajah(colour, step, grand) : dress === 'melayu' ? drawMelayu(cls, colour, step, grand, coat) : drawBorneo(dress, cls, colour, step, grand, coat)));
  }

  /** A battle unit in clan colours. */
  unit(cls: UnitClass, colour: string, step: number, mount: string | null = null): Sprite {
    const coat = cls === 'cavalry' ? coatOf(mount) : undefined;
    return this.keep(`u:${cls}:${colour}:${step}:${coat}`, () => {
      const cut = this.cut(`unit.${cls}`);
      if (!cut) return drawSoldier(cls, colour, step, coat);
      recolour(cut.px, liveryFor(colour));
      return { px: cut.px, ax: cut.frame.ax, ay: cut.frame.ay, fromSheet: true };
    });
  }

  portrait(cls: UnitClass, colour: string): Sprite {
    return this.keep(`f:${cls}:${colour}`, () => {
      const cut = this.cut(`portrait.${cls}`);
      if (!cut) return drawSoldier(cls, colour, 0);
      recolour(cut.px, liveryFor(colour));
      return { px: cut.px, ax: cut.frame.ax, ay: cut.frame.ay, fromSheet: true };
    });
  }

  /** The same picture as an image address, for the HTML interface. */
  url(sprite: Sprite, key: string): string {
    const known = this.urls.get(key);
    if (known) return known;
    const made = sprite.image.toDataURL();
    this.urls.set(key, made);
    return made;
  }
}

// ---------------------------------------------------------------- recolouring

function recolour(px: Pixels, fn: Recolour): void {
  const { data, w, h } = px;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 255) continue;
    const c = fn(data[i], data[i + 1], data[i + 2], x, y);
    if (c) for (let k = 0; k < 3; k++) data[i + k] = c[k];
  }
}

/** Navy cloth and black lacquer take the clan's colour; skin, wood, gold and steel stay. */
function liveryFor(colour: string): Recolour {
  const base = hex(colour);
  // Very dark clans still need to read against grass.
  const c = luma(...base) < 60 ? mix(base, [150, 140, 175], 0.25) : base;
  return (r, g, b) => {
    const l = luma(r, g, b);
    if (l < 30 || l > 122 || b < r - 6 || b < g - 12) return null;
    const k = 0.22 + (l / 105) * 1.02;
    return shade(c, Math.min(1.5, k));
  };
}

const RAMPS: Partial<Record<SeasonId, [RGB, RGB]>> = {
  summer: [hex('#2f6231'), hex('#a8d163')],
  autumn: [hex('#8f3024'), hex('#f5b04c')],
  winter: [hex('#8ea1b4'), hex('#ffffff')],
};
function blossomFor(season: SeasonId): Recolour {
  const ramp = RAMPS[season];
  return (r, g, b) => {
    if (!ramp || r < 140 || r < g + 10 || b < g - 12) return null;
    return mix(ramp[0], ramp[1], Math.max(0, Math.min(1, (luma(r, g, b) - 125) / 105)));
  };
}

/** Lay snow on whatever faces the sky: the first pixels under open air in each column. */
function snow(px: Pixels, depth: number): void {
  for (let x = 0; x < px.w; x++) {
    let run = 0;
    for (let y = 0; y < px.h; y++) {
      if (px.alpha(x, y) < 255) {
        run = 0;
        continue;
      }
      if (run < depth + (grain(x, 5) > 0.6 ? 1 : 0)) px.set(x, y, run === 0 ? [196, 210, 222] : shade([246, 250, 253], run === 1 ? 1 : 0.95));
      run++;
    }
  }
}

/** A sheet's paddy shows young rice. Repaint it for the other stages. */
function ripen(px: Pixels, stage: number, season: SeasonId): void {
  const cx = px.w / 2, cy = px.h / 2;
  recolour(px, (r, g, b, x, y) => {
    const inside = Math.abs(x - cx) / 40 + Math.abs(y - cy) / 20 < 1;
    const green = g > r + 8 && g > b + 12;
    if (!inside) {
      if (!green || season === 'spring' || season === 'summer') return null;
      const l = luma(r, g, b) / 150;
      return season === 'winter' ? shade([238, 244, 248], Math.min(1, 0.55 + l * 0.5)) : shade([190, 164, 74], 0.45 + l * 0.75);
    }
    if (stage === 0 && (green || luma(r, g, b) < 95)) return [104, 160, 190];
    if (stage === 1 && green && (x + y * 3) % 3 === 0) return [104, 160, 190];
    if (stage === 3) {
      if (green) return shade([222, 182, 62], 0.55 + luma(r, g, b) / 190);
      if (b > r + 20 && grain(x, y >> 1) > 0.42) return shade([214, 172, 58], 0.72 + grain(x, y) * 0.4);
    }
    return null;
  });
}
