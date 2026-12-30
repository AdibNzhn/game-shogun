/** Every balance table. Change numbers here; no rules live in this file. */
import type {
  BeastId, Bent, BuildingDef, Folk, BuildingId, ClanDef, ComboDef, CropDef, CropId, ExpeditionDef, ExpeditionId, FieldEffect, FormationDef, FormationId,
  GearDef, GoalDef, GoodDef, GoodId, HeroId, Perks, ProvinceTerrain, RankDef, RecipeDef, RecipeId, SeasonId, SkillDef, SkillId, TechDef, TechId,
  TraitDef, TraitId, TravellerDef, TravellerKind, UnitClass, UnitDef, WeatherDef, WeatherId,
} from './types';
import { jp, my } from './atlas';

export const keys = <K extends string>(table: Record<K, unknown>): K[] => Object.keys(table) as K[];

// ---------------------------------------------------------------- calendar

/** Real seconds in one village day at normal speed. */
export const DAY_SECONDS = 24;
export const DAYS_PER_SEASON = 10;
export const SEASONS: SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length;
/** The chronicle is judged at the end of this year; play goes on afterwards. */
export const FINAL_YEAR = 12;

// ---------------------------------------------------------------- goods

export const GOODS: Record<GoodId, GoodDef> = {
  rice: { name: 'Rice', tier: 'raw', price: 4, food: 1, note: 'Grown in flooded paddies. Feeds the village and the mill.' },
  tea: { name: 'Tea leaf', tier: 'raw', price: 9, food: 0, note: 'Picked from dry fields and poured at the tea shop.' },
  soy: { name: 'Soybeans', tier: 'raw', price: 5, food: 0, note: 'Aged into miso at the brewery.' },
  buckwheat: { name: 'Buckwheat', tier: 'raw', price: 5, food: 0, note: 'A quick crop that the mill turns into soba.' },
  wood: { name: 'Timber', tier: 'raw', price: 4, food: 0, note: 'Felled beside woodland. Needed for every building.' },
  ore: { name: 'Iron ore', tier: 'raw', price: 6, food: 0, note: 'Dug where a mine touches bare rock.' },
  polishedRice: { name: 'Polished rice', tier: 'crafted', price: 10, food: 2, note: 'Milled rice: a good meal, and the start of sake.' },
  soba: { name: 'Soba', tier: 'finished', price: 16, food: 2, note: 'Noodles that every pilgrim asks for.' },
  miso: { name: 'Miso', tier: 'finished', price: 18, food: 1, note: 'Aged soybean paste, served at the inn.' },
  sake: { name: 'Sake', tier: 'finished', price: 34, food: 0, note: 'The best earner an inn can pour.' },
  planks: { name: 'Planks', tier: 'crafted', price: 11, food: 0, note: 'Sawn timber for larger buildings.' },
  iron: { name: 'Iron', tier: 'crafted', price: 17, food: 0, note: 'Smelted ore, ready for the forge.' },
  tools: { name: 'Tools', tier: 'finished', price: 40, food: 0, note: 'Hoes, saws and kettles that peddlers buy.' },
  blades: { name: 'Blades', tier: 'finished', price: 58, food: 0, note: 'Folded steel. Arms your villagers or sells to ronin.' },
  plates: { name: 'Lacquer plates', tier: 'finished', price: 66, food: 0, note: 'Laced plates for armour.' },
};
export const GOOD_IDS = keys(GOODS);

export const CROPS: Record<CropId, CropDef> = {
  rice: { name: 'Rice', good: 'rice', growDays: 2.4, yield: 16, seasons: ['spring', 'summer', 'autumn'], wet: true },
  buckwheat: { name: 'Buckwheat', good: 'buckwheat', growDays: 1.8, yield: 7, seasons: ['spring', 'summer', 'autumn', 'winter'], wet: false },
  soy: { name: 'Soybeans', good: 'soy', growDays: 2.4, yield: 9, seasons: ['spring', 'summer', 'autumn'], wet: false, tech: 'fermenting' },
  tea: { name: 'Tea', good: 'tea', growDays: 2.6, yield: 8, seasons: ['spring', 'summer', 'autumn'], wet: false, tech: 'teaCraft' },
};
export const CROP_IDS = keys(CROPS);
/** Growth multiplier when a crop is out of season. */
export const OFF_SEASON_GROWTH = 0.35;

export const RECIPES: Record<RecipeId, RecipeDef> = {
  polishRice: { name: 'Polish rice', at: 'mill', inputs: { rice: 3 }, output: 'polishedRice', qty: 2, seconds: 5 },
  millSoba: { name: 'Roll soba', at: 'mill', inputs: { buckwheat: 2 }, output: 'soba', qty: 2, seconds: 7 },
  sawPlanks: { name: 'Saw planks', at: 'sawmill', inputs: { wood: 2 }, output: 'planks', qty: 2, seconds: 6 },
  smeltIron: { name: 'Smelt iron', at: 'smithy', inputs: { ore: 2, wood: 1 }, output: 'iron', qty: 2, seconds: 3 },
  forgeTools: { name: 'Forge tools', at: 'smithy', inputs: { iron: 1, planks: 1 }, output: 'tools', qty: 1, seconds: 3.5 },
  forgeBlades: { name: 'Fold blades', at: 'smithy', inputs: { iron: 2 }, output: 'blades', qty: 1, seconds: 4.5, tech: 'steelwork' },
  forgePlates: { name: 'Lace plates', at: 'smithy', inputs: { iron: 2, planks: 1 }, output: 'plates', qty: 1, seconds: 5.5, tech: 'lamellar' },
  brewSake: { name: 'Brew sake', at: 'brewery', inputs: { polishedRice: 3 }, output: 'sake', qty: 2, seconds: 10 },
  agedMiso: { name: 'Age miso', at: 'brewery', inputs: { soy: 2 }, output: 'miso', qty: 2, seconds: 8 },
};
export const RECIPE_IDS = keys(RECIPES);

// ---------------------------------------------------------------- buildings

