/**
 * The named people of the islands. Each has one gift, which deepens as they gain levels,
 * and one flaw, which never goes away. The heroes of Japan are invented for this game; nearly all of
 * those from Tanah Melayu are people of its history and old tales, with gifts and flaws made up for play.
 */
import { CLANS, LEADERS, MELAYU_IDS } from './data';
import type { Folk, GameState, HeroDef, HeroId, Perks, TraitDef, Villager } from './types';

/** Levels at which a gift reaches its first, second, third and last tier. */
export const TIER_LEVELS = [1, 8, 16, 26];
const TIER_WORTH = [1, 1.5, 2, 2.6];

export const HEROES: Record<HeroId, HeroDef> = {
  okuma: { name: 'Okuma', title: 'the Bear of the Pass', suits: 'militia', story: 'Carried a millstone over the mountain on a bet, then carried it back.', look: 0x0010, stats: { might: 11, agility: 3, wit: 3, craft: 5 },
    gift: { name: 'Mountain of a man', say: 'Their squad has {n}% more health.', key: 'vigour', value: 0.3 }, flaw: { name: 'Bottomless stomach', say: 'Eats three meals a day.', key: 'appetite', value: 2 } },
  shigure: { name: 'Shigure', title: 'the Rain Archer', suits: 'archer', story: 'Learned to shoot in a country where the sun is a rumour.', look: 0x0105, stats: { might: 6, agility: 9, wit: 6, craft: 4 },
    gift: { name: 'Weather eye', say: 'Ignores {n}% of what bad weather and rough ground take away.', key: 'weatherproof', value: 0.4 }, flaw: { name: 'Thin coat', say: 'Takes 20% more harm from blades.', key: 'guard', value: -0.2 } },
  kinu: { name: 'Kinu', title: 'the Silver Purse', suits: 'militia', story: 'Once sold a man his own umbrella. He thanked her for it.', look: 0x1024, stats: { might: 3, agility: 5, wit: 11, craft: 5 },
    gift: { name: 'Born to bargain', say: 'Customers pay {n}% more at her counter.', key: 'sale', value: 0.2 }, flaw: { name: 'Hates a fight', say: 'Their squad hits 35% softer.', key: 'power', value: -0.35 } },
  tetsuba: { name: 'Tetsuba', title: 'the Iron Gate', suits: 'samurai', story: 'Has been shot nine times and remembers two of them.', look: 0x0213, stats: { might: 10, agility: 3, wit: 5, craft: 5 },
    gift: { name: 'Arrow-breaker', say: 'Their squad takes {n}% less harm from arrows and shot.', key: 'missile', value: 0.25 }, flaw: { name: 'Heavy tread', say: 'Their squad walks 20% slower.', key: 'pace', value: -0.2 } },
  akane: { name: 'Akane', title: 'the Second Shadow', suits: 'ninja', story: 'You have met her twice. You noticed once.', look: 0x2005, stats: { might: 6, agility: 11, wit: 5, craft: 4 },
    gift: { name: 'From behind', say: 'Hits enemies {n}% harder from behind.', key: 'backstab', value: 0.35 }, flaw: { name: 'Slight', say: 'Their squad has 20% less health.', key: 'vigour', value: -0.2 } },
  homura: { name: 'Homura', title: 'the Quick Match', suits: 'gunner', story: 'No eyebrows, no regrets.', look: 0x0231, stats: { might: 5, agility: 7, wit: 6, craft: 8 },
    gift: { name: 'Powder hands', say: 'Their squad reloads {n}% faster.', key: 'reload', value: 0.15 }, flaw: { name: 'Jumpy', say: 'Their squad starts with 20 less morale.', key: 'morale', value: -20 } },
  hayate: { name: 'Hayate', title: 'the Gale Rider', suits: 'cavalry', story: 'Taught his horse to bow. The horse taught him to fall.', look: 0x1106, stats: { might: 8, agility: 9, wit: 4, craft: 3 },
    gift: { name: 'Thunder hooves', say: 'Charges land {n}% harder.', key: 'charge', value: 0.35 }, flaw: { name: 'Burns bright', say: 'Tires 25% faster at work.', key: 'stamina', value: -0.25 } },
  fumiko: { name: 'Fumiko', title: 'the Brush', suits: 'archer', story: 'Draws the battle the night before. Usually gets the clouds right.', look: 0x0124, stats: { might: 3, agility: 5, wit: 12, craft: 5 },
    gift: { name: 'Battle painter', say: 'While she stands, a winning formation is worth {n}% more to the whole army.', key: 'tactics', value: 0.06 }, flaw: { name: 'Ink-stained hands', say: 'Their squad hits 25% softer.', key: 'power', value: -0.25 } },
  genji: { name: 'Genji', title: 'the Thunder Drum', suits: 'militia', story: 'Deaf in one ear, which he calls the lucky one.', look: 0x0012, stats: { might: 8, agility: 4, wit: 6, craft: 5 },
    gift: { name: 'Heartbeat', say: 'Every friendly squad recovers {n} morale each second.', key: 'aura', value: 0.6, plain: true }, flaw: { name: 'Small following', say: 'Leads 25% fewer soldiers.', key: 'men', value: -0.25 } },
  botan: { name: 'Mother Botan', title: 'the Herb Wife', suits: 'militia', story: 'Every scar in three valleys has her stitches in it.', look: 0x0321, stats: { might: 5, agility: 4, wit: 9, craft: 7 },
    gift: { name: 'Field dressing', say: 'Friends near her regain {n}% of their health each second.', key: 'mend', value: 0.006 }, flaw: { name: 'First, do no harm', say: 'Their squad hits 20% softer.', key: 'power', value: -0.2 } },
  raizo: { name: 'Raizo', title: 'the Bannerless', suits: 'samurai', story: 'Served four lords. Outlived five.', look: 0x0215, stats: { might: 10, agility: 7, wit: 4, craft: 4 },
    gift: { name: 'Duellist', say: 'Hits enemy captains {n}% harder.', key: 'duel', value: 0.4 }, flaw: { name: 'Old wound', say: 'Hits 20% softer in the rain.', key: 'rain', value: -0.2 } },
  daigo: { name: 'Daigo', title: 'Green Fingers', suits: 'militia', story: 'Talks to rice. Claims it answers in autumn.', look: 0x0000, stats: { might: 9, agility: 4, wit: 4, craft: 7 },
    gift: { name: 'Seed whisperer', say: 'Crops grow {n}% faster in his care.', key: 'farm', value: 0.3 }, flaw: { name: 'In no hurry', say: 'Walks 15% slower.', key: 'walk', value: -0.15 } },
  sen: { name: 'Sen', title: 'the Night Reader', suits: 'archer', story: 'Has read every book on the island, including the ledger.', look: 0x1024, stats: { might: 3, agility: 4, wit: 12, craft: 6 },
    gift: { name: 'Lamp oil', say: 'Gathers {n}% more insight.', key: 'wit', value: 0.4 }, flaw: { name: 'Up too late', say: 'Tires 30% faster.', key: 'stamina', value: -0.3 } },
  tombo: { name: 'Tombo', title: 'the Pathfinder', suits: 'ninja', story: 'Has never been lost, only early.', look: 0x0207, stats: { might: 5, agility: 11, wit: 6, craft: 3 },
    gift: { name: 'Nose for treasure', say: 'Expeditions bring back {n}% more.', key: 'loot', value: 0.4 }, flaw: { name: 'Restless', say: 'Works 15% slower at a post.', key: 'workSpeed', value: -0.15 } },
  kaji: { name: 'Kaji', title: 'the Spark', suits: 'samurai', story: 'Married to the forge. The forge is stricter.', look: 0x0331, stats: { might: 8, agility: 3, wit: 4, craft: 12 },
    gift: { name: 'Rhythm of the hammer', say: 'Works {n}% faster at any post.', key: 'workSpeed', value: 0.15 }, flaw: { name: 'Forge appetite', say: 'Eats two meals a day.', key: 'appetite', value: 1 } },
  yumeji: { name: 'Yumeji', title: 'the Far Eye', suits: 'archer', story: 'Shot the candle out from across the lake. Nobody had asked.', look: 0x1201, stats: { might: 6, agility: 10, wit: 6, craft: 3 },
    gift: { name: 'Long draw', say: 'Bows and guns in their squad reach {n}% further.', key: 'reach', value: 0.12 }, flaw: { name: 'Delicate', say: 'Their squad has 25% less health.', key: 'vigour', value: -0.25 } },

  // Sent by the houses of Tanah Melayu to their friends.
  awang: { name: 'Dato’ Sagor', title: 'of the Perak River', suits: 'gunner', land: 'melayu', level: 28, robe: '#1f7f8a', brings: { weapon: 'dragonGun', armor: 'lacedArmour' }, story: 'A chief on the Perak River, who stood with Maharaja Lela in 1875.', look: 0x2110, stats: { might: 20, agility: 17, wit: 26, craft: 18 },
    gift: { name: 'Monsoon born', say: 'Hits {n}% harder in the rain.', key: 'rain', value: 0.16 }, flaw: { name: 'River legs', say: 'Walks 10% slower on dry land.', key: 'walk', value: -0.1 } },
  damak: { name: 'Rentap', title: 'of Bukit Sadok', suits: 'ninja', land: 'melayu', folk: 'iban', level: 30, robe: '#3f6b3a', brings: { weapon: 'sumpit', armor: 'shadowGarb' }, story: 'The Iban war leader who held the hilltop fort of Bukit Sadok for years.', look: 0x2000, stats: { might: 18, agility: 30, wit: 20, craft: 15 },
    gift: { name: 'Leaf step', say: 'Their squad moves {n}% faster.', key: 'pace', value: 0.16 }, flaw: { name: 'Hill dweller', say: 'Works 10% slower at a post.', key: 'workSpeed', value: -0.1 } },
  melati: { name: 'Tok Gajah', title: 'of Pulau Tawar', suits: 'cavalry', land: 'melayu', level: 32, robe: '#b8457c', brings: { weapon: 'lembingBayu', armor: 'lacedArmour', mount: 'gajah' }, story: 'A chief of Pahang and father of Mat Kilau. His name means Grandfather Elephant.', look: 0x2020, stats: { might: 24, agility: 20, wit: 22, craft: 18 },
    gift: { name: 'Grandfather Elephant', say: 'Their squad takes {n}% less harm from blades.', key: 'guard', value: 0.12 }, flaw: { name: 'Shares supper', say: 'Eats three meals a day. Two are for the elephant.', key: 'appetite', value: 2 } },
  waja: { name: 'Mat Salleh', title: 'the Fort Builder', suits: 'samurai', land: 'melayu', folk: 'sabah', level: 32, robe: '#7a3b2c', brings: { weapon: 'barong', armor: 'lacedArmour' }, story: 'His forts at Ranau and Tambunan were the strongest anyone had seen in Sabah.', look: 0x2310, stats: { might: 22, agility: 14, wit: 20, craft: 34 },
    gift: { name: 'Singing iron', say: 'Their squad’s weapons gain {n} attack.', key: 'attack', value: 6, plain: true }, flaw: { name: 'Heavy sleeper', say: 'Tires 10% faster.', key: 'stamina', value: -0.1 } },
  kesuma: { name: 'Hang Tuah', title: 'the Laksamana', suits: 'samurai', land: 'melayu', level: 40, robe: '#c99a24', brings: { weapon: 'keris', armor: 'stormPlate' }, story: 'The great hero of Melaka. The saying goes: the Malays shall never vanish from the world.', look: 0x2010, stats: { might: 36, agility: 30, wit: 28, craft: 22 },
    gift: { name: 'Master of silat', say: 'Their squad hits {n}% harder.', key: 'power', value: 0.22 }, flaw: { name: 'Loyal to the last', say: 'Their squad walks 5% slower. Nobody is left behind.', key: 'pace', value: -0.05 } },
  samudera: { name: 'Awang Samudera', title: 'the Harbour Master', suits: 'archer', land: 'melayu', level: 29, robe: '#2f6fa8', brings: { weapon: 'galeBow', armor: 'lacedArmour' }, story: 'Reads tomorrow’s wind in today’s gulls. One of the few across the sea who was never in a history book.', look: 0x2110, stats: { might: 17, agility: 26, wit: 24, craft: 20 },
    gift: { name: 'Harbour hands', say: 'Carries {n} more goods at a time.', key: 'haul', value: 8, plain: true }, flaw: { name: 'Sea legs', say: 'Walks 10% slower on dry land.', key: 'walk', value: -0.1 } },
  gagap: { name: 'Dato’ Siamang Gagap', title: 'of Seri Menanti', suits: 'ninja', land: 'melayu', level: 31, robe: '#8a5a2b', brings: { weapon: 'kerambit', armor: 'shadowGarb' }, story: 'A folk hero of Negeri Sembilan, who fought at Bukit Putus beside Tunku Antah.', look: 0x2000, stats: { might: 24, agility: 32, wit: 16, craft: 14 },
    gift: { name: 'Hill paths', say: 'Walks {n}% faster about the village.', key: 'walk', value: 0.25 }, flaw: { name: 'Hill dweller', say: 'Works 10% slower at a post.', key: 'workSpeed', value: -0.1 } },
  mashhor: { name: 'Syed Mashhor', title: 'of the Klang War', suits: 'samurai', land: 'melayu', level: 33, robe: '#d07a2a', brings: { weapon: 'keris', armor: 'lacedArmour' }, story: 'Commander of Raja Mahadi’s men in the long war for Klang.', look: 0x2210, stats: { might: 32, agility: 22, wit: 22, craft: 12 },
    gift: { name: 'Seven-year war', say: 'Tires {n}% slower.', key: 'stamina', value: 0.25 }, flaw: { name: 'Restless in peace', say: 'Works 10% slower at a post.', key: 'workSpeed', value: -0.1 } },
  siti: { name: 'Cik Siti Wan Kembang', title: 'of the Golden Deer', suits: 'cavalry', land: 'melayu', level: 34, robe: '#c24a86', brings: { weapon: 'lembingBayu', armor: 'lacedArmour', mount: 'mistStag' }, story: 'The warrior queen of Kelantan in legend. The deer in the story follows her still.', look: 0x2020, stats: { might: 24, agility: 26, wit: 32, craft: 14 },
    gift: { name: 'The queen rides', say: 'Their squad marches out with {n} more morale.', key: 'morale', value: 14, plain: true }, flaw: { name: 'Used to a palace', say: 'Works 15% slower at a post.', key: 'workSpeed', value: -0.15 } },
  wanAli: { name: 'Wan Mat Ali', title: 'the Laksamana of Kedah', suits: 'gunner', land: 'melayu', level: 34, robe: '#6f8f2e', brings: { weapon: 'dragonGun', armor: 'lacedArmour' }, story: 'Admiral of Kedah, who brought the war boats to the rising of 1838.', look: 0x2110, stats: { might: 24, agility: 20, wit: 28, craft: 24 },
    gift: { name: 'Full boats', say: 'Brings {n}% more soldiers.', key: 'men', value: 0.12 }, flaw: { name: 'Heavy tread', say: 'Their squad walks 10% slower.', key: 'pace', value: -0.1 } },
  nadim: { name: 'Hang Nadim', title: 'of old Johor', suits: 'militia', land: 'melayu', level: 37, robe: '#6a4fa0', brings: { weapon: 'tombak', armor: 'stormPlate' }, story: 'The laksamana who tried again and again to win Melaka back from the Portuguese.', look: 0x2010, stats: { might: 34, agility: 26, wit: 22, craft: 18 },
    gift: { name: 'Will not fall', say: 'Their squad has {n}% more health.', key: 'vigour', value: 0.2 }, flaw: { name: 'Old wounds', say: 'Tires 15% faster.', key: 'stamina', value: -0.15 } },
};
export const HERO_IDS = Object.keys(HEROES) as HeroId[];
/** Who may travel with a new clan. */
export const COMPANIONS: HeroId[] = ['okuma', 'shigure', 'kinu'];

