/** Every shared interface of the game. Nothing in here runs. */

// ---------------------------------------------------------------- identifiers

export type GoodId =
  | 'rice' | 'tea' | 'soy' | 'buckwheat' | 'wood' | 'ore'
  | 'polishedRice' | 'soba' | 'miso' | 'sake' | 'planks' | 'iron' | 'tools' | 'blades' | 'plates';

export type CropId = 'rice' | 'tea' | 'soy' | 'buckwheat';

export type BuildingId =
  | 'manor' | 'house' | 'paddy' | 'field' | 'lumberCamp' | 'mine'
  | 'mill' | 'sawmill' | 'smithy' | 'brewery'
  | 'teaShop' | 'inn' | 'armory' | 'market'
  | 'storehouse' | 'studyHall' | 'dojo' | 'stable' | 'watchtower' | 'shrine'
  | 'sakura' | 'pine' | 'lantern';

export type BuildingRole = 'civic' | 'home' | 'raw' | 'workshop' | 'shop' | 'decor';

export type RecipeId =
  | 'polishRice' | 'millSoba' | 'sawPlanks' | 'smeltIron' | 'forgeTools' | 'forgeBlades' | 'forgePlates'
  | 'brewSake' | 'agedMiso';

export type TechId =
  | 'irrigation' | 'terraces' | 'teaCraft' | 'fermenting' | 'joinery' | 'masonry' | 'steelwork' | 'lamellar'
  | 'warHorses' | 'matchlocks' | 'castles' | 'hospitality' | 'logistics' | 'shadowArts' | 'drill' | 'cartography';

export type TechEffect =
  | { kind: 'building'; id: BuildingId }
  | { kind: 'recipe'; id: RecipeId }
  | { kind: 'crop'; id: CropId }
  | { kind: 'cropSpeed' | 'sale' | 'haul' | 'siege' | 'troops' | 'expedition' | 'traffic' | 'workSpeed'; value: number };

export type UnitClass = 'militia' | 'samurai' | 'archer' | 'cavalry' | 'gunner' | 'ninja' | 'beast';
export type BeastId = 'boar' | 'wolf' | 'bear' | 'monkey';
export type SkillId = 'rallyCry' | 'shieldWall' | 'arrowStorm' | 'cavalryCharge' | 'thunderVolley' | 'shurikenRain' | 'stampede';

export type GearSlot = 'weapon' | 'armor' | 'mount' | 'pet';
export type StatId = 'might' | 'agility' | 'wit' | 'craft';
export type TraitId =
  | 'earlyRiser' | 'greenThumb' | 'silverTongue' | 'nimbleHands' | 'ironLungs' | 'bookish'
  | 'ox' | 'fleetFooted' | 'braveheart' | 'daydreamer' | 'bigEater' | 'lucky';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherId = 'clear' | 'rain' | 'fog' | 'snow' | 'wind';
export type FormationId = 'arrowhead' | 'craneWing' | 'stoneWall' | 'looseLeaves';
export type TravellerKind = 'pilgrim' | 'peddler' | 'ronin' | 'courtier' | 'performer';
export type ProvinceTerrain = 'plain' | 'forest' | 'mountain' | 'coast' | 'marsh';
export type ExpeditionId = 'bambooPath' | 'mistFalls' | 'oldBattlefield' | 'smugglersCove' | 'cloudPeak' | 'sunkenShrine';
export type RankId = 0 | 1 | 2 | 3 | 4 | 5;

// ---------------------------------------------------------------- balance rows

export type GoodsMap = Partial<Record<GoodId, number>>;

export interface GoodDef {
  name: string;
  tier: 'raw' | 'crafted' | 'finished';
  price: number;
  /** Meals one unit provides; 0 when it cannot be eaten. */
  food: number;
  note: string;
}

export interface CropDef {
  name: string;
  good: GoodId;
  growDays: number;
  yield: number;
  seasons: SeasonId[];
  /** Grown in a flooded paddy rather than a dry field. */
  wet: boolean;
  tech?: TechId;
}