const goods = (coins: number, wood = 0, planks = 0, iron = 0, tools = 0): BuildingDef['cost'] => {
  const g: BuildingDef['cost']['goods'] = {};
  if (wood) g.wood = wood;
  if (planks) g.planks = planks;
  if (iron) g.iron = iron;
  if (tools) g.tools = tools;
  return { coins, goods: g };
};

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  manor: { name: 'Manor', role: 'civic', note: 'The seat of your clan. Stores goods and houses the first families.', size: 2, cost: goods(0), workers: 0, stat: 'wit', max: 1, beds: 4, storage: 80, charm: { value: 2, radius: 3 } },
  house: { name: 'Farmhouse', role: 'home', note: 'A home for one. Its owner walks back to rest, and rests faster in a finer house.', size: 2, cost: goods(60, 6), workers: 0, stat: 'might', beds: 1 },
  paddy: { name: 'Rice paddy', role: 'raw', note: 'Rice, sown again after every harvest. Grows faster beside the river.', size: 2, cost: goods(50, 2), workers: 1, stat: 'might' },
  field: { name: 'Dry field', role: 'raw', note: 'Pick a crop: buckwheat, soybeans or tea.', size: 2, cost: goods(45, 2), workers: 1, stat: 'might' },
  lumberCamp: { name: 'Lumber camp', role: 'raw', note: 'Must stand within three tiles of woodland.', size: 2, cost: goods(70, 0), workers: 1, stat: 'might', gathers: { good: 'wood', qty: 2, seconds: 2.5, near: 'forest' } },
  mine: { name: 'Iron mine', role: 'raw', note: 'Must stand within two tiles of bare rock.', size: 2, cost: goods(160, 14), workers: 1, stat: 'might', gathers: { good: 'ore', qty: 2, seconds: 3, near: 'rock' } },
  mill: { name: 'Water mill', role: 'workshop', note: 'Polishes rice and rolls soba. Runs faster beside the river.', size: 2, cost: goods(140, 14), workers: 1, stat: 'craft' },
  sawmill: { name: 'Sawmill', role: 'workshop', note: 'Turns timber into planks.', size: 2, cost: goods(120, 12), workers: 1, stat: 'craft' },
  smithy: { name: 'Smithy', role: 'workshop', note: 'Smelts ore, then forges tools, blades and plates.', size: 2, cost: goods(240, 12, 8), workers: 1, stat: 'craft', tech: 'joinery' },
  brewery: { name: 'Brewery', role: 'workshop', note: 'Brews sake and ages miso.', size: 2, cost: goods(260, 10, 10), workers: 1, stat: 'craft', tech: 'fermenting' },
  teaShop: { name: 'Tea shop', role: 'shop', note: 'Sells tea, soba and polished rice to people on the road.', size: 2, cost: goods(150, 12), workers: 1, stat: 'wit', sells: ['tea', 'soba', 'polishedRice'], traffic: 1 },
  inn: { name: 'Inn', role: 'shop', note: 'Serves sake, miso and hot meals. Draws more travellers.', size: 2, cost: goods(320, 12, 14), workers: 1, stat: 'wit', tech: 'hospitality', sells: ['sake', 'miso', 'polishedRice', 'soba'], traffic: 3 },
  armory: { name: 'Armoury', role: 'shop', note: 'Sells blades and plates, and lets you forge gear for villagers.', size: 2, cost: goods(280, 10, 12), workers: 1, stat: 'wit', tech: 'joinery', sells: ['blades', 'plates', 'tools'], traffic: 1 },
  market: { name: 'Market', role: 'shop', note: 'Sells spare raw goods and building stock out of the storehouse.', size: 2, cost: goods(130, 10), workers: 1, stat: 'wit', sells: ['rice', 'wood', 'planks', 'iron', 'tools', 'buckwheat', 'soy', 'tea'], traffic: 1 },
  storehouse: { name: 'Storehouse', role: 'civic', note: 'Raises how much of each good you can keep by 120.', size: 2, cost: goods(120, 12, 4), workers: 0, stat: 'might', storage: 120 },
  studyHall: { name: 'Study hall', role: 'civic', note: 'Scholars gather insight for new techniques.', size: 2, cost: goods(160, 14), workers: 1, stat: 'wit', insight: 2 },
  dojo: { name: 'Dojo', role: 'civic', note: 'Trains whoever works here. The quickest way to raise a captain.', size: 2, cost: goods(260, 10, 12), workers: 3, stat: 'might', tech: 'drill', training: 1 },
  stable: { name: 'Stable', role: 'civic', note: 'Needed to buy horses. Porters move faster with one in the village.', size: 2, cost: goods(300, 14, 12), workers: 1, stat: 'craft', tech: 'warHorses' },
  watchtower: { name: 'Watchtower', role: 'civic', note: 'Raiders ask for less and arrive with fewer troops.', size: 1, cost: goods(110, 10, 4), workers: 0, stat: 'agility', max: 6, charm: { value: -1, radius: 2 } },
  shrine: { name: 'Hillside shrine', role: 'civic', note: 'Brings pilgrims and calms its surroundings.', size: 2, cost: goods(280, 10, 10), workers: 1, stat: 'wit', tech: 'masonry', charm: { value: 6, radius: 5 }, insight: 0.5, traffic: 3, max: 3 },
  sakura: { name: 'Cherry tree', role: 'decor', note: 'Charm for everything within three tiles.', size: 1, cost: goods(30), workers: 0, stat: 'might', charm: { value: 2, radius: 3 } },
  pine: { name: 'Garden pine', role: 'decor', note: 'Charm that lasts through winter.', size: 1, cost: goods(24), workers: 0, stat: 'might', charm: { value: 1.5, radius: 3 } },
  lantern: { name: 'Stone lantern', role: 'decor', note: 'Lights the road for shoppers after dark.', size: 1, cost: goods(36), workers: 0, stat: 'might', charm: { value: 1.5, radius: 2 } },
};
export const BUILDING_IDS = keys(BUILDINGS);
/** How much one pair of hands gets done. The dial for the whole economy. */
export const HANDS = 0.95;
export const MAX_LEVEL = 5;
export const ROAD_COST = 4;
export const BRIDGE_COST = 30;
export const CLEAR_COST = 12;
/** Timber from felling one woodland tile. */
export const CLEAR_WOOD = 3;
/** Breaking up one tile of bare rock, and the ore that turns up in it. */
export const ROCK_COST = 25;
export const ROCK_ORE = 2;

export const COMBOS: ComboDef[] = [
  { name: 'Lamplit tea', target: 'teaShop', partner: 'lantern', radius: 2, effect: 'sale', value: 0.2 },
  { name: 'Blossom viewing', target: 'teaShop', partner: 'sakura', radius: 2, effect: 'sale', value: 0.15 },
  { name: 'Petal dreams', target: 'house', partner: 'sakura', radius: 2, effect: 'recovery', value: 0.35 },
  { name: 'Quiet garden', target: 'house', partner: 'pine', radius: 2, effect: 'recovery', value: 0.2 },
  { name: 'Straight to the stones', target: 'mill', partner: 'paddy', radius: 2, effect: 'speed', value: 0.2 },
  { name: 'Cellar and counter', target: 'inn', partner: 'brewery', radius: 3, effect: 'sale', value: 0.2 },
  { name: 'Tea after supper', target: 'inn', partner: 'teaShop', radius: 3, effect: 'sale', value: 0.15 },
  { name: 'Hot from the forge', target: 'armory', partner: 'smithy', radius: 3, effect: 'sale', value: 0.2 },
  { name: 'Fuel at hand', target: 'smithy', partner: 'lumberCamp', radius: 4, effect: 'speed', value: 0.15 },
  { name: 'Yard and saw', target: 'sawmill', partner: 'lumberCamp', radius: 3, effect: 'speed', value: 0.25 },
  { name: 'Blessed furrows', target: 'paddy', partner: 'shrine', radius: 4, effect: 'yield', value: 0.25 },
  { name: 'Neighbouring dykes', target: 'paddy', partner: 'paddy', radius: 1, effect: 'yield', value: 0.1 },
  { name: 'Stable muck', target: 'field', partner: 'stable', radius: 4, effect: 'yield', value: 0.3 },
  { name: 'Lessons in stillness', target: 'studyHall', partner: 'pine', radius: 2, effect: 'insight', value: 0.25 },
  { name: 'Sword and scroll', target: 'dojo', partner: 'studyHall', radius: 3, effect: 'training', value: 0.25 },
  { name: 'Market row', target: 'market', partner: 'storehouse', radius: 3, effect: 'sale', value: 0.15 },
];

// ---------------------------------------------------------------- techniques

export const TECHS: Record<TechId, TechDef> = {
  joinery: { name: 'Joinery', note: 'Pegged frames strong enough for a forge.', insight: 20, coins: 80, requires: [], at: [0, 0], effects: [{ kind: 'building', id: 'smithy' }, { kind: 'building', id: 'armory' }] },
  teaCraft: { name: 'Tea craft', note: 'Tea bushes for your dry fields.', insight: 15, coins: 60, requires: [], at: [0, 2], effects: [{ kind: 'crop', id: 'tea' }] },
  irrigation: { name: 'Irrigation', note: 'Channels and sluices. Crops grow 20% faster.', insight: 25, coins: 100, requires: [], at: [0, 4], effects: [{ kind: 'cropSpeed', value: 0.2 }] },
  masonry: { name: 'Masonry', note: 'Dressed stone for shrines.', insight: 40, coins: 180, requires: ['joinery'], at: [1, 1], effects: [{ kind: 'building', id: 'shrine' }] },
  steelwork: { name: 'Steelwork', note: 'Folding iron into blades.', insight: 45, coins: 200, requires: ['joinery'], at: [1, 0], effects: [{ kind: 'recipe', id: 'forgeBlades' }] },
  hospitality: { name: 'Hospitality', note: 'Inns, and 10% better prices everywhere.', insight: 40, coins: 180, requires: ['teaCraft'], at: [1, 2], effects: [{ kind: 'building', id: 'inn' }, { kind: 'sale', value: 0.1 }] },
  fermenting: { name: 'Fermenting', note: 'Soybeans, miso and sake.', insight: 35, coins: 150, requires: ['irrigation'], at: [1, 3], effects: [{ kind: 'building', id: 'brewery' }, { kind: 'crop', id: 'soy' }] },
  drill: { name: 'Weapon drill', note: 'Opens the dojo. Four more soldiers behind each captain.', insight: 45, coins: 200, requires: ['joinery'], at: [1, 5], effects: [{ kind: 'building', id: 'dojo' }, { kind: 'troops', value: 1 }] },
  lamellar: { name: 'Lamellar', note: 'Laced plates turn a glancing blow.', insight: 70, coins: 350, requires: ['steelwork'], at: [2, 0], effects: [{ kind: 'recipe', id: 'forgePlates' }] },
  logistics: { name: 'Logistics', note: 'Yokes and handcarts: porters carry four more.', insight: 60, coins: 280, requires: ['masonry'], at: [2, 1], effects: [{ kind: 'haul', value: 4 }] },
  cartography: { name: 'Cartography', note: 'Better maps. Expeditions find 40% more, and more travellers come.', insight: 65, coins: 300, requires: ['hospitality'], at: [2, 2], effects: [{ kind: 'expedition', value: 0.4 }, { kind: 'traffic', value: 3 }] },
  terraces: { name: 'Advanced irrigation', note: 'Terraced paddies. Crops grow another 30% faster.', insight: 80, coins: 400, requires: ['irrigation', 'fermenting'], at: [2, 4], effects: [{ kind: 'cropSpeed', value: 0.3 }] },
  warHorses: { name: 'War horses', note: 'Opens the stable, and cavalry with it.', insight: 90, coins: 500, requires: ['drill'], at: [2, 5], effects: [{ kind: 'building', id: 'stable' }] },
  shadowArts: { name: 'Shadow arts', note: 'Shuriken and soft shoes for ninja.', insight: 80, coins: 420, requires: ['drill', 'steelwork'], at: [2, 6], effects: [{ kind: 'expedition', value: 0.2 }] },
  matchlocks: { name: 'Matchlocks', note: 'Slow, smoky and frightening.', insight: 130, coins: 900, requires: ['lamellar', 'cartography'], at: [3, 1], effects: [{ kind: 'siege', value: 0.2 }] },
  castles: { name: 'Stone castles', note: 'Siege craft and discipline: double damage to gates, eight more soldiers per squad.', insight: 160, coins: 1200, requires: ['logistics', 'warHorses'], at: [3, 4], effects: [{ kind: 'siege', value: 0.8 }, { kind: 'troops', value: 2 }] },
};
export const TECH_IDS = keys(TECHS);

