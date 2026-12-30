/** What the interface is showing. Never saved. */
import { hasBefore } from '../game/state';
import type { BuildingId, ExpeditionId, GameState, GearSlot, GoodId, TechId } from '../game/types';
import type { RankingId } from '../game/rankings';
import type { Kit, Sprite, SpriteAtlas } from '../render/spriteAtlas';

export type PanelId = 'build' | 'people' | 'trade' | 'stores' | 'study' | 'journeys' | 'clans' | 'almanac' | 'settings' | 'auto' | 'foe' | 'building' | 'villager';
export type Tool = { kind: 'none' } | { kind: 'build'; id: BuildingId } | { kind: 'road' } | { kind: 'clear' } | { kind: 'move'; id: number | null };
export type BuildTab = 'farm' | 'work' | 'shop' | 'town' | 'garden';
export type AlmanacTab = 'goods' | 'combos' | 'war' | 'heroes' | 'gear' | 'chronicle' | 'guide';

/** A panel to go back to, as it was left. */
export interface Step { panel: PanelId; id: number | null; scroll: number }

export interface View {
  panel: PanelId | null;
  /** Panels passed through to reach this villager or building. */
  trail: Step[];
  tool: Tool;
  /** What is being placed faces left. */
  flip: boolean;
  building: number | null;
  villager: number | null;
  buildTab: BuildTab;
  peopleTab: 'all' | 'free' | 'captains' | 'ranking' | 'gear';
  rankBy: RankingId;
  /** The whole queue at the gate is open. */
  allWaiting: boolean;
  /** Which of the common folk are listed one by one. */
  folk: string | null;
  shown: number;
  almanacTab: AlmanacTab;
  /** The good whose story is open in the stores. */
  good: GoodId | null;
  tech: TechId | null;
  clan: string | null;
  /** The map of Japan is shrunk to show all of it. */
  whole: boolean;
  /** Whose report the foe panel shows. */
  foe: 'raid' | 'challenge';
  site: ExpeditionId | null;
  party: number[];
  slot: GearSlot | null;
  /** Key of a button waiting for its second press. */
  sure: string | null;
  saveText: string | null;
  /** What the steward has done lately, newest first. */
  news: string[];
  goalOpen: boolean;
  speed: number;
  /** False when the browser will not store saves. */
  canSave: boolean;
  /** True while a copy of the village from before it was made smaller is kept. */
  canUnfit: boolean;
}

export const newView = (): View => ({
  panel: null, trail: [], tool: { kind: 'none' }, flip: false, building: null, villager: null, buildTab: 'farm', peopleTab: 'all', rankBy: 'strength', allWaiting: false, folk: null, shown: 40, almanacTab: 'guide',
  good: null, tech: null, clan: null, whole: false, foe: 'challenge', site: null, party: [], slot: null, sure: null, saveText: null, news: [], goalOpen: true, speed: 1, canSave: true, canUnfit: hasBefore(),
});

export interface Page {
  s: GameState;
  v: View;
  art: SpriteAtlas;
}

/** A sprite as an <img>, scaled by whole numbers where it can be. */
export const picture = (art: SpriteAtlas, key: string, sprite: Sprite, scale: number, alt = '', cls = 'px'): string =>
  `<img class="${cls}" src="${art.url(sprite, key)}" width="${Math.round(sprite.w * scale)}" height="${Math.round(sprite.h * scale)}" alt="${alt}">`;

/** Fit a picture into a box, never blown up past twice its size. */
const fitted = (art: SpriteAtlas, key: string, sprite: Sprite, box: number, most: number): string =>
  picture(art, key, sprite, Math.min(most, box / sprite.w, box / sprite.h));

export const captainPicture = (art: SpriteAtlas, kit: Kit, colour: string, box: number): string =>
  fitted(art, `c:${colour}:${kit.unit}:${kit.mount}:${Object.values(kit.look).join(':')}`, art.captain(kit, colour, 0), box, 2);

/** What a piece of gear looks like. */
export const itemPicture = (art: SpriteAtlas, id: string, box = 38): string => `<span class="item">${fitted(art, `g:${id}`, art.item(id), box, 1.5)}</span>`;