export interface RecipeDef {
  name: string;
  at: BuildingId;
  inputs: GoodsMap;
  output: GoodId;
  qty: number;
  seconds: number;
  tech?: TechId;
}

export interface BuildingDef {
  name: string;
  role: BuildingRole;
  note: string;
  size: 1 | 2;
  cost: { coins: number; goods: GoodsMap };
  workers: number;
  stat: StatId;
  tech?: TechId;
  rank?: RankId;
  max?: number;
  beds?: number;
  storage?: number;
  /** Raw producers without a recipe or crop, e.g. lumber camps. */
  gathers?: { good: GoodId; qty: number; seconds: number; near: 'forest' | 'rock' };
  sells?: GoodId[];
  charm?: { value: number; radius: number };
  insight?: number;
  training?: number;
  traffic?: number;
}

export type ComboEffect = 'sale' | 'recovery' | 'speed' | 'yield' | 'insight' | 'training';

export interface ComboDef {
  name: string;
  target: BuildingId;
  partner: BuildingId;
  radius: number;
  effect: ComboEffect;
  value: number;
}

export interface TechDef {
  name: string;
  note: string;
  insight: number;
  coins: number;
  requires: TechId[];
  effects: TechEffect[];
  /** Position in the tree drawing: column, row. */
  at: [number, number];
}

export interface GearDef {
  name: string;
  slot: GearSlot;
  note: string;
  cost: { coins: number; goods: GoodsMap };
  tech?: TechId;
  /** False when it can only be found or bought from a caravan. */
  forged: boolean;
  unit?: UnitClass;
  attack?: number;
  defence?: number;
  speed?: number;
  haul?: number;
  workSpeed?: number;
  antiCavalry?: number;
  /** Fights beside its owner. */
  beast?: BeastId;
  morale?: number;
  loot?: number;
  tint?: string;
  /** What it changes about the squad behind its owner. */
  perks?: Perks;
  /** Only ever found in this country. */
  land?: Land;
}

export interface TraitDef {
  name: string;
  note: string;
  workSpeed?: number;
  farm?: number;
  sale?: number;
  stamina?: number;
  walk?: number;
  wit?: number;
  haul?: number;
  attack?: number;
  morale?: number;
  appetite?: number;
  loot?: number;
}

export interface TravellerDef {
  name: string;
  purse: [number, number];
  wants: GoodId[];
  weight: number;
  rank: RankId;
  visits: number;
  robe: string;
}

export interface UnitDef {
  name: string;
  hp: number;
  attack: number;
  defence: number;
  range: number;
  speed: number;
  reload: number;
  skill: SkillId;
  /** Damage multiplier against other classes. */
  beats: Partial<Record<UnitClass, number>>;
}

export interface SkillDef {
  name: string;
  note: string;
  cooldown: number;
  duration: number;
}

export interface FormationDef {
  name: string;
  note: string;
  attack: number;
  defence: number;
  speed: number;
  ranged: number;
  /** Damage taken from behind is multiplied by this. */
  flankRisk: number;
  beats: FormationId;
}

/** One change the field makes to a kind of soldier: -0.1 is ten per cent less. */
export interface FieldEffect {
  who: UnitClass | 'all';
  stat: 'attack' | 'speed' | 'range';
  value: number;
}

export interface WeatherDef {
  name: string;
  note: string;
  effects: FieldEffect[];
}

/** What a newcomer with a name is good at. */
export type Bent = 'fighter' | 'runner' | 'scholar' | 'maker' | 'farmhand';

export interface ClanDef {
  name: string;
  province: string;
  general: string;
  colour: string;
  terrain: ProvinceTerrain;
  at: [number, number];
  links: string[];
  level: number;
  /** Walls to break: 0 is a field battle, 1 a fort, 2 a castle, 3 the shogun's seat. */
  walls: 0 | 1 | 2 | 3;
  boss?: boolean;
  temper: number;
  army: UnitClass[];
  formation: FormationId;
  /** Lies on the far map, reached by ship. */
  land?: Land;
  /** Whose soldiers these are, when not Malay. */
  folk?: Folk;
  /** Who moves in with you once this house is your friend. */
  sends?: HeroId;
  /** What its treasury holds. */
  prize?: string;
}