// ---------------------------------------------------------------- gear

const gearCost = (coins: number, blades = 0, plates = 0, planks = 0, iron = 0): GearDef['cost'] => {
  const g: GearDef['cost']['goods'] = {};
  if (blades) g.blades = blades;
  if (plates) g.plates = plates;
  if (planks) g.planks = planks;
  if (iron) g.iron = iron;
  return { coins, goods: g };
};

export const GEAR: Record<string, GearDef> = {
  bambooSpear: { name: 'Bamboo spear', slot: 'weapon', note: 'Cheap, long, and horses hate it.', cost: gearCost(30, 0, 0, 1), forged: true, unit: 'militia', attack: 3, antiCavalry: 0.4 },
  ashSpear: { name: 'Ash pike', slot: 'weapon', note: 'An iron head on a long shaft.', cost: gearCost(90, 0, 0, 2, 2), forged: true, unit: 'militia', attack: 9, antiCavalry: 0.7 },
  shortBow: { name: 'Short bow', slot: 'weapon', note: 'Turns a villager into an archer.', cost: gearCost(70, 0, 0, 3), forged: true, unit: 'archer', attack: 4 },
  longBow: { name: 'Tall bow', slot: 'weapon', note: 'Taller than its owner.', cost: gearCost(220, 0, 0, 8, 2), forged: true, tech: 'steelwork', unit: 'archer', attack: 11 },
  galeBow: { name: 'Gale bow', slot: 'weapon', note: 'Strung with something that hums before storms.', cost: gearCost(900), forged: false, unit: 'archer', attack: 20 },
  ironSword: { name: 'Iron sword', slot: 'weapon', note: 'Plain, but it holds an edge.', cost: gearCost(110, 1), forged: true, tech: 'steelwork', unit: 'samurai', attack: 7 },
  foldedKatana: { name: 'Folded blade', slot: 'weapon', note: 'Sixteen folds and a wave in the steel.', cost: gearCost(320, 4), forged: true, tech: 'lamellar', unit: 'samurai', attack: 14 },
  glaive: { name: 'River glaive', slot: 'weapon', note: 'Sweeps riders from the saddle.', cost: gearCost(380, 4, 0, 4), forged: true, tech: 'lamellar', unit: 'samurai', attack: 12, antiCavalry: 0.8 },
  moonCleaver: { name: 'Moon cleaver', slot: 'weapon', note: 'Nobody remembers who forged it.', cost: gearCost(1500), forged: false, unit: 'samurai', attack: 25 },
  throwingStars: { name: 'Throwing stars', slot: 'weapon', note: 'A pouch of them, and a short blade.', cost: gearCost(180, 2), forged: true, tech: 'shadowArts', unit: 'ninja', attack: 9 },
  twinFangs: { name: 'Twin fangs', slot: 'weapon', note: 'A pair of blackened knives.', cost: gearCost(520, 6), forged: true, tech: 'shadowArts', unit: 'ninja', attack: 17 },
  matchlock: { name: 'Matchlock', slot: 'weapon', note: 'Hits hardest of all. Keep the powder dry.', cost: gearCost(480, 2, 0, 4, 4), forged: true, tech: 'matchlocks', unit: 'gunner', attack: 14 },
  dragonGun: { name: 'Ember gun', slot: 'weapon', note: 'Bronze-mouthed, with a longer barrel.', cost: gearCost(1300, 6, 0, 6, 10), forged: true, tech: 'castles', unit: 'gunner', attack: 24 },

  strawCoat: { name: 'Straw coat', slot: 'armor', note: 'Keeps the rain off, and little else.', cost: gearCost(20), forged: true, defence: 1, tint: '#b99a56' },
  paddedVest: { name: 'Padded vest', slot: 'armor', note: 'Quilted cotton in village colours.', cost: gearCost(80, 0, 0, 0, 1), forged: true, defence: 3, tint: '#5d7f9c' },
  ironCuirass: { name: 'Iron cuirass', slot: 'armor', note: 'A plain breastplate.', cost: gearCost(200, 0, 0, 0, 6), forged: true, tech: 'steelwork', defence: 6, tint: '#7b8794' },
  lacedArmour: { name: 'Laced armour', slot: 'armor', note: 'Lacquer plates on silk cord.', cost: gearCost(380, 0, 4), forged: true, tech: 'lamellar', defence: 10, morale: 5, tint: '#a83a32' },
  shadowGarb: { name: 'Shadow garb', slot: 'armor', note: 'Light, dark and quiet.', cost: gearCost(300, 0, 1), forged: true, tech: 'shadowArts', defence: 5, speed: 0.15, tint: '#38324f' },
  stormPlate: { name: 'Storm plate', slot: 'armor', note: 'Horned, gilded and heavy.', cost: gearCost(1400, 0, 10), forged: true, tech: 'castles', defence: 16, morale: 10, speed: -0.05, tint: '#c9992e' },

  lembingBayu: { name: 'Lembing of the monsoon', slot: 'weapon', note: 'A leaf-bladed spear with a red tassel. Its shaft has never been broken.', cost: gearCost(4200), forged: false, land: 'melayu', unit: 'militia', attack: 27, antiCavalry: 0.9 },
  busurRimba: { name: 'Bow of the old forest', slot: 'weapon', note: 'Cut from a tree that fell without a sound.', cost: gearCost(4600), forged: false, land: 'melayu', unit: 'archer', attack: 30 },
  istinggar: { name: 'Thunder istinggar', slot: 'weapon', note: 'A long Malay matchlock, silver from butt to muzzle.', cost: gearCost(5200), forged: false, land: 'melayu', unit: 'gunner', attack: 34 },
  sumpit: { name: 'Sumpit and darts', slot: 'weapon', note: 'A blowpipe as long as a man, and a short blade for afterwards.', cost: gearCost(3600), forged: false, land: 'melayu', unit: 'ninja', attack: 26 },
  keris: { name: 'Keris of seven waves', slot: 'weapon', note: 'The blade ripples like water. It is never drawn in jest.', cost: gearCost(4800), forged: false, land: 'melayu', unit: 'samurai', attack: 30 },
  kerisPurnama: { name: 'Keris Taming Sari', slot: 'weapon', note: 'The keris of the old tales. Whoever carries it cannot be hurt, they say.', cost: gearCost(20000), forged: false, land: 'melayu', unit: 'samurai', attack: 42, morale: 15 },

  tombak: { name: 'Tombak of the Laksamana', slot: 'weapon', note: 'A long pike with a pennon, made for boarding ships.', cost: gearCost(4900), forged: false, land: 'melayu', unit: 'militia', attack: 32, antiCavalry: 0.7 },
  pemuras: { name: 'Pemuras', slot: 'weapon', note: 'A brass blunderbuss from the river forts of Klang. The barrel opens like a flower.', cost: gearCost(5600), forged: false, land: 'melayu', unit: 'gunner', attack: 37 },
  kerambit: { name: 'Kerambit', slot: 'weapon', note: 'A small hooked blade the Minangkabau brought over the strait. Seen too late, as a rule.', cost: gearCost(4400), forged: false, land: 'melayu', unit: 'ninja', attack: 32 },
  parangIlang: { name: 'Parang ilang', slot: 'weapon', note: 'The Iban sword: a curved blade with a carved hilt. One side is flat, the other hollow.', cost: gearCost(5400), forged: false, land: 'melayu', unit: 'samurai', attack: 35, morale: 5 },
  barong: { name: 'Barong', slot: 'weapon', note: 'A short, heavy blade shaped like a leaf, from the coasts of Sabah and Sulu.', cost: gearCost(4800), forged: false, land: 'melayu', unit: 'samurai', attack: 30 },
  bajuLamina: { name: 'Baju lamina', slot: 'armor', note: 'Small brass plates joined by rings, as Bugis and Malay fighters wore.', cost: gearCost(6000), forged: false, land: 'melayu', defence: 20, morale: 12, tint: '#c79a3a' },

  packPony: { name: 'Pack pony', slot: 'mount', note: 'Carries goods for its owner. Too sensible for war.', cost: gearCost(160), forged: true, tech: 'warHorses', haul: 6, speed: 0.2 },
  bayHorse: { name: 'Bay horse', slot: 'mount', note: 'A war horse. Its rider fights as cavalry.', cost: gearCost(420), forged: true, tech: 'warHorses', attack: 4, speed: 0.4, haul: 3 },
  greyCharger: { name: 'Grey charger', slot: 'mount', note: 'Goes straight at a wall of spears.', cost: gearCost(980), forged: true, tech: 'castles', attack: 10, defence: 3, speed: 0.55, haul: 3 },
  mistStag: { name: 'Mist stag', slot: 'mount', note: 'It chose its rider, not the other way round.', cost: gearCost(1800), forged: false, attack: 14, defence: 4, speed: 0.7, morale: 10 },

  kudaBajau: { name: 'Bajau pony', slot: 'mount', note: 'Small, quick and hung with bells. The riders of Kota Belud grow up on them.', cost: gearCost(7000), forged: false, land: 'melayu', attack: 16, defence: 4, speed: 0.75, haul: 4, morale: 12 },
  gajah: { name: 'War elephant', slot: 'mount', note: 'A squad of elephants: few, slow, and very hard to stop.', cost: gearCost(9000), forged: false, land: 'melayu', attack: 16, defence: 8, haul: 10, morale: 10, perks: { men: -0.65, vigour: 2.2, power: 1.1, pace: -0.32 } },

  shibaPup: { name: 'Russet dog', slot: 'pet', note: 'Follows its owner to work. Mood improves.', cost: gearCost(220), forged: false, workSpeed: 0.12, tint: '#c87b3c' },
  calicoCat: { name: 'Bobtail cat', slot: 'pet', note: 'Raises one paw at customers.', cost: gearCost(260), forged: false, loot: 0.15, tint: '#e9dcc6' },
  oldCrow: { name: 'Old crow', slot: 'pet', note: 'Knows the way back from anywhere.', cost: gearCost(300), forged: false, loot: 0.3, tint: '#2c2c38' },
  tanukiKit: { name: 'Raccoon-dog kit', slot: 'pet', note: 'Carries more than it should be able to.', cost: gearCost(340), forged: false, haul: 5, tint: '#7a6350' },
  boarPiglet: { name: 'Striped piglet', slot: 'pet', note: 'Small now. Not for long, and not in battle.', cost: gearCost(500), forged: false, beast: 'boar', morale: 4, tint: '#9a6a44' },
  wolfPup: { name: 'White-eared wolf', slot: 'pet', note: 'Sleeps across the doorway.', cost: gearCost(800), forged: false, beast: 'wolf', attack: 2, tint: '#8b93a3' },
  springMonkey: { name: 'Spring monkey', slot: 'pet', note: 'Light-fingered, red-faced, loyal.', cost: gearCost(700), forged: false, beast: 'monkey', loot: 0.25, tint: '#b87a58' },
  bearCub: { name: 'Scar’s cub', slot: 'pet', note: 'Believes it is a very large dog.', cost: gearCost(1400), forged: false, beast: 'bear', attack: 3, morale: 6, tint: '#5a4032' },
  ringedHawk: { name: 'Ringed hawk', slot: 'pet', note: 'Circles above the battle.', cost: gearCost(620), forged: false, attack: 4, morale: 8, tint: '#8a6a48' },
};
export const GEAR_IDS = Object.keys(GEAR);