export const giftTier = (level: number): number => TIER_LEVELS.filter((l) => level >= l).length;
/** How strong a hero's gift is at a level. */
export const giftWorth = (id: HeroId, level: number): number => HEROES[id].gift.value * TIER_WORTH[giftTier(level) - 1];
export function giftText(id: HeroId, level: number): string {
  const { gift } = HEROES[id];
  const n = giftWorth(id, level) * (gift.plain ? 1 : 100);
  return gift.say.replace('{n}', String(Math.round(n * 10) / 10));
}

const PERKS: (keyof Perks)[] = ['power', 'vigour', 'pace', 'reload', 'reach', 'missile', 'guard', 'backstab', 'charge', 'weatherproof', 'rain', 'duel', 'mend', 'aura', 'tactics', 'men'];
const isPerk = (key: string): key is keyof Perks => (PERKS as string[]).includes(key);

/** What a hero adds to one of the ordinary trait totals. */
export function heroTrait(v: Villager, key: keyof TraitDef): number {
  if (!v.hero) return 0;
  const { gift, flaw } = HEROES[v.hero];
  return (gift.key === key ? giftWorth(v.hero, v.level) : 0) + (flaw.key === key ? flaw.value : 0);
}

export function perksOf(v: Villager): Perks {
  const out: Perks = {};
  if (!v.hero) return out;
  const { gift, flaw } = HEROES[v.hero];
  if (isPerk(gift.key)) out[gift.key] = giftWorth(v.hero, v.level);
  if (isPerk(flaw.key)) out[flaw.key] = flaw.value;
  return out;
}

