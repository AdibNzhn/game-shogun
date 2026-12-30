/**
 * The running game: holds the current state, applies commands to it, and keeps the
 * page, the canvases and the speakers in step with it.
 */
import { audio } from '../audio/sfx';
import type { SfxName } from '../audio/sfx';
import {
  BATTLE_STEP, beginFight, DEPLOY_X, deployBattle, FIELD_D, orderAttack, orderFormation, orderMove, orderStance, release, retreat, stepBattle, takeLead, useSkill,
} from '../game/battleSim';
import { letIn, nameRoom, retire } from '../game/arrivals';
import { named } from '../game/callings';
import { joinHero, welcomeVisitor } from '../game/challenges';
import { askPledge, askTruce, battleFor, demandTribute, forecast, isAlly, landOf, musterable, payRaiders, sendGift, settleBattle } from '../game/campaign';
import {
  assign, assignBest, build, buildPrice, buyOffer, buyPlot, clearArea, clearing, clearTile, crowd, demolish, equip, farewell, fillRequest, giveGift, holdFestival, layRoad, makeGear, moveBuilding, movePrice, moveProblem,
  landLeft, plotCost, plotProblem, roadPrice, roadProblem, sendExpedition, setCrop, setRecipe, setSquad, shortfall, siteProblem, study, studyProblem, trainCaptain, trainCaptains, turnBuilding, upgrade, welcomeSettler,
} from '../game/commands';
import { BUILDINGS, CLAN_COLOURS, MELAYU_IDS, TECH_IDS } from '../game/data';
import { COMPANIONS, giftText, HEROES } from '../game/heroes';
import { advanceLesson, lessonOver, lessonStep, newLesson } from '../game/lesson';
import { refit } from '../game/refit';
import { seasonOf, united } from '../game/rules';
import { deserialise, draftOf, dropLesson, dropSave, keepBefore, loadBefore, loadLocal, newGame, newGamePlus, saveLocal, serialise } from '../game/state';
import { employ, runSteward } from '../game/steward';
import type { AutoJob, BattleCause, BattleEvent, BuildingId, CropId, ExpeditionId, FormationId, GameState, HeroId, GearSlot, GoodId, RecipeId, Result, TechId } from '../game/types';
import { advanceVillage, STEP } from '../game/villageSim';
import { layoutOf, Overlay, plotOf, tileAt, tileX, tileY } from '../game/world';
import { BattleRenderer } from '../render/battleRenderer';
import type { SpriteAtlas } from '../render/spriteAtlas';
import { kitOf, VillageRenderer } from '../render/villageRenderer';
import type { VillageView } from '../render/villageRenderer';
import { autoButton, autoPanel } from './autoPanel';
import { almanacPanel, settingsPanel } from './almanacPanel';
import { battleOrders, battleReport, battleTop } from './battleUi';
import type { BattleView } from './battleUi';
import { buildingPanel } from './buildingPanel';
import { buildPanel } from './buildPanel';
import { clansPanel } from './clansPanel';
import { foePanel } from './foePanel';
import { bindMap } from './controls';
import { button, each, esc, many, price, render } from './html';
import { dock, goalCard, raidCard, toolBar, topBar } from './hud';
import { Minimap } from './minimap';
import { doing, peoplePanel, villagerPanel } from './peoplePanel';
import { storesPanel } from './storesPanel';
import { journeysPanel, studyPanel, tradePanel } from './tradePanels';
import { newView } from './view';
import type { Page, PanelId, View } from './view';

const PANELS: Record<PanelId, { title: string; html: (p: Page) => string; wide?: boolean }> = {
  build: { title: 'Build', html: buildPanel },
  people: { title: 'People', html: peoplePanel },
  trade: { title: 'Trade', html: tradePanel },
  stores: { title: 'Stores', html: storesPanel },
  study: { title: 'Study', html: studyPanel, wide: true },
  journeys: { title: 'Trips', html: journeysPanel },
  clans: { title: 'Clans', html: clansPanel, wide: true },
  almanac: { title: 'Guide', html: almanacPanel },
  settings: { title: 'Setup', html: settingsPanel },
  auto: { title: 'Auto', html: autoPanel },
  foe: { title: 'Scout’s report', html: foePanel },
  building: { title: '', html: buildingPanel },
  villager: { title: '', html: villagerPanel },
};
const SAVE_EVERY = 20;
/** Village seconds between the steward's rounds. */
const STEWARD_EVERY = 2;
/** Longest stretch simulated in one frame; a tab left asleep simply waits. */
const CATCH_UP = 0.25;

const SOUND: Partial<Record<BattleEvent['kind'], SfxName>> = { clash: 'clash', shot: 'arrow', volley: 'gun', hoof: 'hoof', fall: 'fall', gate: 'gate', horn: 'horn', skill: 'skill' };

export class App {
  state: GameState;
  readonly view: View = newView();
  readonly village: VillageRenderer;
  readonly field: BattleRenderer;
  fight: BattleView | null = null;
  private before: GameState;
  private readonly map: Minimap;
  private readonly seen: VillageView;
  private owed = 0;
  private owedBattle = 0;
  private untilSave = SAVE_EVERY;
  private untilPaint = 0;
  private untilSteward = STEWARD_EVERY;
  /** How often the way to clear land has been explained. */
  private clearTips = 0;
  private stroke: { from: number; line: number[] } | null = null;
  private last = 0;
  /** Set while a new clan is being named: first the choice of lessons, then the village. */
  private starting: { step: 'welcome' | 'clan' | 'done'; colour: string; hero: HeroId } | null = null;
  private lit: Element | null = null;
  /** The captain is being steered by keys rather than a pointer. */
  private keyed = false;
  private readonly held = new Set<string>();
  private readonly at = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

  constructor(private readonly root: HTMLElement, private readonly atlas: SpriteAtlas, state: GameState, fresh: boolean) {
    this.state = this.before = state;
    root.innerHTML = `
      <canvas id="village" tabindex="0" aria-label="Village map"></canvas>
      <div id="hud">
        <div id="top"></div>
        <div id="left"><section id="goal" aria-label="Goal"></section><div id="auto"></div></div>
        <canvas id="mini" aria-label="Minimap"></canvas>
        <div id="raid"></div>
        <aside id="panel" hidden><header><button type="button" class="back" data-act="back" hidden><span aria-hidden="true">‹</span> Back</button><h2></h2><button type="button" class="close" data-act="close" aria-label="Close">✕</button></header><div id="body"></div></aside>
        <div id="tool" hidden></div>
        <nav id="dock" aria-label="Panels"></nav>
      </div>
      <div id="war" hidden><canvas id="battle" aria-label="Battlefield"></canvas><div id="war-top"></div><div id="war-orders"></div><div class="veil" id="report"></div></div>
      <div id="toasts" role="status"></div>
      <div class="veil" id="start"></div>`;
    this.village = new VillageRenderer(this.at('village') as HTMLCanvasElement, atlas);
    this.field = new BattleRenderer(this.at('battle') as HTMLCanvasElement, atlas);
    this.map = new Minimap(this.at('mini') as HTMLCanvasElement, (x, y) => { this.seen.track = null; this.village.centreOn(x, y); });
    this.seen = { hover: -1, tool: { kind: 'none' }, selectedBuilding: null, selectedVillager: null, track: null, hoverPlot: -1, flip: false, weather: 'clear', before: state, blend: 1 };
    this.applySettings();
    this.bind();
    if (window.innerWidth < 760) this.view.goalOpen = false;
    if (window.innerWidth < 760) this.village.camera.zoom = 1.5;
    if (fresh) {
      this.openStart('welcome');
    } else if (lessonOver(state)) this.openStart('done');
    this.paint();
  }