/** Whose people and whose country: decides how soldiers, forts and scenery look. */
export type Land = 'isles' | 'melayu';
/** How a squad is drawn. */
export type Dress = 'isles' | Folk | 'gajah';
/** The peoples of Tanah Melayu, each with arms and clothes of their own. */
export type Folk = 'melayu' | 'iban' | 'sabah';

export interface ExpeditionDef {
  name: string;
  note: string;
  days: number;
  danger: number;
  rank: RankId;
  loot: GoodsMap;
  coins: [number, number];
  finds: string[];
}

export interface RankDef {
  name: string;
  renown: number;
  squads: number;
  plots: number;
  /** The most villagers that settle in a place of this standing. */
  people: number;
  /** How many of them may be people with names. */
  names: number;
}

export type GoalCheck =
  | { kind: 'building'; id: BuildingId; count: number }
  | { kind: 'roads' | 'villagers' | 'sales' | 'provinces' | 'techs' | 'plots' | 'squads' | 'expeditions' | 'requests' | 'combos' | 'melayu'; count: number }
  | { kind: 'made'; id: GoodId; count: number };

export interface GoalDef {
  title: string;
  hint: string;
  check: GoalCheck;
  coins: number;
  renown: number;
}

// ---------------------------------------------------------------- village state

export interface Building {
  id: number;
  kind: BuildingId;
  x: number;
  y: number;
  level: number;
  input: GoodsMap;
  output: GoodsMap;
  progress: number;
  crop: CropId | null;
  /** Fixed recipe, or null to let the workshop choose. */
  recipe: RecipeId | null;
  /** Recipe in progress. */
  making: RecipeId | null;
  earned: number;
  /** Turned to face left instead of right. Looks only. */
  flip: boolean;
}

export type Task =
  | { kind: 'idle'; wait: number }
  | { kind: 'toWork' }
  | { kind: 'work' }
  | { kind: 'toHome' }
  | { kind: 'rest' }
  | { kind: 'fetch'; from: number; to: number; good: GoodId; qty: number }
  | { kind: 'deliver'; to: number; good: GoodId; qty: number }
  | { kind: 'away' };

export interface Walker {
  id: number;
  x: number;
  y: number;
  /** Tile indexes of the whole walk. Shared with the path cache, so never edited. */
  path: readonly number[];
  /** Position in `path` of the tile being walked to. */
  leg: number;
  dir: 1 | -1;
}

/** What a villager has done since arriving. */
export interface Deeds {
  /** Village hours spent at a post or carrying. */
  hours: number;
  hauled: number;
  /** Coins taken in shops they minded. */
  sold: number;
  wins: number;
}

/** What the common folk do, and go by. */
export type CallingId =
  | 'porter' | 'farmer' | 'woodcutter' | 'miner' | 'miller' | 'sawyer' | 'smith' | 'brewer' | 'armourer' | 'teaSeller' | 'innkeeper' | 'merchant' | 'scholar' | 'groom' | 'keeper';

export interface Villager extends Walker {
  name: string;
  /** Set for common folk, whose name and strengths follow their post. Null for people with a name of their own. */
  calling: CallingId | null;
  /** Where somebody with a name came from, when it was not here. */
  from: string | null;
  look: number;
  homeId: number;
  workId: number | null;
  stats: Record<StatId, number>;
  level: number;
  xp: number;
  stamina: number;
  traits: TraitId[];
  hero: HeroId | null;
  gear: Record<GearSlot, string | null>;
  squad: boolean;
  gifts: number;
  deeds: Deeds;
  task: Task;
}

export interface Traveller extends Walker {
  kind: TravellerKind;
  look: number;
  purse: number;
  visits: number;
  target: number | null;
  wait: number;
  seen: number[];
  mood: 'plain' | 'happy' | 'sad';
  leaving: boolean;
}

export interface PatronRequest {
  id: number;
  patron: string;
  good: GoodId;
  qty: number;
  coins: number;
  renown: number;
  due: number;
}