export const TRAITS: Record<TraitId, TraitDef> = {
  earlyRiser: { name: 'Early riser', note: 'Works 10% faster.', workSpeed: 0.1 },
  greenThumb: { name: 'Green thumb', note: 'Crops grow 25% faster in their care.', farm: 0.25 },
  silverTongue: { name: 'Silver tongue', note: 'Customers pay 15% more.', sale: 0.15 },
  nimbleHands: { name: 'Nimble hands', note: 'Works 15% faster but tires sooner.', workSpeed: 0.15, stamina: -0.15 },
  ironLungs: { name: 'Iron lungs', note: 'Tires 30% slower.', stamina: 0.3 },
  bookish: { name: 'Bookish', note: 'Gathers 30% more insight.', wit: 0.3 },
  ox: { name: 'Strong as an ox', note: 'Carries four more and hits harder.', haul: 4, attack: 2 },
  fleetFooted: { name: 'Fleet-footed', note: 'Walks 25% faster.', walk: 0.25 },
  braveheart: { name: 'Braveheart', note: 'Their squad holds its nerve.', morale: 15 },
  daydreamer: { name: 'Daydreamer', note: 'Works 10% slower. Finds odd things on expeditions.', workSpeed: -0.1, loot: 0.4 },
  bigEater: { name: 'Big eater', note: 'Eats two meals a day and hits harder for it.', appetite: 1, attack: 3 },
  lucky: { name: 'Lucky', note: 'Expeditions go better.', loot: 0.25 },
};
export const TRAIT_IDS = keys(TRAITS);

// ---------------------------------------------------------------- travellers

export const TRAVELLERS: Record<TravellerKind, TravellerDef> = {
  pilgrim: { name: 'Pilgrim', purse: [26, 60], wants: ['tea', 'soba', 'polishedRice', 'miso'], weight: 5, rank: 0, visits: 2, robe: '#e8e2d0' },
  peddler: { name: 'Peddler', purse: [50, 140], wants: ['planks', 'tools', 'wood', 'rice', 'iron', 'tea', 'buckwheat', 'soy', 'soba'], weight: 4, rank: 0, visits: 3, robe: '#7c6a3c' },
  performer: { name: 'Performer', purse: [30, 80], wants: ['sake', 'soba', 'tea'], weight: 2, rank: 1, visits: 2, robe: '#c2557a' },
  ronin: { name: 'Ronin', purse: [90, 220], wants: ['blades', 'plates', 'sake', 'soba'], weight: 2, rank: 1, visits: 2, robe: '#4a4a5c' },
  courtier: { name: 'Courtier', purse: [180, 460], wants: ['sake', 'tea', 'plates', 'blades', 'miso'], weight: 1.5, rank: 3, visits: 4, robe: '#6a4a9c' },
};
export const TRAVELLER_KINDS = keys(TRAVELLERS);

export const PATRONS = ['Abbess of the Reed Temple', 'Ferryman Goro', 'Widow at the crossroads', 'Magistrate of the river road', 'Painter on a deadline', 'Two quarrelling monks', 'Captain of the salt boats', 'Retired sword teacher'];

// ---------------------------------------------------------------- progress

export const RANKS: RankDef[] = [
  { name: 'Hamlet', renown: 0, squads: 3, plots: 0, people: 12, names: 6 },
  { name: 'Village', renown: 60, squads: 4, plots: 1, people: 25, names: 10 },
  { name: 'Post town', renown: 220, squads: 5, plots: 3, people: 45, names: 16 },
  { name: 'Market town', renown: 600, squads: 6, plots: 5, people: 70, names: 24 },
  { name: 'Castle town', renown: 1400, squads: 7, plots: 7, people: 110, names: 34 },
  { name: 'Great domain', renown: 3000, squads: 8, plots: 8, people: 150, names: 50 },
];
/** Coins for the first, second … extra plot. */
export const PLOT_COSTS = [400, 900, 1600, 2600, 4000, 6000, 9000, 13000];

export const EXPEDITIONS: Record<ExpeditionId, ExpeditionDef> = {
  bambooPath: { name: 'Bamboo path', note: 'A day in the grove behind the village.', days: 1, danger: 0.05, rank: 0, loot: { wood: 14, buckwheat: 6 }, coins: [20, 60], finds: ['strawCoat', 'bambooSpear'] },
  mistFalls: { name: 'Mist falls', note: 'Something red-furred lives by the water.', days: 2, danger: 0.12, rank: 1, loot: { tea: 10, wood: 10 }, coins: [40, 120], finds: ['shibaPup', 'calicoCat', 'shortBow'] },
  oldBattlefield: { name: 'Old battlefield', note: 'Rusty iron and restless crows.', days: 2, danger: 0.25, rank: 2, loot: { iron: 12, ore: 10 }, coins: [60, 200], finds: ['oldCrow', 'ironSword', 'ironCuirass'] },
  smugglersCove: { name: "Smugglers' cove", note: 'Go quietly and bring sacks.', days: 3, danger: 0.3, rank: 3, loot: { sake: 10, tools: 6 }, coins: [150, 500], finds: ['tanukiKit', 'throwingStars', 'matchlock'] },
  cloudPeak: { name: 'Cloud peak', note: 'Above the last pine. The hawks nest there.', days: 4, danger: 0.4, rank: 3, loot: { ore: 20, blades: 3 }, coins: [150, 450], finds: ['ringedHawk', 'galeBow', 'lacedArmour'] },
  sunkenShrine: { name: 'Sunken shrine', note: 'Low tide lasts one night.', days: 5, danger: 0.5, rank: 4, loot: { plates: 5, blades: 5 }, coins: [400, 1100], finds: ['moonCleaver', 'mistStag', 'stormPlate'] },
};
export const EXPEDITION_IDS = keys(EXPEDITIONS);