  private openStart(step: 'welcome' | 'clan' | 'done'): void {
    this.starting = { step, colour: this.state.clanColour, hero: COMPANIONS[0] };
    this.paintStart();
  }

  // -------------------------------------------------------------- input

  private bind(): void {
    this.root.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (!el) return;
      audio.unlock();
      if (el.getAttribute('aria-disabled') === 'true') {
        this.toast(el.title, 'bad');
        audio.play('deny');
        return;
      }
      this.act(el.dataset.act as string, el.dataset.a ?? '', el.dataset.b ?? '');
      this.paint();
    });
    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.change === 'clanName' && el.value.trim()) {
        this.state = { ...this.state, clanName: el.value.trim().slice(0, 16) };
        this.paint();
      }
    });
    this.root.addEventListener('submit', (e) => e.preventDefault());

    const { village } = this;
    bindMap(village.canvas, {
      // Dragging the map lets go of whoever it was following.
      pan: (dx, dy) => { this.seen.track = null; village.pan(dx, dy); },
      zoom: (f, x, y) => village.zoomAt(f, x, y),
      hover: (x, y) => this.hover(x, y),
      leave: () => { if (!this.carrying()) { this.seen.hover = -1; this.seen.hoverPlot = -1; } },
      tap: (x, y, touch) => this.tap(x, y, touch),
      putDown: () => {
        if (this.view.tool.kind === 'none') return false;
        this.act('putDown', '', '');
        return true;
      },
      drawing: () => this.view.tool.kind === 'road' || this.view.tool.kind === 'clear',
      stroke: (x, y, phase) => (this.view.tool.kind === 'clear' ? this.drawClearing(x, y, phase) : this.drawRoad(x, y, phase)),
    });

    this.bindField();

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || this.starting) return;
      const key = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(key) && !e.ctrlKey && !e.metaKey) {
        // Arrow keys scroll a focused panel rather than the map.
        if (key.startsWith('arrow') && (e.target as Element).closest?.('#panel')) return;
        this.held.add(key);
        e.preventDefault();
        return;
      }
      if (key === 'enter' && this.fight?.battle.phase === 'deploy' && !(e.target instanceof HTMLButtonElement)) this.act('beginFight', '', '');
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (this.fight) this.act('battlePause', '', '');
        else this.act('speed', this.view.speed ? '0' : '1', '');
      } else if (key === '1' || key === '2' || key === '3') this.act(this.fight ? 'battleSpeed' : 'speed', key === '3' ? '4' : key, '');
      else if (key === '+' || key === '=' || key === '-') (this.fight ? this.field : village).zoomAt(key === '-' ? 0.8 : 1.25, innerWidth / 2, innerHeight / 2);
      else if (key === 'r' && !e.ctrlKey && !e.metaKey && !this.fight && (this.carrying() || this.view.panel === 'building')) this.act('turn', String(this.view.building ?? ''), '');
      else if (key === 'escape' && this.fight) { release(this.fight.battle); this.fight.pick = -1; }
      else if (key === 'escape' && !this.fight) this.act(this.view.tool.kind === 'none' ? 'close' : 'done', '', '');
      else return;
      this.paint();
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.held.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    window.addEventListener('pagehide', () => this.save());
  }

  private hover(x: number, y: number): void {
    const tile = this.view.tool.kind === 'clear' ? this.clearSpot(x, y) : this.village.pick(x, y, layoutOf(this.state));
    const plot = this.village.pickPlot(x, y);
    this.seen.hoverPlot = this.view.tool.kind === 'none' && plot >= 0 && !this.state.plots[plot] && landLeft(this.state) ? plot : -1;
    const i = this.centred(tile);
    if (i !== this.seen.hover) {
      this.seen.hover = i;
      if (this.view.tool.kind !== 'none') this.paintTool();
    }
  }

  /** What a tap with the Clear tool is aimed at: the tree or rock in the picture, else the ground. */
  private clearSpot(x: number, y: number): number {
    const thing = this.village.pickThing(x, y);
    return thing && !thing.building ? thing.tile : this.village.pick(x, y, layoutOf(this.state));
  }

  /** The building under the pointer waiting to be set down, new or moved. */
  private carrying(): BuildingId | null {
    const { tool } = this.view;
    if (tool.kind === 'build') return tool.id;
    return tool.kind === 'move' ? this.state.buildings.find((b) => b.id === tool.id)?.kind ?? null : null;
  }

  private pickUp(id: number): void {
    const b = this.state.buildings.find((o) => o.id === id);
    if (!b) return;
    this.view.tool = { kind: 'move', id };
    this.view.flip = b.flip;
    this.seen.hover = tileAt(b.x, b.y);
    audio.play('click');
  }

  /** Two-tile buildings sit round the pointer rather than below it. */
  private centred(tile: number): number {
    const kind = this.carrying();
    if (tile < 0 || !kind || BUILDINGS[kind].size === 1) return tile;
    return tileAt(Math.max(0, tileX(tile) - 1), Math.max(0, tileY(tile) - 1));
  }

  private tap(x: number, y: number, touch: boolean): void {
    audio.unlock();
    const { view } = this;
    this.seen.track = null;
    this.hover(x, y);
    const layout = layoutOf(this.state);
    const tile = this.village.pick(x, y, layout);
    const thing = this.village.pickThing(x, y);
    const house = thing?.building?.id ?? (tile >= 0 && layout.occupied[tile] ? layout.occupied[tile] : null);
    if (this.carrying()) {
      // Fingers hide what they point at, so a touch only moves the outline.
      if (!touch) this.act('confirmPlace', '', '');
      this.paint();
      return;
    }
    if (view.tool.kind === 'move') {
      if (house !== null) this.pickUp(house);
      this.paint();
      return;
    }
    if (view.tool.kind === 'clear') {
      const spot = this.clearSpot(x, y);
      if (spot < 0) return;
      if (house !== null && (thing?.building || layout.occupied[spot])) this.open('building', house);
      else this.run(clearTile(this.state, spot), 'build');
      this.paint();
      return;
    }
    // A tree or roof at the edge of your land leans over the mist behind it.
    const plot = thing ? plotOf(tileX(thing.tile), tileY(thing.tile)) : this.village.pickPlot(x, y);
    if (plot >= 0 && !this.state.plots[plot]) {
      const why = plotProblem(this.state, plot);
      if (why) this.toast(why, 'bad');
      else if (this.sure(`plot${plot}`)) this.run(buyPlot(this.state, plot), 'goal');
      else this.toast(`This land costs ${plotCost(this.state)} coins. Tap it again to buy.`);
      return;
    }
    const near = this.villagerNear(tile);
    const passer = near === null ? undefined : this.state.villagers.find((v) => v.id === near);
    const b = this.state.buildings.find((o) => o.id === house);
    // Somebody standing in front of a building is the one meant.
    if (b && !(passer && passer.x + passer.y + 1 > b.x + b.y + BUILDINGS[b.kind].size && !layout.occupied[tile])) this.open('building', b.id);
    else if (near !== null) this.open('villager', near);
    else {
      if (thing && !view.panel && this.clearTips++ < 3) this.toast('To remove trees and rocks, open Build and choose Clear.');
      this.act('close', '', '');
    }
    this.paint();
  }

  private villagerNear(tile: number): number | null {
    if (tile < 0) return null;
    let best: number | null = null, least = 1.3;
    for (const v of this.state.villagers) {
      if (v.task.kind === 'away' || v.task.kind === 'rest' || v.task.kind === 'work') continue;
      const d = Math.hypot(v.x - tileX(tile), v.y - tileY(tile));
      if (d < least) { least = d; best = v.id; }
    }
    return best;
  }

  private drawRoad(x: number, y: number, phase: 'start' | 'move' | 'end' | 'cancel'): void {
    audio.unlock();
    if (phase === 'cancel') this.stroke = null;
    else {
      const tile = this.village.pick(x, y, layoutOf(this.state));
      if (phase === 'start') this.stroke = tile >= 0 ? { from: tile, line: [tile] } : null;
      else if (this.stroke && tile >= 0) this.stroke.line = elbow(this.stroke.from, tile);
      this.seen.hover = tile;
      if (phase === 'end' && this.stroke) {
        this.run(layRoad(this.state, this.stroke.line), 'build');
        this.stroke = null;
      }
    }
    this.paintTool();
  }

  /** Drag a box: over trees and rocks or, when it starts on a road, over roads. A plain tap clears one tile of either. */
  private drawClearing(x: number, y: number, phase: 'start' | 'move' | 'end' | 'cancel'): void {
    // The tree or rock in the picture counts, not the ground hidden behind it.
    const tile = this.clearSpot(x, y);
    if (phase === 'cancel') this.stroke = null;
    else if (phase === 'start') this.stroke = tile >= 0 ? { from: tile, line: [tile] } : null;
    else if (this.stroke && tile >= 0) this.stroke.line = box(this.stroke.from, tile);
    this.seen.hover = tile;
    if (phase === 'end' && this.stroke) {
      const { line } = this.stroke, roads = this.takesRoads();
      this.stroke = null;
      if (line.length === 1) return this.tap(x, y, false);
      audio.unlock();
      this.run(clearArea(this.state, line, roads), 'build');
    } else if (phase === 'end') return this.tap(x, y, false);
    this.paintTool();
  }

  // -------------------------------------------------------------- actions

  private run(r: Result, sound: SfxName = 'click'): boolean {
    if (!r.ok) {
      this.toast(r.why, 'bad');
      audio.play('deny');
      return false;
    }
    this.state = r.state;
    audio.play(sound);
    if (r.text) this.toast(r.text, 'good');
    return true;
  }

  /** First press arms a button, the second one within four seconds goes through. */
  private sure(key: string): boolean {
    if (this.view.sure === key) {
      this.view.sure = null;
      return true;
    }
    this.view.sure = key;
    setTimeout(() => { if (this.view.sure === key) this.view.sure = null; }, 4000);
    return false;
  }

  private open(panel: PanelId, id?: number): void {
    const { view } = this;
    view.trail = [];
    view.panel = panel;
    if (panel === 'building') view.building = id ?? null;
    if (panel === 'villager') { view.villager = id ?? null; view.slot = null; }
    if (panel !== 'building' && panel !== 'villager') view.tool = { kind: 'none' };
    this.at('body').scrollTop = 0;
    audio.play('page');
  }

  /** Open a villager or building from inside another panel, remembering the way back. */
  private follow(panel: 'building' | 'villager', id: number): void {
    const { view } = this;
    const from = view.panel;
    const trail = from ? [...view.trail, { panel: from, id: from === 'building' ? view.building : from === 'villager' ? view.villager : null, scroll: this.at('body').scrollTop }] : [];
    // Returning to somewhere already on the trail shortens it instead of going round in circles.
    const seen = trail.findIndex((t) => t.panel === panel && t.id === id);
    this.open(panel, id);
    view.trail = seen >= 0 ? trail.slice(0, seen) : trail;
  }

  private back(): void {
    const trail = [...this.view.trail];
    let to = trail.pop();
    // A building can be pulled down while its worker is on show.
    while (to?.panel === 'building' && !this.state.buildings.some((b) => b.id === to?.id)) to = trail.pop();
    if (!to) {
      this.act('close', '', '');
      return;
    }
    this.open(to.panel, to.id ?? undefined);
    this.view.trail = trail;
    this.paint();
    this.at('body').scrollTop = to.scroll;
  }

  act(name: string, a: string, b: string): void {
    const { view, state: s } = this;
    const id = Number(a);
    switch (name) {
      case 'panel': if (view.panel === a) this.act('close', '', ''); else this.open(a as PanelId); break;
      case 'close': view.panel = null; view.building = null; view.villager = null; break;
      case 'building': case 'villager': this.follow(name, id); break;
      case 'back': this.back(); break;
      case 'letGo': this.seen.track = null; break;
      case 'honour': view.peopleTab = 'ranking'; view.rankBy = a as View['rankBy']; view.shown = 40; this.open('people'); break;
      case 'speed': view.speed = id; audio.play('click'); break;
      case 'goal': view.goalOpen = !view.goalOpen; break;
      case 'buildTab': view.buildTab = a as View['buildTab']; break;
      case 'peopleTab': view.peopleTab = a as View['peopleTab']; view.shown = 40; break;
      case 'folk': view.folk = view.folk === a ? null : a; break;
      case 'rankBy': view.rankBy = a as View['rankBy']; view.shown = 40; break;
      case 'good': view.good = view.good === a ? null : a as View['good']; break;
      case 'armoury': view.peopleTab = 'gear'; view.shown = 40; this.open('people'); break;
      case 'chronicle': view.almanacTab = 'chronicle'; this.open('almanac'); break;
      case 'almanacTab': view.almanacTab = a as View['almanacTab']; break;
      case 'more': view.shown += 40; break;

      case 'road': case 'clear': view.tool = { kind: name }; view.panel = null; break;
      case 'place':
        view.tool = { kind: 'build', id: a as BuildingId };
        view.panel = null;
        // Start in the middle of the screen, where a finger can see it.
        this.hover(innerWidth / 2, innerHeight * 0.42);
        break;
      case 'confirmPlace':
        if (this.seen.hover < 0) break;
        if (view.tool.kind === 'build') this.run(build(s, view.tool.id, tileX(this.seen.hover), tileY(this.seen.hover), view.flip), 'build');
        else if (view.tool.kind === 'move' && view.tool.id !== null && this.run(moveBuilding(s, view.tool.id, tileX(this.seen.hover), tileY(this.seen.hover), view.flip), 'build')) view.tool = { kind: 'move', id: null };
        break;
      case 'turn':
        if (this.carrying()) view.flip = !view.flip;
        else if (id) this.run(turnBuilding(s, id), 'build');
        break;
      case 'move':
        view.tool = { kind: 'move', id: null };
        view.panel = null;
        if (a) this.pickUp(id);
        break;
      case 'putDown': view.tool = { kind: 'none' }; this.stroke = null; view.panel = null; break;
      case 'done': view.tool = { kind: 'none' }; this.stroke = null; view.panel = 'build'; break;

      case 'assign': this.run(assign(s, id, b === '' ? null : Number(b))); break;
      case 'train': this.run(trainCaptain(s, id), 'clash'); break;
      case 'trainAll': this.run(trainCaptains(s), 'clash'); break;
      case 'employ': this.run(employ(s)); break;
      case 'assignBest': this.run(assignBest(s, id)); break;
      case 'crop': this.run(setCrop(s, id, b as CropId)); break;
      case 'recipe': this.run(setRecipe(s, id, b === '' ? null : (b as RecipeId))); break;
      case 'upgrade': this.run(upgrade(s, id), 'level'); break;
      case 'demolish': if (this.sure(`demolish${id}`) && this.run(demolish(s, id), 'gate')) this.act('close', '', ''); break;

      case 'farewell': if (this.sure(`farewell${id}`) && this.run(farewell(s, [id]), 'gate')) { if (view.trail.length) this.back(); else this.open('people'); } break;
      case 'thinOut': if (this.sure('thinOut')) this.run(farewell(s, crowd(s)), 'gate'); break;
      case 'allWaiting': view.allWaiting = !view.allWaiting; break;
      case 'letIn': if (named(s).length < nameRoom(s) || this.sure(`letIn${id}`)) this.run(letIn(s, id), 'bell'); break;
      case 'retire': if (this.sure(`retire${id}`)) this.run(retire(s, id), 'page'); break;
      case 'settle': this.run(welcomeSettler(s), 'bell'); break;
      case 'makeGear': this.run(makeGear(s, a), 'clash'); break;
      case 'slot': view.slot = view.slot === a ? null : (a as GearSlot); break;
      case 'equip': if (view.villager !== null) this.run(equip(s, view.villager, a as GearSlot, b || null)); break;
      case 'squad': this.run(setSquad(s, id, !s.villagers.find((v) => v.id === id)?.squad)); break;
      case 'gift': this.run(giveGift(s, id, b as GoodId), 'level'); break;
      case 'find': {
        const v = s.villagers.find((o) => o.id === id);
        if (!v) break;
        if (v.task.kind === 'away') { this.toast(`${v.name} is away on a journey.`); break; }
        this.seen.track = { id, since: performance.now() };
        // On a phone the panel would cover the very person it is about.
        if (window.innerWidth < 760) this.act('close', '', '');
        break;
      }

      case 'offer': this.run(buyOffer(s, id), 'coin'); break;
      case 'request': this.run(fillRequest(s, id), 'coin'); break;
      case 'festival': this.run(holdFestival(s), 'goal'); break;
      case 'tech': view.tech = a as TechId; break;
      case 'study': if (this.run(study(s, a as TechId), 'goal')) view.tech = null; break;
      case 'site': view.site = a as ExpeditionId; view.party = view.party.filter((m) => s.villagers.some((v) => v.id === m && v.task.kind !== 'away')); break;
      case 'party':
        if (view.party.includes(id)) view.party = view.party.filter((m) => m !== id);
        else if (view.party.length < 3) view.party = [...view.party, id];
        else this.toast('Three is the most who can go.', 'bad');
        break;
      case 'depart': if (view.site && this.run(sendExpedition(s, view.site, view.party), 'horn')) { view.party = []; view.site = null; } break;

      case 'clan': view.clan = a; audio.play('page'); break;
      case 'land': view.clan = a === 'melayu' ? MELAYU_IDS[0] : null; audio.play('page'); break;
      case 'whole': view.whole = !view.whole; audio.play('page'); break;
      case 'formation': this.state = { ...s, formation: a as FormationId }; audio.play('click'); break;
      case 'envoy': this.run(sendGift(s, a), 'coin'); break;
      case 'truce': this.run(askTruce(s, a), 'bell'); break;
      case 'tribute': this.run(demandTribute(s, a), 'horn'); break;
      case 'pledge': this.run(askPledge(s, a), 'goal'); break;
      case 'march':
        // Turning on a friend across the sea costs every friendship there, so ask twice.
        if (landOf(a) === 'melayu' && isAlly(s, a) && !this.sure(`march${a}`)) break;
        this.beginBattle({ kind: 'conquest', clan: a }); break;
      case 'foe': view.foe = a === 'raid' ? 'raid' : 'challenge'; this.open('foe'); break;
      case 'challenge': if (s.challenge) this.beginBattle({ kind: 'challenge', clan: s.challenge.id }); break;
      case 'welcomeHero': this.run(welcomeVisitor(s), 'goal'); break;
      case 'refuseHero': this.state = { ...s, visitor: null }; audio.play('page'); break;
      case 'defend': if (s.raid) this.beginBattle({ kind: 'raid', clan: s.raid.clan }); break;
      case 'payRaid': this.run(payRaiders(s), 'coin'); break;

      case 'autoOn':
        this.state = { ...s, auto: { ...s.auto, on: !s.auto.on } };
        this.untilSteward = 0;
        audio.play('bell');
        break;
      case 'autoJob': this.state = { ...s, auto: { ...s.auto, [a as AutoJob]: !s.auto[a as AutoJob] } }; audio.play('click'); break;
      case 'autoReserve': this.state = { ...s, auto: { ...s.auto, reserve: id } }; audio.play('click'); break;
      case 'setting': this.toggle(a as keyof GameState['settings']); break;
      case 'colour': this.state = { ...s, clanColour: a }; break;
      case 'export': view.saveText = ''; queueMicrotask(() => { const box = this.at('save-text') as HTMLTextAreaElement | null; if (box) { box.value = serialise(this.state); box.select(); } }); break;
      case 'import': view.saveText = ''; queueMicrotask(() => { const box = this.at('save-text') as HTMLTextAreaElement | null; if (box) { box.value = ''; box.focus(); } }); break;
      case 'copySave': this.copySave(); break;
      case 'readSave': if (this.sure('readSave')) this.readSave(); break;
      case 'newPlus': if (s.lesson === null && united(s) && this.sure('newPlus')) this.replace(newGamePlus(s)); break;
      case 'refit': if (this.sure('refit')) this.refit(); break;
      case 'asIs': this.state = this.before = { ...s, asIs: true }; this.toast('It stays as it is. You can change your mind in Setup.', 'good'); this.save(); break;
      case 'unfit': if (this.sure('unfit')) this.unfit(); break;
      case 'newGame': if (this.sure('newGame')) this.startOver(); break;
      case 'lessons': this.save(); this.learn(); break;
      case 'skipLesson': if (this.sure('skipLesson')) this.leaveLesson(); break;

      case 'startColour': if (this.starting) { this.starting.colour = a; this.paintStart(); } break;
      case 'startHero': if (this.starting) { this.starting.hero = a as HeroId; this.paintStart(); } break;
      case 'learn': this.learn(); break;
      case 'straight': this.openStart('clan'); break;
      case 'graduate': this.leaveLesson(); break;
      case 'begin': this.begin(); break;
      default: this.battleAct(name, a);
    }
  }

  private battleAct(name: string, a: string): void {
    const f = this.fight;
    if (!f) return;
    switch (name) {
      case 'skill': if (!useSkill(f.battle, Number(a))) audio.play('deny'); break;
      case 'order': if (orderFormation(f.battle, a as FormationId)) { this.state = { ...this.state, formation: a as FormationId }; audio.play('horn'); } break;
      case 'pick':
        f.pick = f.pick === Number(a) ? -1 : Number(a);
        if (f.battle.lead >= 0 && f.pick !== f.battle.lead) release(f.battle);
        audio.play('click');
        break;
      case 'stance': if (orderStance(f.battle, f.pick, a as 'charge' | 'hold')) audio.play('horn'); break;
      case 'lead':
        if (Number(a) < 0) release(f.battle);
        else if (takeLead(f.battle, Number(a))) { this.field.follow(); audio.play('skill'); }
        else this.toast('That captain cannot lead now.', 'bad');
        break;
      case 'beginFight': beginFight(f.battle); this.field.follow(); break;
      case 'callOff': this.closeFight(); break;
      case 'recentre': this.field.follow(); break;
      case 'auto': f.battle.autoSkills = !f.battle.autoSkills; this.state = { ...this.state, settings: { ...this.state.settings, autoSkills: f.battle.autoSkills } }; break;
      case 'battleSpeed': f.speed = Number(a); f.paused = false; break;
      case 'battlePause': f.paused = !f.paused; break;
      case 'retreat': if (f.sure) retreat(f.battle); else { f.sure = true; setTimeout(() => { f.sure = false; }, 4000); } break;
      case 'leaveBattle': this.closeFight(); this.save(); break;
    }
  }

  private closeFight(): void {
    const kind = this.fight?.cause.kind;
    this.fight = null;
    this.held.clear();
    this.at('war').hidden = true;
    audio.setMood('village');
    this.view.panel = kind === 'conquest' ? 'clans' : null;
  }

  private toggle(key: keyof GameState['settings']): void {
    this.state = { ...this.state, settings: { ...this.state.settings, [key]: !this.state.settings[key] } };
    this.applySettings();
    audio.play('click');
  }

  private applySettings(): void {
    audio.configure(this.state.settings);
    this.atlas.setSheetArt(this.state.settings.sheetArt);
    this.village.artChanged();
  }

  // -------------------------------------------------------------- saves

  save(): void {
    if (this.starting) return;
    this.untilSave = SAVE_EVERY;
    this.view.canSave = saveLocal(this.state);
  }

  private replace(next: GameState): void {
    this.state = this.before = next;
    const { canSave, speed, canUnfit } = this.view;
    Object.assign(this.view, newView(), { canSave, speed, canUnfit });
    this.applySettings();
    this.village.centreOn(40, 42);
    this.save();
  }

  /** Make an older village smaller, keeping a copy to go back to. */
  private refit(): void {
    const old = this.state;
    const r = refit(old);
    if (!r.ok) return this.toast(r.why, 'bad');
    const kept = keepBefore(old);
    this.replace(r.state);
    this.view.canUnfit = kept;
    this.toast(kept ? 'The village fits its rank. The old one can be brought back in Setup.' : 'The village fits its rank.', 'good');
  }

  private unfit(): void {
    const old = loadBefore();
    if (!old) return this.toast('The old village could not be found.', 'bad');
    this.replace({ ...old, asIs: true });
    keepBefore(null);
    this.view.canUnfit = false;
    this.toast('Your old village is back.', 'good');
  }

  private copySave(): void {
    const box = this.at('save-text') as HTMLTextAreaElement;
    navigator.clipboard?.writeText(box.value).then(() => this.toast('Copied.', 'good')).catch(() => { box.select(); this.toast('Copying was refused. The text is selected, so press Ctrl+C.', 'bad'); });
  }

  private readSave(): void {
    try {
      const next = deserialise((this.at('save-text') as HTMLTextAreaElement).value.trim());
      this.replace(next);
      this.toast(`Welcome back to ${next.clanName}.`, 'good');
    } catch (error) {
      this.toast(`That text is not a village save. ${error instanceof Error ? error.message : ''}`, 'bad');
    }
  }

  private begin(): void {
    if (!this.starting) return;
    const name = (this.at('start-name') as HTMLInputElement).value.trim().slice(0, 16) || 'Hinata';
    const s = draftOf(this.state);
    s.clanName = name;
    s.clanColour = this.starting.colour;
    joinHero(s, this.starting.hero);
    this.state = this.before = s;
    this.starting = null;
    render(this.at('start'), '');
    audio.play('bell');
    this.save();
  }

  // -------------------------------------------------------------- battles

  private beginBattle(cause: BattleCause): void {
    if (!musterable(this.state).length) { this.toast('Muster a squad first.', 'bad'); return; }
    const battle = deployBattle(battleFor(this.state, cause), this.state.settings.autoSkills);
    const kits = new Map(this.state.villagers.filter((v) => v.squad).map((v) => [v.id, kitOf(v)]));
    this.fight = { battle, cause, kits, speed: 1, paused: false, sure: false, spoils: null, pick: -1, to: null, foe: -1, wandering: false };
    this.owedBattle = 0;
    this.field.reset(kits);
    this.at('war').hidden = false;
    audio.setMood('battle');
  }

  /** Hands on the battlefield: drag captains, give orders, look around, or steer the one you lead. */
  private bindField(): void {
    const { field } = this;
    let start = { x: 0, y: 0 };
    let slid = false;
    let steering = false;
    const steerTo = (f: BattleView, x: number, y: number): void => {
      const { battle: b } = f;
      const hero = b.units.find((u) => u.squad === b.lead && u.hero);
      if (!hero) return;
      const to = field.toField(x, y);
      const dx = to.x - hero.x, dy = to.y - hero.y, d = Math.hypot(dx, dy);
      const push = Math.min(1, d / 60);
      b.steer = d < 10 ? { x: 0, y: 0 } : { x: (dx / d) * push, y: (dy / d) * push };
    };
    /** Send the chosen squad to a point, or at the enemy standing there. */
    const send = (f: BattleView, x: number, y: number, touch: boolean): void => {
      const at = field.squadAt(f.battle, x, y, touch);
      const done = f.battle.phase === 'fight' && at >= 0 && f.battle.squads[at].side === 1
        ? orderAttack(f.battle, f.pick, at) : (({ x: fx, y: fy }) => orderMove(f.battle, f.pick, fx, fy))(field.toField(x, y));
      if (done) audio.play('click');
    };
    bindMap(field.canvas, {
      pan: (dx, dy) => field.pan(dx, dy),
      zoom: (k, x, y) => field.zoomAt(k, x, y),
      hover: (x, y) => { if (this.fight) this.fight.foe = this.enemyAt(x, y); },
      leave: () => { if (this.fight) this.fight.foe = -1; },
      putDown: () => {
        const f = this.fight;
        if (!f) return false;
        release(f.battle);
        f.pick = -1;
        this.paint();
        return true;
      },
      tap: (x, y, touch) => {
        const f = this.fight;
        audio.unlock();
        if (!f || f.battle.outcome || f.pick < 0) return;
        send(f, x, y, touch);
        this.paint();
      },
      drawing: (x, y, touch) => {
        const f = this.fight;
        if (!f || f.battle.outcome) return false;
        steering = f.battle.lead >= 0;
        if (steering) return true;
        const at = field.squadAt(f.battle, x, y, touch);
        if (at < 0 || f.battle.squads[at].side !== 0) return false;
        f.pick = at;
        return true;
      },
      stroke: (x, y, phase) => {
        const f = this.fight;
        if (!f) return;
        if (steering) {
          if (phase === 'end' || phase === 'cancel') f.battle.steer = { x: 0, y: 0 };
          else steerTo(f, x, y);
          return;
        }
        if (phase === 'start') { start = { x, y }; slid = false; }
        slid ||= Math.hypot(x - start.x, y - start.y) > 12;
        if (phase === 'move' && slid) {
          const to = field.toField(x, y);
          f.foe = this.enemyAt(x, y);
          f.to = { x: Math.max(60, f.battle.phase === 'deploy' ? Math.min(DEPLOY_X, to.x) : to.x), y: Math.max(24, Math.min(FIELD_D - 24, to.y)) };
        }
        if (phase === 'end' && slid) send(f, x, y, false);
        if (phase === 'end' || phase === 'cancel') f.to = null;
        audio.unlock();
        this.paint();
      },
    });
  }

  private enemyAt(x: number, y: number): number {
    const f = this.fight;
    const at = f && f.battle.phase === 'fight' ? this.field.squadAt(f.battle, x, y, false) : -1;
    return at >= 0 && f?.battle.squads[at].side === 1 ? at : -1;
  }

  /** WASD walks the captain in hand, or slides the view when there is none. */
  private steerField(f: BattleView, dt: number): void {
    const h = (k: string, w: string): number => (this.held.has(k) || this.held.has(w) ? 1 : 0);
    const x = h('arrowright', 'd') - h('arrowleft', 'a'), y = h('arrowdown', 's') - h('arrowup', 'w');
    if (f.battle.lead >= 0) {
      if (x || y) { f.battle.steer = { x, y }; this.keyed = true; }
      else if (this.keyed) { f.battle.steer = { x: 0, y: 0 }; this.keyed = false; }
    } else if (x || y) this.field.pan(-x * 620 * dt, -y * 620 * dt);
  }

  private stepFight(f: BattleView, dt: number, now: number): void {
    this.steerField(f, dt);
    f.wandering = this.field.wandering;
    if (!f.paused && !f.battle.outcome) {
      this.owedBattle = Math.min(CATCH_UP * f.speed, this.owedBattle + dt * f.speed);
      while (this.owedBattle >= BATTLE_STEP && !f.battle.outcome) {
        this.field.capture(f.battle);
        stepBattle(f.battle);
        this.owedBattle -= BATTLE_STEP;
      }
    }
    if (f.battle.events.length) {
      for (const e of f.battle.events) {
        const sound = SOUND[e.kind];
        if (sound) audio.play(sound);
      }
      this.field.note(f.battle, f.battle.events, now);
      f.battle.events = [];
    }
    if (f.battle.outcome && !f.spoils) {
      const { state, spoils } = settleBattle(this.state, f.cause, f.battle);
      this.state = this.before = state;
      f.spoils = spoils;
      audio.play(spoils.won ? 'win' : 'loss');
      this.save();
      this.paint();
    }
  }

  // -------------------------------------------------------------- the loop

  frame(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.untilPaint -= dt;
    if (this.fight) {
      this.stepFight(this.fight, dt, now);
      this.field.draw(this.fight.battle, seasonOf(this.state.day), now, dt, this.owedBattle / BATTLE_STEP, this.at('war-orders').offsetHeight, this.at('war-top').offsetHeight, { squad: this.fight.pick, to: this.fight.to, foe: this.fight.foe });
      if (this.untilPaint <= 0) this.paint();
      return;
    }
    this.steer(dt);
    if (!this.starting) {
      this.owed = Math.min(CATCH_UP * Math.max(1, this.view.speed), this.owed + dt * this.view.speed);
      const steps = Math.floor(this.owed / STEP);
      if (steps > 0) {
        const { state, events } = advanceVillage(this.state, steps * STEP);
        this.before = this.state;
        this.state = state;
        this.owed -= steps * STEP;
        this.untilSteward -= steps * STEP;
        if (this.untilSteward <= 0) this.steward();
        this.village.note(events, now);
        for (const e of events) {
          if (e.kind === 'notice') this.toast(e.text, e.tone);
          else if (e.kind === 'goal') { this.toast(e.text, 'good'); audio.play('goal'); }
          else if (e.kind === 'sale') audio.play('coin');
          else if (e.kind === 'levelUp') audio.play('level');
          else if (e.kind === 'newSeason') { this.toast(`${e.season[0].toUpperCase()}${e.season.slice(1)} has come.`); audio.play('bell'); }
        }
      }
      this.untilSave -= dt;
      if (this.untilSave <= 0) this.save();
    }
    const { view, seen } = this;
    seen.before = this.before;
    seen.blend = this.owed / STEP;
    seen.flip = view.flip;
    seen.selectedBuilding = view.tool.kind === 'move' ? view.tool.id : view.panel === 'building' ? view.building : null;
    seen.selectedVillager = view.panel === 'villager' ? view.villager : null;
    if (seen.track && ((view.panel && !(view.panel === 'villager' && view.villager === seen.track.id)) || view.tool.kind !== 'none')) seen.track = null;
    seen.weather = forecast(this.state);
    seen.tool = view.tool.kind === 'road' ? { kind: 'road', line: this.stroke?.line ?? [], bad: this.stroke ? this.roadCost(this.stroke.line) > this.state.coins : false }
      : view.tool.kind === 'clear' ? { kind: 'clear', ...this.marked() } : view.tool;
    this.village.draw(this.state, seen, now);
    if (this.untilPaint <= 0) this.paint();
  }

  private steward(): void {
    this.untilSteward = STEWARD_EVERY;
    if (!this.state.auto.on) return;
    const { state, news } = runSteward(this.state);
    this.state = state;
    if (news.length) this.view.news = [...news.reverse(), ...this.view.news].slice(0, 12);
  }

  private steer(dt: number): void {
    if (!this.held.size) return;
    this.seen.track = null;
    const h = (k: string, w: string): number => (this.held.has(k) || this.held.has(w) ? 1 : 0);
    const speed = 620 * dt;
    this.village.pan((h('arrowleft', 'a') - h('arrowright', 'd')) * speed, (h('arrowup', 'w') - h('arrowdown', 's')) * speed);
  }

  // -------------------------------------------------------------- the page

  /** Refresh the HTML. Runs about four times a second and after every action. */
  paint(): void {
    this.untilPaint = 0.25;
    const { state: s, view: v, fight } = this;
    if (fight) {
      render(this.at('war-top'), battleTop(fight));
      render(this.at('war-orders'), battleOrders(fight, this.atlas));
      render(this.at('report'), battleReport(fight));
      return;
    }
    const page: Page = { s, v, art: this.atlas };
    render(this.at('top'), topBar(s, v));
    render(this.at('dock'), dock(s, v, TECH_IDS.some((t) => studyProblem(s, t) === null)));
    render(this.at('goal'), goalCard(s, v));
    render(this.at('auto'), autoButton(s, v.panel === 'auto'));
    render(this.at('raid'), v.panel || this.seen.track || v.tool.kind !== 'none' ? '' : raidCard(s, v));
    this.map.draw(s, this.village.viewCorners());
    const panel = this.at('panel');
    panel.hidden = v.panel === null;
    if (v.panel) {
      const def = PANELS[v.panel];
      const title = v.panel === 'building' ? BUILDINGS[s.buildings.find((b) => b.id === v.building)?.kind ?? 'house'].name : v.panel === 'villager' ? s.villagers.find((o) => o.id === v.villager)?.name ?? '' : def.title;
      panel.classList.toggle('wide', !!def.wide);
      this.at('hud').classList.toggle('covered', !!def.wide);
      (panel.querySelector('h2') as HTMLElement).textContent = title;
      (panel.querySelector('.back') as HTMLElement).hidden = !v.trail.length || (v.panel !== 'building' && v.panel !== 'villager');
      const step = def.wide ? lessonStep(s) : null;
      render(this.at('body'), `${step ? `<p class="lessonline"><b>${esc(step.title)}.</b> ${esc(step.text)}</p>` : ''}${def.html(page)}`);
    }
    else this.at('hud').classList.remove('covered');
    this.centreMap();
    this.paintTool();
    this.teach();
  }

  // -------------------------------------------------------------- lessons

  private learn(): void {
    this.starting = null;
    render(this.at('start'), '');
    this.replace(newLesson(this.state.clanName, this.state.clanColour));
    audio.play('bell');
  }

  /** As on a first visit: lessons or not, then a name. Nothing is saved until the village is founded. */
  private startOver(): void {
    this.openStart('welcome');
    this.replace({ ...newGame(freshSeed()), settings: this.state.settings });
    dropSave();
    this.paintStart();
  }

  /** Back to the real village if there is one, otherwise on to founding it. */
  private leaveLesson(): void {
    dropLesson();
    let kept: GameState | null = null;
    try { kept = loadLocal(); } catch { /* main.ts has already set a broken save aside. */ }
    const { settings, clanName, clanColour } = this.state;
    this.starting = null;
    render(this.at('start'), '');
    if (kept) this.replace(kept);
    else {
      this.starting = { step: 'clan', colour: clanColour, hero: COMPANIONS[0] };
      this.replace({ ...newGame(freshSeed(), clanName, clanColour), settings });
      this.paintStart();
    }
  }

  /** Move the lessons on, and light up the next thing to press. */
  private teach(): void {
    const { view } = this;
    const next = advanceLesson(this.state, view);
    if (next) {
      this.state = next;
      audio.play('goal');
      this.untilPaint = 0;
      if (lessonOver(next)) this.openStart('done');
    }
    const step = this.starting ? null : lessonStep(this.state);
    const visible = (sel: string): Element | undefined => [...this.root.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0);
    const el = (typeof step?.point === 'function' ? step.point(this.state) : step?.point)?.map(visible).find((x) => x) ?? null;
    if (el !== this.lit) this.lit?.classList.remove('point');
    el?.classList.add('point');
    this.lit = el;
  }

  /** Tiles the Clear tool is pointed at: the box being dragged, or the one thing under the pointer. */
  private aim(): number[] {
    if (this.stroke && this.stroke.line.length > 1) return this.stroke.line;
    return this.seen.hover >= 0 ? [this.seen.hover] : [];
  }

  /** A drag that began on a road takes up roads and nothing else. */
  private takesRoads(): boolean {
    const from = this.stroke?.from ?? this.seen.hover;
    return from >= 0 && this.state.tiles[from] === Overlay.road;
  }

  /** What would go. */
  private marked(): { tiles: number[]; bad: boolean } {
    const c = clearing(this.state, this.aim(), this.takesRoads());
    return { tiles: c.tiles, bad: c.coins > this.state.coins };
  }

  /** Which campaign map is on show, or nothing. */
  private sheet = '';

  private roadCost(line: number[]): number {
    return line.reduce((n, i) => n + (this.state.tiles[i] === Overlay.road || roadProblem(this.state, i) ? 0 : roadPrice(this.state, i)), 0);
  }

  /** The campaign map is larger than its frame, so show the chosen province when the map first opens. */
  private centreMap(): void {
    const { view: v } = this;
    const map = v.panel === 'clans' ? this.at('body').querySelector('.map') : null;
    const sheet = map?.firstElementChild?.className ?? '';
    if (sheet === this.sheet) return;
    this.sheet = sheet;
    const spot = map?.querySelector<HTMLElement>('.prov[aria-pressed=true]');
    if (map && spot) map.scrollTo({ left: spot.offsetLeft - map.clientWidth / 2, top: spot.offsetTop - map.clientHeight / 2 });
  }

  private paintTool(): void {
    const { state: s, view: v } = this;
    const el = this.at('tool');
    const { tool } = v;
    const track = this.seen.track && s.villagers.find((o) => o.id === this.seen.track?.id);
    el.hidden = (tool.kind === 'none' && !track) || v.panel !== null;
    this.at('village').classList.toggle('tool', tool.kind !== 'none');
    if (tool.kind === 'none') {
      if (track) render(el, `<span class="what"><b>${esc(track.name)}</b><small>${doing(s, track)}</small></span>${button('villager', 'Details', { a: track.id })}${button('letGo', 'Stop following')}`);
      return;
    }
    if (tool.kind === 'build') {
      const i = this.seen.hover;
      const cost = buildPrice(s, tool.id, i >= 0 ? tileX(i) : undefined, i >= 0 ? tileY(i) : undefined);
      const why = i < 0 ? 'Point at a free spot.' : siteProblem(s, tool.id, tileX(i), tileY(i)) ?? shortfall(s, cost);
      render(el, toolBar(esc(BUILDINGS[tool.id].name), why ? esc(why) : `<span class="costs">${price(s, cost)}</span>`, why !== null, true));
    } else if (tool.kind === 'road') {
      const line = this.stroke?.line ?? [];
      const cost = this.roadCost(line);
      render(el, toolBar('Road', line.length ? `${line.length} tiles, ${cost} coins` : 'Drag to draw. Two fingers move the map.', cost > s.coins, false));
    } else if (tool.kind === 'move') {
      const b = s.buildings.find((o) => o.id === tool.id);
      const i = this.seen.hover;
      if (!b) { render(el, toolBar('Move', 'Tap a building to pick it up.', false, false)); return; }
      const [x, y] = [tileX(i), tileY(i)];
      const why = i < 0 ? 'Point at a free spot.' : b.x === x && b.y === y && v.flip !== b.flip ? null : moveProblem(s, b, x, y);
      const coins = i < 0 ? 0 : movePrice(s, b, x, y);
      render(el, toolBar(`Move ${esc(BUILDINGS[b.kind].name.toLowerCase())}`, why ? esc(why) : coins ? `${coins} coins to fell the trees` : 'Free', why !== null, true));
    } else {
      const at = this.aim();
      const c = clearing(s, at, this.takesRoads());
      const misty = !c.tiles.length && at.length > 0 && at.every((i) => !s.plots[plotOf(tileX(i), tileY(i))]);
      const parts = [c.trees ? many(c.trees, 'tree') : '', c.rocks ? many(c.rocks, 'rock') : '', c.roads ? many(c.roads, 'road tile') : ''].filter(Boolean).join(', ');
      render(el, toolBar('Clear', misty ? 'You do not own that land yet.' : parts ? `${parts}: ${c.roads ? `${c.refund} coins back` : `${c.coins} coins`}` : 'Drag over trees and rocks, or start on a road to take up roads. Two fingers move the map.', misty || c.coins > s.coins, false));
    }
  }

  private paintStart(): void {
    const st = this.starting;
    if (!st) return;
    if (st.step === 'welcome') {
      render(this.at('start'), `<div class="sheet" role="dialog" aria-label="Welcome"><h2>Shogun Hamlet</h2>
        <p>Raise a village, train its captains, and unite the islands.</p>
        <p>First time? An old steward will show you everything, from rice to war to peace, on a small island with three provinces. It does not take long.</p>
        ${button('learn', 'Show me how', { cls: 'btn main' })}${button('straight', 'I know the way')}</div>`);
      return;
    }
    if (st.step === 'done') {
      render(this.at('start'), `<div class="sheet" role="dialog" aria-label="Lessons finished"><h2>Congratulations!</h2>
        <p>Three provinces fly your banner: two won in battle, one won with kindness. You can farm, build, trade, study, arm your people, and choose between war and peace.</p>
        <p>The old steward bows and hands you the seal. From here on, the village is yours alone.</p>
        ${button('graduate', 'Stand on my own', { cls: 'btn main' })}</div>`);
      return;
    }
    render(this.at('start'), `<div class="sheet" role="dialog" aria-label="New village"><h2>Your own village</h2>
      <p>Five villagers, a cart of rice, and a letter that says this bend of the river is yours. Make it a town. Then unite the islands.</p>
      <h3><label for="start-name">Name your clan</label></h3><input id="start-name" maxlength="16" value="${esc(this.state.clanName)}" autocomplete="off">
      <h3>Choose your colour</h3>
      <div class="chips">${each(CLAN_COLOURS, (c, i) => button('startColour', `<i class="swatch" style="background:${c}"></i>`, { a: c, cls: 'chip', on: c === st.colour, label: `Colour ${i + 1}` }))}</div>
      <h3>Who travels with you?</h3>
      <div class="heroes">${each(COMPANIONS, (h) => button('startHero', `<b>${esc(HEROES[h].name)}</b><small>${esc(HEROES[h].title)}</small><small class="ok">${esc(giftText(h, 1))}</small><small class="warn">${esc(HEROES[h].flaw.say)}</small>`, { a: h, cls: 'chip', on: h === st.hero }))}</div>
      ${button('begin', 'Begin', { cls: 'btn main' })}</div>`);
  }

  toast(text: string, tone: 'good' | 'bad' | 'plain' = 'plain'): void {
    const box = this.at('toasts');
    const twin = [...box.children].find((c) => c.textContent === text);
    twin?.remove();
    while (box.children.length > 2) box.firstChild?.remove();
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = text;
    box.append(el);
    setTimeout(() => el.remove(), 3200 + text.length * 35);
  }
}

export const freshSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

/** Every tile in the box between two corners. */
export function box(from: number, to: number): number[] {
  const out: number[] = [];
  const [ax, bx] = [tileX(from), tileX(to)].sort((a, b) => a - b);
  const [ay, by] = [tileY(from), tileY(to)].sort((a, b) => a - b);
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) out.push(tileAt(x, y));
  return out;
}

/** The tiles of an L-shaped road, longer leg first. */
export function elbow(from: number, to: number): number[] {
  const x0 = tileX(from), y0 = tileY(from), x1 = tileX(to), y1 = tileY(to);
  const out: number[] = [];
  const wide = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  const run = (fixed: number, a: number, b: number, across: boolean): void => {
    for (let k = a; ; k += Math.sign(b - a)) {
      const i = across ? tileAt(k, fixed) : tileAt(fixed, k);
      if (!out.includes(i)) out.push(i);
      if (k === b) break;
    }
  };
  if (wide) { run(y0, x0, x1, true); run(x1, y0, y1, false); } else { run(x0, y0, y1, false); run(y1, x0, x1, true); }
  return out;
}