export interface CaravanOffer {
  gear: string | null;
  good: GoodId | null;
  qty: number;
  coins: number;
  sold: boolean;
}

export interface Caravan {
  until: number;
  offers: CaravanOffer[];
}

export interface ExpeditionRun {
  id: number;
  site: ExpeditionId;
  members: number[];
  returnDay: number;
}

export interface ProvinceState {
  owned: boolean;
  /** -100 at war … 100 sworn friends. */
  relation: number;
  tribute: number;
  gifted: number;
  truceUntil: number;
  weakened: number;
  /** Their gift of a person has been made. */
  sent: boolean;
}

export interface RaidWarning {
  clan: string;
  day: number;
  payoff: number;
}

export interface VillageEvent {
  day: number;
  text: string;
  tone: 'good' | 'bad' | 'plain';
}

export interface YearRecord {
  year: number;
  coins: number;
  renown: number;
  villagers: number;
  provinces: number;
  score: number;
}

export interface Totals {
  sales: number;
  earned: number;
  made: GoodsMap;
  expeditions: number;
  requests: number;
  battlesWon: number;
  battlesLost: number;
}

export interface Settings {
  sfx: boolean;
  music: boolean;
  sheetArt: boolean;
  autoSkills: boolean;
}

export type HeroId =
  | 'okuma' | 'shigure' | 'kinu' | 'tetsuba' | 'akane' | 'homura' | 'hayate' | 'fumiko'
  | 'genji' | 'botan' | 'raizo' | 'daigo' | 'sen' | 'tombo' | 'kaji' | 'yumeji'
  | 'awang' | 'damak' | 'melati' | 'waja' | 'kesuma' | 'wanAli' | 'mashhor' | 'gagap' | 'nadim' | 'samudera' | 'siti';

export interface HeroDef {
  name: string;
  title: string;
  story: string;
  look: number;
  stats: Record<StatId, number>;
  /** The kind of soldier they lead best. */
  suits: UnitClass;
  land?: Land;
  /** Whose clothes they wear, when not those of the Malay states. */
  folk?: Folk;
  /** Level, clothes and arms they arrive with. */
  level?: number;
  robe?: string;
  brings?: Partial<Record<GearSlot, string>>;
  /** `say` holds {n}, a percentage unless `plain`. */
  gift: { name: string; say: string; key: keyof Perks | keyof TraitDef; value: number; plain?: boolean };
  flaw: { name: string; say: string; key: keyof Perks | keyof TraitDef; value: number };
}

export type ChallengeId = 'boars' | 'umbrellas' | 'wolves' | 'bannerless' | 'monkeys' | 'ironDrum' | 'lanterns' | 'oldScar' | 'pirates';

export interface ChallengeDef {
  name: string;
  foe: string;
  colour: string;
  rank: RankId;
  text: string;
  army: UnitClass[];
  boss: string;
  beast?: BeastId;
  formation: FormationId;
  terrain: ProvinceTerrain;
  weather?: WeatherId;
  season?: SeasonId;
  /** What happens if nobody answers. */
  ignore: string;
  hero?: HeroId;
  gear?: string;
}

/** Jobs the steward can take over. */
export type AutoJob = 'work' | 'captains' | 'settle' | 'trade' | 'study' | 'build' | 'upgrade' | 'land' | 'trips' | 'festival' | 'raids';