export const GOALS: GoalDef[] = [
  { title: 'Lay a road', hint: 'Open Build, choose Road, and drag from the highway. Shops only serve travellers when a road reaches them.', check: { kind: 'roads', count: 4 }, coins: 80, renown: 4 },
  { title: 'Plant two paddies', hint: 'Rice feeds everyone. Place paddies near the river if you can.', check: { kind: 'building', id: 'paddy', count: 2 }, coins: 80, renown: 4 },
  { title: 'Fell some timber', hint: 'Build a lumber camp within three tiles of woodland.', check: { kind: 'building', id: 'lumberCamp', count: 1 }, coins: 80, renown: 4 },
  { title: 'Raise a mill', hint: 'The mill turns rice into polished rice.', check: { kind: 'building', id: 'mill', count: 1 }, coins: 100, renown: 6 },
  { title: 'Open a tea shop', hint: 'It sells polished rice and soba until you learn to grow tea.', check: { kind: 'building', id: 'teaShop', count: 1 }, coins: 100, renown: 6 },
  { title: 'Make twenty sales', hint: 'Keep one villager in the shop and leave a few free to carry goods.', check: { kind: 'sales', count: 20 }, coins: 150, renown: 10 },
  { title: 'House a new family', hint: 'Build a farmhouse, then welcome settlers in the People panel.', check: { kind: 'villagers', count: 7 }, coins: 120, renown: 8 },
  { title: 'Find a combination', hint: 'Put a stone lantern beside the tea shop.', check: { kind: 'combos', count: 1 }, coins: 120, renown: 8 },
  { title: 'Study a technique', hint: 'Staff a study hall, then spend insight in the Study panel.', check: { kind: 'techs', count: 1 }, coins: 150, renown: 10 },
  { title: 'Send an expedition', hint: 'Choose two villagers in the Trips panel.', check: { kind: 'expeditions', count: 1 }, coins: 150, renown: 10 },
  { title: 'Muster three squads', hint: 'Give villagers a weapon and press “Lead a squad”.', check: { kind: 'squads', count: 3 }, coins: 180, renown: 10 },
  { title: 'Take a province', hint: 'Sagiri and Tobikuma are the weakest neighbours.', check: { kind: 'provinces', count: 1 }, coins: 300, renown: 25 },
  { title: 'Fill a patron’s order', hint: 'Orders are on the Trade panel.', check: { kind: 'requests', count: 1 }, coins: 200, renown: 15 },
  { title: 'Forge ten tools', hint: 'Study joinery, build a mine and a smithy.', check: { kind: 'made', id: 'tools', count: 10 }, coins: 300, renown: 25 },
  { title: 'Buy new land', hint: 'Tap a misty plot at the edge of the village.', check: { kind: 'plots', count: 1 }, coins: 300, renown: 30 },
  { title: 'Brew thirty sake', hint: 'Mill, brewery, inn: keep the three close together.', check: { kind: 'made', id: 'sake', count: 30 }, coins: 500, renown: 40 },
  { title: 'Hold six provinces', hint: 'Walled provinces need gates broken. Matchlocks and siege craft help.', check: { kind: 'provinces', count: 6 }, coins: 900, renown: 80 },
  { title: 'A town of thirty', hint: 'A market town has room for them. Raise your standing, then build farmhouses.', check: { kind: 'villagers', count: 30 }, coins: 1200, renown: 100 },
  { title: 'Fold thirty blades', hint: 'Ronin pay well for them.', check: { kind: 'made', id: 'blades', count: 30 }, coins: 1500, renown: 120 },
  { title: 'Unite the islands', hint: 'Edo falls last.', check: { kind: 'provinces', count: 29 }, coins: 5000, renown: 500 },
  { title: 'Win Tanah Melayu', hint: 'Eleven states across the sea. Each can be beaten, or befriended.', check: { kind: 'melayu', count: 11 }, coins: 50000, renown: 5000 },
];

// ---------------------------------------------------------------- war

export const UNITS: Record<UnitClass, UnitDef> = {
  militia: { name: 'Spear militia', hp: 41, attack: 8, defence: 4, range: 36, speed: 42, reload: 1.2, skill: 'rallyCry', beats: { cavalry: 1.6, beast: 1.3 } },
  samurai: { name: 'Samurai', hp: 44, attack: 11, defence: 6, range: 26, speed: 40, reload: 1.2, skill: 'shieldWall', beats: { militia: 1.2, ninja: 1.25 } },
  archer: { name: 'Archer', hp: 35, attack: 21, defence: 2, range: 330, speed: 38, reload: 2.6, skill: 'arrowStorm', beats: { militia: 1.35, beast: 1.2 } },
  cavalry: { name: 'Cavalry', hp: 48, attack: 12, defence: 5, range: 30, speed: 84, reload: 1.4, skill: 'cavalryCharge', beats: { archer: 1.7, gunner: 1.7 } },
  gunner: { name: 'Matchlock gunner', hp: 30, attack: 38, defence: 2, range: 360, speed: 32, reload: 5.2, skill: 'thunderVolley', beats: { samurai: 1.4, beast: 1.2 } },
  ninja: { name: 'Ninja', hp: 30, attack: 10, defence: 3, range: 26, speed: 70, reload: 0.9, skill: 'shurikenRain', beats: { archer: 1.5, gunner: 1.6 } },
  beast: { name: 'Wild beast', hp: 50, attack: 12, defence: 3, range: 28, speed: 78, reload: 1.1, skill: 'stampede', beats: { ninja: 1.25 } },
};
/** Kinds a villager can lead. */
export const UNIT_CLASSES = keys(UNITS).filter((u) => u !== 'beast');

export const BEASTS: Record<BeastId, { name: string; plural: string }> = {
  boar: { name: 'Boar', plural: 'boars' },
  wolf: { name: 'Wolf', plural: 'wolves' },
  bear: { name: 'Bear', plural: 'bears' },
  monkey: { name: 'Monkey', plural: 'monkeys' },
};

export const SKILLS: Record<SkillId, SkillDef> = {
  rallyCry: { name: 'Rally cry', note: 'Every friendly squad recovers morale.', cooldown: 22, duration: 1 },
  shieldWall: { name: 'Shield wall', note: 'The squad takes 65% less damage and cannot be flanked.', cooldown: 24, duration: 8 },
  arrowStorm: { name: 'Arrow storm', note: 'Three quick volleys.', cooldown: 24, duration: 3 },
  cavalryCharge: { name: 'Cavalry charge', note: 'Double speed; the first blows land for triple damage and shake morale.', cooldown: 26, duration: 5 },
  thunderVolley: { name: 'Thunder volley', note: 'Every gun fires at once, loaded or not.', cooldown: 28, duration: 1 },
  shurikenRain: { name: 'Shuriken rain', note: 'Stars fall on the nearest cluster of enemies.', cooldown: 22, duration: 2 },
  stampede: { name: 'Stampede', note: 'The pack doubles its speed and hits three times as hard at first.', cooldown: 24, duration: 4 },
};

export const FORMATIONS: Record<FormationId, FormationDef> = {
  arrowhead: { name: 'Arrowhead', note: 'Drives through the middle. Strong attack, open sides.', attack: 0.14, defence: 0, speed: 0.1, ranged: 0, flankRisk: 1.5, beats: 'looseLeaves' },
  craneWing: { name: 'Crane wing', note: 'Wide wings fold round the enemy.', attack: 0.12, defence: 0.05, speed: 0.05, ranged: 0.15, flankRisk: 1.4, beats: 'arrowhead' },
  stoneWall: { name: 'Stone wall', note: 'Close ranks. Slow, and hard to break.', attack: -0.04, defence: 0.08, speed: -0.12, ranged: 0, flankRisk: 1.3, beats: 'craneWing' },
  looseLeaves: { name: 'Loose leaves', note: 'Scattered ranks lose less to arrows and shot.', attack: 0.09, defence: 0.05, speed: 0.12, ranged: 0.2, flankRisk: 1.35, beats: 'stoneWall' },
};
export const FORMATION_IDS = keys(FORMATIONS);
/** Attack bonus for the side whose formation beats the other. */
export const FORMATION_EDGE = 0.25;

export const WEATHERS: Record<WeatherId, WeatherDef> = {
  clear: { name: 'Clear', note: 'A good day for everyone.', effects: [] },
  rain: { name: 'Rain', note: 'Damp powder and slack bowstrings.', effects: [
    { who: 'gunner', stat: 'attack', value: -0.6 }, { who: 'archer', stat: 'attack', value: -0.2 }, { who: 'ninja', stat: 'attack', value: -0.1 }, { who: 'all', stat: 'speed', value: -0.08 },
  ] },
  fog: { name: 'Fog', note: 'Nobody sees far. The ninja like that.', effects: [
    { who: 'archer', stat: 'range', value: -0.45 }, { who: 'gunner', stat: 'range', value: -0.45 }, { who: 'ninja', stat: 'attack', value: 0.25 },
  ] },
  snow: { name: 'Snow', note: 'Horses flounder and everyone wades.', effects: [
    { who: 'cavalry', stat: 'attack', value: -0.15 }, { who: 'cavalry', stat: 'speed', value: -0.3 }, { who: 'gunner', stat: 'attack', value: -0.1 }, { who: 'beast', stat: 'attack', value: 0.1 }, { who: 'all', stat: 'speed', value: -0.15 },
  ] },
  wind: { name: 'High wind', note: 'Arrows drift, but gun smoke clears at once.', effects: [
    { who: 'archer', stat: 'attack', value: -0.3 }, { who: 'gunner', stat: 'attack', value: 0.1 },
  ] },
};

