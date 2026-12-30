/**
 * Where everything lies on the two campaign maps. Places are given by longitude and latitude,
 * so they fall where they really are; tools/make-atlas.py draws the coasts with the same sums.
 */
import type { Land } from './types';

/** Size of each map in the units `at` uses. */
export const SHEET: Record<Land, [number, number]> = { isles: [100, 112], melayu: [100, 52] };

export const jp = (lon: number, lat: number): [number, number] => [((lon - 128.4) / 17.6) * 100, ((45.8 - lat) / 13.87) * 100];
/** The sea between the peninsula and Borneo is drawn 3.2 degrees narrower. */
export const my = (lon: number, lat: number): [number, number] => [(((lon > 107 ? lon - 3.2 : lon) - 99.2) / 17.2) * 100, ((8.2 - lat) / 17.2) * 100];

/** Higo, in the middle of Kyushu. */
export const HOME_AT = jp(130.85, 32.7);
/** Where the ship to Tanah Melayu waits on the home map. */
export const FAR_SHORE = jp(137.6, 31.9);

/** The modern prefectures and states that make up each province. */
export const COUNTIES: Record<string, string[]> = {
  home: ['Kumamoto'],
  sagiri: ['Saga', 'Nagasaki'], tobikuma: ['Miyazaki'], isohama: ['Kagoshima'], kurosame: ['Fukuoka'], hinokawa: ['Oita'],
  amagiri: ['Shimane', 'Tottori'], umikaze: ['Ehime'], ishimori: ['Hiroshima', 'Yamaguchi'], yamabuki: ['Okayama'], kazehaya: ['Kochi'], shiranami: ['Tokushima', 'Kagawa'],
  tsukigata: ['Hyogo'], raimei: ['Wakayama'], akagane: ['Nara'], hoshimi: ['Kyoto'], murasame: ['Shiga'], onibi: ['Mie'], kagerou: ['Osaka'],
  shimotsuki: ['Ishikawa', 'Toyama', 'Fukui'], tatsumaki: ['Shima'], hagoromo: ['Shizuoka'], kuzunoha: ['Gifu'], nagareboshi: ['Nagano'],
  enjin: ['Miyagi', 'Fukushima', 'Yamagata', 'Iwate', 'Akita'], arakumo: ['Yamanashi'], gekkou: ['Aichi'], fubuki: ['Hokkaido', 'Aomori'], tenrai: ['Niigata'],
  kokuten: ['Tokyo', 'Kanagawa', 'Saitama', 'Chiba', 'Ibaraki', 'Tochigi', 'Gunma'],
  kualaBayu: ['Perak', 'Kedah', 'Perlis', 'Pulau Pinang'], rimbaSakti: ['Sarawak'], padangSeroja: ['Kelantan', 'Terengganu', 'Pahang'], bukitHalilintar: ['Sabah'],
  kotaPurnama: ['Melaka', 'Johor', 'Negeri Sembilan', 'Selangor'],
};

/** Smaller names written on the map for finding your way. They are not places to march on. */
export const STATES: { name: string; at: [number, number] }[] = [
  { name: 'Perlis', at: my(100.0, 6.75) }, { name: 'Kedah', at: my(100.75, 5.95) }, { name: 'P. Pinang', at: my(99.85, 5.55) }, { name: 'Terengganu', at: my(103.25, 4.75) },
  { name: 'Pahang', at: my(102.75, 3.65) }, { name: 'Selangor', at: my(100.85, 3.2) }, { name: 'N. Sembilan', at: my(101.15, 2.6) }, { name: 'Johor', at: my(103.45, 1.95) },
];

/** Sea lanes that must bend round a coast: the point they pass through. */
export const SEA_LANES: Record<string, [number, number]> = { 'enjin shimotsuki': jp(137.9, 38.9) };

/** Two mountains everybody knows. */
export const PEAKS: Record<Land, [number, number]> = { isles: jp(138.73, 35.36), melayu: my(116.56, 6.07) };

/** What the provinces were called when the islands were invented. Older saves still say so. */
export const OLD_PLACES: Record<string, string> = {
  Reedmere: 'sagiri', Fernhollow: 'tobikuma', Shellstrand: 'isohama', 'Blackrain Ford': 'kurosame', 'Cedar Steps': 'hinokawa', 'Mist Terrace': 'amagiri', 'Gull Point': 'umikaze',
  Stonegrove: 'ishimori', Goldbroom: 'yamabuki', 'Windward Pass': 'kazehaya', 'White Breakers': 'shiranami', 'Moon Weir': 'tsukigata', Thunderfell: 'raimei', 'Copper Hollow': 'akagane',
  Starwatch: 'hoshimi', 'Drizzle Down': 'murasame', 'Foxfire Fen': 'onibi', Frostmoor: 'shimotsuki', 'Heathaze Plain': 'kagerou', 'Whirl Strait': 'tatsumaki', 'Feather Cape': 'hagoromo',
  Vinegate: 'kuzunoha', 'Fallstar Heights': 'nagareboshi', 'Ember Crags': 'enjin', Stormshelf: 'arakumo', 'Silver Court': 'gekkou', Snowveil: 'fubuki', Heavenfall: 'tenrai', 'The Obsidian Court': 'kokuten',
  'Kuala Bayu': 'kualaBayu', 'Rimba Sakti': 'rimbaSakti', 'Padang Seroja': 'padangSeroja', 'Bukit Halilintar': 'bukitHalilintar', 'Kota Purnama': 'kotaPurnama',
};