export interface AutoPlan extends Record<AutoJob, boolean> {
  on: boolean;
  /** Coins the steward never spends below. */
  reserve: number;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  nextId: number;
  /** 1 on the first playthrough, 2 after the first New Game+. */
  cycle: number;
  clanName: string;
  clanColour: string;
  day: number;
  hour: number;
  coins: number;
  renown: number;
  insight: number;
  stock: Record<GoodId, number>;
  /** World overlay, one byte per tile: see Overlay in world.ts. */
  tiles: Uint8Array;
  /** Bumped whenever tiles, plots, buildings or crops move, so caches know to rebuild. */
  layoutRev: number;
  plots: boolean[];
  buildings: Building[];
  villagers: Villager[];
  travellers: Traveller[];
  techs: TechId[];
  gear: Record<string, number>;
  requests: PatronRequest[];
  caravan: Caravan | null;
  expeditions: ExpeditionRun[];
  provinces: Record<string, ProvinceState>;
  raid: RaidWarning | null;
  festivalUntil: number;
  lastFestival: number;
  hungry: boolean;
  goal: number;
  formation: FormationId;
  log: VillageEvent[];
  records: YearRecord[];
  totals: Totals;
  /** Someone at the gate looking for a fight, if anyone. */
  challenge: { id: ChallengeId; until: number } | null;
  /** Times each has been beaten. */
  beaten: Partial<Record<ChallengeId, number>>;
  /** A hero who would like to move in. */
  visitor: { hero: HeroId; until: number; coins: number } | null;
  /** Step of the lessons, or null in the real game. */
  lesson: number | null;
  settings: Settings;
  auto: AutoPlan;
  /** The player chose to keep a village larger than today's rules allow. */
  asIs: boolean;
  /** People with names who came when every name was taken. They wait as long as it takes. */
  waiting: Villager[];
  /** Which edition of the campaign maps this save has caught up with. */
  atlas: number;
  /** The highest rank whose fame has already brought somebody. */
  famed: number;
}

/** What a player command returns: the next state, or why nothing happened. */
export type Result = { ok: true; state: GameState; text?: string } | { ok: false; why: string };

/** Short-lived happenings the renderer and speakers react to. Never saved. */
export type SimEvent =
  | { kind: 'sale'; x: number; y: number; coins: number }
  | { kind: 'made'; x: number; y: number; good: GoodId; qty: number }
  | { kind: 'levelUp'; x: number; y: number; name: string }
  | { kind: 'notice'; text: string; tone: VillageEvent['tone'] }
  | { kind: 'newDay' }
  | { kind: 'newSeason'; season: SeasonId }
  | { kind: 'goal'; text: string };

// ---------------------------------------------------------------- world caches

export interface WorldTerrain {
  ground: Uint8Array;
  height: Uint8Array;
}

export interface BuildingLinks {
  /** Tile a walker stands on to use the building; -1 when boxed in. */
  door: number;
  /** The door is on a road that reaches the highway. */
  onRoad: boolean;
  bonus: Record<ComboEffect, number>;
  combos: ComboDef[];
  charm: number;
  nearWater: boolean;
}

export interface Layout {
  terrain: WorldTerrain;
  /** Building id per tile, 0 when free. */
  occupied: Int32Array;
  /** Villager step cost per tile, 0 when impassable. */
  walk: Uint8Array;
  /** Traveller step cost: roads joined to the highway only. */
  road: Uint8Array;
  charm: Float32Array;
  links: Map<number, BuildingLinks>;
  gates: [number, number];
  paths: Map<number, readonly number[] | null>;
}

// ---------------------------------------------------------------- battle

export type UnitState = 'march' | 'fight' | 'rout' | 'dead' | 'gone';

export interface BattleUnit {
  id: number;
  /** Place in the squad: 0 is the captain. */
  n: number;
  beast: BeastId | null;
  side: 0 | 1;
  squad: number;
  hero: boolean;
  cls: UnitClass;
  x: number;
  y: number;
  /** Place in the formation the unit returns to when nothing is near. */
  homeX: number;
  homeY: number;
  face: 1 | -1;
  hp: number;
  maxHp: number;
  attack: number;
  defence: number;
  range: number;
  speed: number;
  reload: number;
  cooldown: number;
  antiCavalry: number;
  target: number;
  state: UnitState;
  /** Seconds since the last blow or shot, for animation. */
  sinceAct: number;
  sinceHurt: number;
  onWall: boolean;
  /** Holding an unspent cavalry-charge blow. */
  charged: boolean;
  /** An elephant: needs more room than a horse. */
  big: boolean;
}