/** What the ground does, on top of the weather. */
export const TERRAINS: Record<ProvinceTerrain, { name: string; effects: FieldEffect[] }> = {
  plain: { name: 'Open plain', effects: [{ who: 'cavalry', stat: 'attack', value: 0.1 }] },
  forest: { name: 'Woodland', effects: [{ who: 'ninja', stat: 'attack', value: 0.15 }, { who: 'cavalry', stat: 'speed', value: -0.15 }, { who: 'gunner', stat: 'range', value: -0.15 }] },
  mountain: { name: 'Mountain', effects: [{ who: 'archer', stat: 'range', value: 0.15 }, { who: 'cavalry', stat: 'attack', value: -0.1 }] },
  coast: { name: 'Shore', effects: [{ who: 'samurai', stat: 'attack', value: 0.05 }] },
  marsh: { name: 'Marsh', effects: [{ who: 'cavalry', stat: 'speed', value: -0.25 }, { who: 'militia', stat: 'attack', value: 0.1 }] },
};
export const WEATHER_IDS = keys(WEATHERS);

/** Chance of each weather by season, in WEATHER_IDS order. */
export const SEASON_WEATHER: Record<SeasonId, number[]> = {
  spring: [5, 3, 2, 0, 2],
  summer: [6, 4, 0, 0, 1],
  autumn: [5, 2, 2, 0, 4],
  winter: [3, 0, 2, 5, 2],
};

/** It never snows in Tanah Melayu. */
export const MELAYU_WEATHER = [6, 6, 1, 0, 2];

/** Your own land on the campaign map. */

const clan = (
  name: string, province: string, general: string, colour: string, terrain: ClanDef['terrain'], at: [number, number], links: string[],
  level: number, walls: ClanDef['walls'], temper: number, army: UnitClass[], formation: FormationId, boss = false,
): ClanDef => ({ name, province, general, colour, terrain, at, links, level, walls, temper, army, formation, boss });

const melayu = (
  name: string, province: string, general: string, colour: string, terrain: ClanDef['terrain'], at: [number, number], links: string[],
  level: number, walls: ClanDef['walls'], temper: number, army: UnitClass[], formation: FormationId, sends: HeroId, prize: string, boss = false,
): ClanDef => ({ ...clan(name, province, general, colour, terrain, at, links, level, walls, temper, army, formation, boss), land: 'melayu', sends, prize });

/**
 * Real provinces, held by people who are remembered there. History is only borrowed: they did not all live
 * at one time, and who was strong or weak is up to the game. The ids are older than the names, and stay
 * as they are so that saves keep working. `links` need only be listed from one side.
 */