/** Heroes of the islands who have not joined this village. */
export const strangers = (state: GameState): HeroId[] => {
  const here = new Set(state.villagers.map((v) => v.hero));
  return HERO_IDS.filter((h) => !here.has(h) && !HEROES[h].land);
};

/** Turn a freshly made villager into a hero. */
export function becomeHero(v: Villager, id: HeroId): Villager {
  const def = HEROES[id];
  return { ...v, hero: id, name: def.name, look: def.look, level: def.level ?? v.level, traits: [], stats: { ...def.stats } };
}

/** What the heroes of Tanah Melayu were called in older saves. */
export const OLD_NAMES: Record<string, HeroId> = { 'Awang Samudera': 'awang', Damak: 'damak', 'Seri Melati': 'melati', 'Empu Waja': 'waja', 'Tun Kesuma': 'kesuma' };

const homeOf = (v: Pick<Villager, 'from'>): string | undefined => MELAYU_IDS.find((c) => CLANS[c].province === v.from);

/** Whose arms somebody's squad carries: those of the place they come from. */
export function armsOf(v: Pick<Villager, 'hero' | 'from'>): 'isles' | Folk {
  if (v.hero) return HEROES[v.hero].land ? HEROES[v.hero].folk ?? 'melayu' : 'isles';
  const home = homeOf(v);
  return home ? CLANS[home].folk ?? 'melayu' : 'isles';
}

/** Whose clothes somebody wears themselves. A few leaders were not of the people they led. */
export function folkOf(v: Pick<Villager, 'hero' | 'from' | 'name'>): 'isles' | Folk {
  const home = v.hero ? undefined : homeOf(v);
  return (home && CLANS[home].general === v.name && LEADERS[home].folk) || armsOf(v);
}