export interface BattleSquad {
  id: number;
  side: 0 | 1;
  name: string;
  villagerId: number | null;
  cls: UnitClass;
  level: number;
  boss: boolean;
  skill: SkillId;
  skillPower: number;
  skillReady: number;
  skillActive: number;
  morale: number;
  size: number;
  alive: number;
  routed: boolean;
  /** Cavalry and ninja sweep round the edge before striking. */
  flanking: -1 | 0 | 1;
  look: { armour: string | null; mount: string | null; dress: Dress };
  perks: Perks;
  /** Where the squad's captain belongs, and what the squad has been told to do. */
  postX: number;
  postY: number;
  order: SquadOrder;
}

/**
 * charge: seek out the enemy. hold: keep the post. move: march to the post, then hold it.
 * attack: go for one enemy squad. lead: follow the captain, whom the player is steering.
 */
export type SquadOrder = { kind: 'charge' | 'hold' | 'move' | 'lead' } | { kind: 'attack'; squad: number };

/** What sets a captain apart in battle. Shares unless a line says otherwise; 0.2 is twenty per cent more. */
export interface Perks {
  power?: number;
  vigour?: number;
  pace?: number;
  /** Faster reloading. */
  reload?: number;
  reach?: number;
  /** Less harm from arrows, shot and stars. */
  missile?: number;
  /** Less harm from blades. Negative means more. */
  guard?: number;
  /** More harm to enemies struck from behind. */
  backstab?: number;
  charge?: number;
  /** Share of bad weather and rough ground ignored. */
  weatherproof?: number;
  /** Change to attack while it rains. */
  rain?: number;
  /** More harm to enemy captains. */
  duel?: number;
  /** Share of health restored each second to friends nearby. */
  mend?: number;
  /** Morale restored each second to every friendly squad. */
  aura?: number;
  /** Added to the whole army's bonus for a winning formation. */
  tactics?: number;
  /** More soldiers. */
  men?: number;
}

export interface Projectile {
  kind: 'arrow' | 'ball' | 'star';
  side: 0 | 1;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  life: number;
  damage: number;
  target: number;
}

export interface SmokePuff {
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
}

export interface GateState {
  hp: number;
  maxHp: number;
  x: number;
}

export type BattleEvent =
  | { kind: 'clash' | 'shot' | 'volley' | 'hoof' | 'fall' | 'gate' | 'horn'; x: number; y: number }
  | { kind: 'skill'; squad: number; skill: SkillId }
  | { kind: 'text'; text: string; side: 0 | 1 };

export interface HeroSpec {
  name: string;
  villagerId: number | null;
  cls: UnitClass;
  level: number;
  attack: number;
  defence: number;
  speed: number;
  might: number;
  morale: number;
  antiCavalry: number;
  troops: number;
  boss: boolean;
  armour: string | null;
  mount: string | null;
  perks: Perks;
  /** What a squad of beasts is made of. */
  beast: BeastId | null;
  /** An animal that fights beside the captain. */
  companion: BeastId | null;
  dress: 'isles' | Folk;
}

export interface BattleSetup {
  seed: number;
  title: string;
  /** Where it is fought. */
  land: Land;
  weather: WeatherId;
  terrain: ProvinceTerrain;
  walls: number;
  siege: number;
  allies: HeroSpec[];
  /** One list of squads per stage; the last wave carries the general. */
  waves: HeroSpec[][];
  formations: [FormationId, FormationId];
  colours: [string, string];
  names: [string, string];
}

export interface Battle {
  setup: BattleSetup;
  /** The army takes its places before the fight; the enemy waits. */
  phase: 'deploy' | 'fight';
  time: number;
  rng: number;
  stage: number;
  stageClock: number;
  squads: BattleSquad[];
  units: BattleUnit[];
  shots: Projectile[];
  smoke: SmokePuff[];
  gate: GateState | null;
  formations: [FormationId, FormationId];
  formationReady: number;
  /** Squad whose captain the player is steering, and which way. */
  lead: number;
  steer: { x: number; y: number };
  autoSkills: boolean;
  events: BattleEvent[];
  outcome: 'win' | 'loss' | null;
}

/** What a battle was fought for, kept by the app while the battle runs. */
export interface BattleCause {
  kind: 'conquest' | 'raid' | 'challenge';
  /** A clan, or the challenger's id. */
  clan: string;
}