export const CLANS: Record<string, ClanDef> = {
  sagiri: clan('Ryuzoji', 'Hizen', 'Ryuzoji Takanobu', '#5f8f7a', 'marsh', jp(129.95, 33.15), ['home'], 1, 0, 0.2, ['militia', 'militia'], 'looseLeaves'),
  tobikuma: clan('Ito', 'Hyuga', 'Ito Yoshisuke', '#7a5a3a', 'forest', jp(131.35, 32.2), ['home'], 1, 0, 0.3, ['militia', 'archer'], 'arrowhead'),
  isohama: clan('Shimazu', 'Satsuma', 'Shimazu Yoshihiro', '#3f8fae', 'coast', jp(130.45, 31.6), ['home', 'tobikuma'], 2, 0, 0.1, ['militia', 'archer', 'militia'], 'craneWing'),
  kurosame: clan('Tachibana', 'Chikuzen', 'Tachibana Ginchiyo', '#45506b', 'marsh', jp(130.65, 33.65), ['sagiri'], 3, 0, 0.6, ['militia', 'samurai', 'archer'], 'arrowhead'),
  hinokawa: clan('Otomo', 'Bungo', 'Otomo Sorin', '#4e7f3d', 'forest', jp(131.5, 33.2), ['tobikuma', 'kurosame'], 3, 0, 0.3, ['archer', 'archer', 'militia'], 'craneWing'),
  amagiri: clan('Amago', 'Izumo', 'Yamanaka Shikanosuke', '#8b94a8', 'mountain', jp(132.95, 35.25), ['ishimori'], 4, 0, 0.4, ['ninja', 'militia', 'archer'], 'looseLeaves'),
  umikaze: clan('Murakami', 'Iyo', 'Murakami Takeyoshi', '#2f77a0', 'coast', jp(132.75, 33.65), ['hinokawa'], 4, 0, 0.2, ['samurai', 'archer', 'militia'], 'stoneWall'),
  ishimori: clan('Mori', 'Aki', 'Mori Motonari', '#77736a', 'mountain', jp(132.35, 34.5), ['kurosame', 'umikaze'], 5, 1, 0.5, ['militia', 'samurai', 'archer'], 'stoneWall'),
  yamabuki: clan('Ukita', 'Bizen', 'Ukita Hideie', '#cf9a2a', 'plain', jp(133.8, 34.85), ['ishimori', 'amagiri'], 5, 0, 0.3, ['cavalry', 'militia', 'archer'], 'arrowhead'),
  kazehaya: clan('Chosokabe', 'Tosa', 'Chosokabe Motochika', '#59a08e', 'mountain', jp(133.55, 33.5), ['umikaze'], 6, 0, 0.7, ['cavalry', 'cavalry', 'militia'], 'arrowhead'),
  shiranami: clan('Miyoshi', 'Awa', 'Miyoshi Nagayoshi', '#9fb8c6', 'coast', jp(134.3, 33.95), ['kazehaya', 'yamabuki'], 7, 0, 0.4, ['ninja', 'ninja', 'archer', 'samurai'], 'looseLeaves'),
  tsukigata: clan('Kuroda', 'Harima', 'Kuroda Kanbei', '#6d6fb0', 'plain', jp(134.7, 35.0), ['yamabuki', 'shiranami'], 7, 1, 0.4, ['samurai', 'archer', 'archer', 'militia'], 'craneWing'),
  raimei: clan('Saika', 'Kii', 'Saika Magoichi', '#d0b13a', 'mountain', jp(135.45, 33.8), ['shiranami'], 8, 0, 0.8, ['gunner', 'samurai', 'militia', 'militia'], 'stoneWall'),
  akagane: clan('Matsunaga', 'Yamato', 'Matsunaga Hisahide', '#b0623a', 'mountain', jp(136.0, 34.12), ['raimei'], 9, 1, 0.6, ['gunner', 'gunner', 'militia', 'samurai'], 'stoneWall'),
  hoshimi: clan('Ashikaga', 'Kyoto', 'Ashikaga Yoshiteru', '#4c5fa8', 'plain', jp(135.4, 35.3), ['tsukigata'], 9, 1, 0.2, ['archer', 'archer', 'samurai', 'cavalry'], 'craneWing'),
  murasame: clan('Ishida', 'Omi', 'Ishida Mitsunari', '#5c8296', 'marsh', jp(136.1, 35.3), ['hoshimi'], 10, 0, 0.6, ['samurai', 'samurai', 'ninja', 'archer'], 'arrowhead'),
  onibi: clan('Hattori', 'Iga', 'Hattori Hanzo', '#6fae5a', 'forest', jp(136.27, 34.72), ['akagane', 'murasame'], 11, 0, 0.9, ['ninja', 'ninja', 'ninja', 'gunner'], 'looseLeaves'),
  shimotsuki: clan('Maeda', 'Kaga', 'Maeda Toshiie', '#a9c4d4', 'plain', jp(136.6, 36.45), ['murasame'], 11, 0, 0.5, ['cavalry', 'archer', 'samurai', 'cavalry'], 'arrowhead'),
  kagerou: clan('Toyotomi', 'Osaka', 'Toyotomi Hideyoshi', '#c76b3a', 'plain', jp(135.5, 34.62), ['tsukigata', 'raimei', 'hoshimi', 'akagane'], 12, 2, 0.8, ['cavalry', 'samurai', 'archer', 'gunner', 'ninja'], 'craneWing', true),
  tatsumaki: clan('Kuki', 'Shima', 'Kuki Yoshitaka', '#2d8c8c', 'coast', jp(136.62, 34.3), ['raimei', 'onibi'], 13, 0, 0.6, ['samurai', 'archer', 'ninja', 'archer'], 'looseLeaves'),
  hagoromo: clan('Imagawa', 'Suruga', 'Imagawa Yoshimoto', '#c98fae', 'coast', jp(138.25, 34.95), ['tatsumaki'], 13, 1, 0.2, ['archer', 'archer', 'gunner', 'samurai'], 'craneWing'),
  kuzunoha: clan('Saito', 'Mino', 'Saito Dosan', '#7b9a3e', 'forest', jp(136.95, 35.75), ['murasame', 'shimotsuki'], 14, 1, 0.5, ['militia', 'militia', 'samurai', 'archer', 'ninja'], 'stoneWall'),
  nagareboshi: clan('Sanada', 'Shinano', 'Sanada Yukimura', '#8157a6', 'mountain', jp(137.95, 36.2), ['kuzunoha', 'hagoromo'], 15, 1, 0.7, ['gunner', 'gunner', 'samurai', 'cavalry'], 'stoneWall'),
  enjin: clan('Date', 'Mutsu', 'Date Masamune', '#d1482f', 'mountain', jp(140.6, 38.4), ['shimotsuki'], 16, 1, 0.9, ['gunner', 'gunner', 'gunner', 'samurai', 'militia'], 'arrowhead'),
  arakumo: clan('Takeda', 'Kai', 'Takeda Shingen', '#50607a', 'mountain', jp(138.65, 35.65), ['nagareboshi', 'hagoromo'], 17, 1, 0.8, ['cavalry', 'cavalry', 'samurai', 'archer', 'ninja'], 'arrowhead'),
  gekkou: clan('Oda', 'Owari', 'Oda Nobunaga', '#b9bccb', 'plain', jp(137.2, 35.0), ['kuzunoha', 'tatsumaki', 'hagoromo'], 18, 2, 0.7, ['samurai', 'samurai', 'archer', 'cavalry', 'gunner'], 'craneWing', true),
  fubuki: clan('Kakizaki', 'Ezo', 'Kakizaki Yoshihiro', '#cfe2ec', 'mountain', jp(142.7, 43.2), ['enjin'], 19, 1, 0.4, ['ninja', 'archer', 'samurai', 'ninja', 'cavalry'], 'looseLeaves'),
  tenrai: clan('Uesugi', 'Echigo', 'Uesugi Kenshin', '#3a6fc4', 'mountain', jp(138.85, 37.35), ['nagareboshi', 'shimotsuki'], 21, 2, 0.6, ['cavalry', 'samurai', 'gunner', 'archer', 'samurai', 'ninja'], 'stoneWall'),
  kokuten: clan('Tokugawa', 'Edo', 'Tokugawa Ieyasu', '#2b2436', 'plain', jp(139.75, 35.8), ['arakumo', 'tenrai', 'gekkou', 'enjin'], 25, 3, 1, ['samurai', 'cavalry', 'gunner', 'archer', 'samurai', 'ninja', 'cavalry'], 'craneWing', true),

  // Tanah Melayu, on a map of its own.
  kualaBayu: melayu('Perak', 'Perak', 'Dato’ Maharaja Lela', '#1f8a94', 'coast', my(101.0, 4.7), ['kedah'], 43, 1, 0.3, ['gunner', 'militia', 'archer', 'samurai', 'militia', 'gunner'], 'stoneWall', 'awang', 'lembingBayu'),
  rimbaSakti: { ...melayu('Sarawak', 'Sarawak', 'Sharif Masahor', '#3d7d3f', 'forest', my(112.9, 2.7), ['johor'], 44, 0, 0.4, ['samurai', 'archer', 'ninja', 'archer', 'ninja', 'militia', 'archer'], 'looseLeaves', 'damak', 'parangIlang'), folk: 'iban' },
  padangSeroja: melayu('Kelantan', 'Kelantan', 'Tok Janggut', '#c24a86', 'plain', my(102.0, 5.35), ['kualaBayu'], 48, 1, 0.2, ['cavalry', 'militia', 'cavalry', 'archer', 'samurai', 'cavalry', 'archer'], 'arrowhead', 'siti', 'gajah'),
  bukitHalilintar: { ...melayu('Sabah', 'Sabah', 'Antanum', '#b5402f', 'mountain', my(116.9, 5.3), ['rimbaSakti'], 51, 2, 0.6, ['archer', 'samurai', 'cavalry', 'militia', 'gunner', 'samurai', 'cavalry'], 'stoneWall', 'waja', 'kudaBajau'), folk: 'sabah' },
  kotaPurnama: melayu('Melaka', 'Melaka', 'Hang Jebat', '#e0b32e', 'plain', my(102.42, 2.25), ['negeriSembilan', 'johor'], 56, 2, 0.4, ['samurai', 'cavalry', 'gunner', 'archer', 'samurai', 'ninja', 'militia'], 'craneWing', 'kesuma', 'kerisPurnama', true),
  terengganu: melayu('Terengganu', 'Terengganu', 'Haji Abdul Rahman Limbong', '#2f6fa8', 'coast', my(102.95, 4.95), ['padangSeroja'], 45, 0, 0.3, ['militia', 'archer', 'militia', 'gunner', 'samurai', 'militia', 'archer'], 'craneWing', 'samudera', 'bajuLamina'),
  negeriSembilan: melayu('Negeri Sembilan', 'N. Sembilan', 'Tunku Antah', '#8a5a2b', 'mountain', my(102.15, 2.9), ['selangor', 'pahang'], 46, 1, 0.4, ['samurai', 'gunner', 'ninja', 'militia', 'ninja', 'gunner', 'samurai'], 'looseLeaves', 'gagap', 'kerambit'),
  selangor: melayu('Selangor', 'Selangor', 'Raja Mahadi', '#d07a2a', 'marsh', my(101.4, 3.4), ['kualaBayu', 'pahang'], 47, 1, 0.5, ['gunner', 'samurai', 'gunner', 'ninja', 'militia', 'gunner', 'samurai'], 'stoneWall', 'mashhor', 'pemuras'),
  kedah: melayu('Kedah', 'Kedah', 'Tunku Mohamad Saad', '#6f8f2e', 'plain', my(100.72, 6.0), [], 49, 2, 0.3, ['militia', 'gunner', 'cavalry', 'archer', 'gunner', 'samurai', 'cavalry'], 'stoneWall', 'wanAli', 'istinggar'),
  pahang: melayu('Pahang', 'Pahang', 'Dato’ Bahaman', '#3b3f4a', 'forest', my(102.65, 3.75), ['terengganu', 'padangSeroja'], 50, 1, 0.6, ['ninja', 'archer', 'cavalry', 'ninja', 'archer', 'militia', 'samurai'], 'arrowhead', 'melati', 'busurRimba'),
  johor: melayu('Johor', 'Johor', 'Tun Abdul Jamil', '#6a4fa0', 'coast', my(103.4, 1.95), ['pahang'], 53, 2, 0.4, ['samurai', 'gunner', 'militia', 'gunner', 'samurai', 'archer', 'militia'], 'arrowhead', 'nadim', 'tombak'),
};
export const CLAN_IDS = Object.keys(CLANS);

/** What each leader is good at when they come to live with you, and what they are remembered for. */
export const LEADERS: Record<string, { bent: Bent; tale: string; folk?: Folk }> = {
  sagiri: { bent: 'fighter', tale: 'Men called him the Bear of Hizen.' },
  tobikuma: { bent: 'scholar', tale: 'At his height he held forty-eight castles in Hyuga.' },
  isohama: { bent: 'fighter', tale: 'At Sekigahara he broke out straight through the enemy front.' },
  kurosame: { bent: 'fighter', tale: 'She became head of her house at the age of seven.' },
  hinokawa: { bent: 'scholar', tale: 'He welcomed ships from Portugal and brought cannon to Kyushu.' },
  amagiri: { bent: 'fighter', tale: 'He is said to have asked the moon for seven troubles and eight pains, if his house could rise again.' },
  umikaze: { bent: 'runner', tale: 'Lord of the island seafarers who ruled the Inland Sea.' },
  ishimori: { bent: 'scholar', tale: 'He is said to have told his sons that one arrow breaks, but three together do not.' },
  yamabuki: { bent: 'fighter', tale: 'The youngest of the five great elders of the Toyotomi.' },
  kazehaya: { bent: 'fighter', tale: 'He started with one part of Tosa and went on to win most of Shikoku.' },
  shiranami: { bent: 'scholar', tale: 'From Awa he came to hold the capital itself, before Nobunaga did.' },
  tsukigata: { bent: 'scholar', tale: 'A strategist whose plans won sieges without storming the walls.' },
  raimei: { bent: 'maker', tale: 'The name borne by the captains of Saika, the finest gunners in the land.' },
  akagane: { bent: 'maker', tale: 'The story goes that he broke his famous tea kettle rather than hand it to Nobunaga.' },
  hoshimi: { bent: 'fighter', tale: 'The shogun who was also a master of the sword.' },
  murasame: { bent: 'scholar', tale: 'Said to have won his post by serving three cups of tea, each one hotter than the last.' },
  onibi: { bent: 'runner', tale: 'He helped bring Ieyasu safely home through the hills of Iga.' },
  shimotsuki: { bent: 'fighter', tale: 'Known in his youth for a very long spear, and later for his good sense.' },
  kagerou: { bent: 'scholar', tale: 'Born a commoner, he finished uniting Japan in 1590.' },
  tatsumaki: { bent: 'maker', tale: 'Admiral of the great ships of Ise, said to be plated with iron.' },
  hagoromo: { bent: 'scholar', tale: 'Called the finest archer on the eastern sea road.' },
  kuzunoha: { bent: 'scholar', tale: 'The Viper of Mino.' },
  nagareboshi: { bent: 'fighter', tale: 'He held the Sanada bastion at Osaka against an army many times larger.' },
  enjin: { bent: 'fighter', tale: 'The One-Eyed Dragon of the north.' },
  arakumo: { bent: 'fighter', tale: 'The Tiger of Kai, whose banner read wind, forest, fire and mountain.' },
  gekkou: { bent: 'fighter', tale: 'At Okehazama he beat an army far larger than his own.' },
  fubuki: { bent: 'runner', tale: 'He traded in the far north, and later took the name Matsumae.' },
  tenrai: { bent: 'fighter', tale: 'The Dragon of Echigo. He is said to have sent salt to his rival Shingen.' },
  kokuten: { bent: 'scholar', tale: 'He waited longer than anyone, and became shogun in 1603.' },
  kualaBayu: { bent: 'fighter', tale: 'He led the rising at Pasir Salak in 1875.' },
  rimbaSakti: { bent: 'fighter', folk: 'melayu', tale: 'A chief of the Rejang who fought the rule of the Brookes.' },
  padangSeroja: { bent: 'fighter', tale: 'Haji Mat Hassan of Pasir Puteh, who led the rising of 1915.' },
  bukitHalilintar: { bent: 'fighter', tale: 'A leader of the Murut, who rose at Rundum in 1915.' },
  kotaPurnama: { bent: 'fighter', tale: 'In the old tales he is Hang Tuah’s sworn brother, who rose against an unjust order.' },
  terengganu: { bent: 'scholar', tale: 'A trader and teacher who stood up for the farmers of the Terengganu River in the 1920s.' },
  negeriSembilan: { bent: 'fighter', tale: 'He held the pass of Bukit Putus against the British in 1875.' },
  selangor: { bent: 'fighter', tale: 'He took the fort at Klang and began a war that lasted years.' },
  kedah: { bent: 'fighter', tale: 'In 1838 he led the rising that took Kedah back from Siam for a time.' },
  pahang: { bent: 'fighter', tale: 'The Orang Kaya of Semantan, who began the Pahang rising of 1891.' },
  johor: { bent: 'runner', tale: 'The Laksamana who led the fleets of old Johor in the war with Jambi.' },
};

/** The home islands, and the country across the sea. */
export const ISLE_IDS = CLAN_IDS.filter((c) => !CLANS[c].land);
export const MELAYU_IDS = CLAN_IDS.filter((c) => CLANS[c].land === 'melayu');
/** Melaka, which the other states stand behind. */
export const ROYAL_CITY = 'kotaPurnama';

/**
 * Soldiers of the Malay states. Each fights by the rules of one ordinary kind, with a strength
 * of its own on top. All of them grew up in the rain.
 */
export const MELAYU_UNITS: Record<Exclude<UnitClass, 'beast'>, { name: string; short: string; note: string; skill: string; perks: Perks }> = {
  militia: { name: 'Lembing guard', short: 'Lembing', note: 'Long spears and rattan shields.', skill: 'Rally cry', perks: { vigour: 0.12, weatherproof: 0.6 } },
  samurai: { name: 'Hulubalang', short: 'Hulubalang', note: 'Sworn warriors with a wavy keris and a round brass-bossed shield.', skill: 'Perisai wall', perks: { guard: 0.12, weatherproof: 0.6 } },
  archer: { name: 'Pemanah', short: 'Pemanah', note: 'Forest bowmen who shoot as well in rain as in sun.', skill: 'Arrow storm', perks: { reach: 0.08, weatherproof: 1 } },
  cavalry: { name: 'Gajah riders', short: 'Gajah', note: 'War elephants: few, slow, and very hard to stop. Spears are the answer.', skill: 'Elephant charge', perks: { weatherproof: 0.6 } },
  gunner: { name: 'Istinggar gunner', short: 'Istinggar', note: 'Long matchlocks with covered pans.', skill: 'Thunder volley', perks: { weatherproof: 0.8 } },
  ninja: { name: 'Pendekar', short: 'Pendekar', note: 'Masters of silat with a keris in one hand and a kerambit in the other.', skill: 'Sumpit darts', perks: { backstab: 0.3, weatherproof: 0.6 } },
};

type FarUnit = (typeof MELAYU_UNITS)['militia'];
/** Sarawak and Sabah fight with arms of their own. What is not listed is as in the Malay states. */
const FOLK_UNITS: Record<Exclude<Folk, 'melayu'>, Partial<Record<Exclude<UnitClass, 'beast'>, Omit<FarUnit, 'perks'>>>> = {
  iban: {
    militia: { name: 'Sangkoh spearman', short: 'Sangkoh', note: 'Iban spearmen behind tall carved terabai shields.', skill: 'Rally cry' },
    samurai: { name: 'Ilang warrior', short: 'Parang ilang', note: 'A curved parang ilang, a terabai shield, and hornbill feathers in the cap.', skill: 'Terabai wall' },
    archer: { name: 'Sumpit hunter', short: 'Sumpit', note: 'Blowpipes longer than a man, with a spear blade lashed to the end.', skill: 'Dart storm' },
    ninja: { name: 'Forest scout', short: 'Scouts', note: 'They come out of the trees with a parang in hand.', skill: 'Poison darts' },
    gunner: { name: 'Musket men', short: 'Muskets', note: 'Trade muskets, brought up the river by boat.', skill: 'Thunder volley' },
  },
  sabah: {
    militia: { name: 'Spear guard', short: 'Spears', note: 'Long spears and tall wooden shields.', skill: 'Rally cry' },
    samurai: { name: 'Barong fighter', short: 'Barong', note: 'Broad blades shaped like a leaf, from the coasts of the Sulu Sea.', skill: 'Shield wall' },
    archer: { name: 'Sumpit hunter', short: 'Sumpit', note: 'Murut hunters with long blowpipes.', skill: 'Dart storm' },
    cavalry: { name: 'Bajau riders', short: 'Bajau riders', note: 'Horsemen of Kota Belud on quick ponies, in bright cloth and bells.', skill: 'Pony charge' },
    gunner: { name: 'Musket men', short: 'Muskets', note: 'Trade muskets, fired from behind the walls of the hill forts.', skill: 'Thunder volley' },
    ninja: { name: 'Hill scout', short: 'Scouts', note: 'They know every path over the Crocker Range.', skill: 'Poison darts' },
  },
};
export const FOLKS: Record<Folk, string> = { melayu: 'the Malay states', iban: 'Sarawak', sabah: 'Sabah' };
/** What a kind of soldier is called, and does, among one of the peoples of Tanah Melayu. */
export const farUnit = (folk: Folk, cls: Exclude<UnitClass, 'beast'>): FarUnit => ({ ...MELAYU_UNITS[cls], ...(folk === 'melayu' ? {} : FOLK_UNITS[folk][cls]) });
/** Only the Malay states bring elephants; Sabah's cavalry rides ponies. */
export const ridesElephants = (folk: 'isles' | Folk): boolean => folk === 'melayu';

/** Both-way neighbour lists, `home` included. */
export const NEIGHBOURS: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = { home: [] };
  for (const id of CLAN_IDS) out[id] = [];
  for (const id of CLAN_IDS) {
    for (const other of (CLANS[id] as ClanDef).links) {
      (out[id] as string[]).push(other);
      (out[other] as string[]).push(id);
    }
  }
  return out;
})();

export const GIVEN_NAMES = [
  'Aki', 'Chiyo', 'Daiki', 'Emi', 'Fumio', 'Ginji', 'Haru', 'Isamu', 'Jun', 'Kaede', 'Koji', 'Mika', 'Masa', 'Nori', 'Natsu', 'Osamu', 'Rei',
  'Riku', 'Sana', 'Sora', 'Suzu', 'Taro', 'Tsuki', 'Ume', 'Wataru', 'Yori', 'Yuki', 'Asa', 'Hisa', 'Kiyo', 'Mitsu', 'Nao', 'Raku', 'Shin', 'Toki',
  'Ayame', 'Chika', 'Eiji', 'Fuyu', 'Goro', 'Hana', 'Ichiro', 'Jiro', 'Kenta', 'Koharu', 'Mei', 'Miyo', 'Naoki', 'Ran', 'Ren', 'Rin', 'Saburo', 'Sayo', 'Shiro', 'Tama', 'Tetsu', 'Tomo', 'Umi', 'Yae',
];
/** For when two people share a given name. */
export const FAMILY_NAMES = [
  'Ando', 'Doi', 'Endo', 'Fuji', 'Goto', 'Hara', 'Ito', 'Kano', 'Kishi', 'Kubo', 'Mori', 'Noda', 'Oda', 'Ota', 'Sato', 'Seki', 'Tani', 'Toda', 'Ueda', 'Wada',
];

export const CLAN_COLOURS = ['#c23b32', '#2f5fae', '#3f8a52', '#7a4a9e', '#c98a26', '#2b8a94'];
