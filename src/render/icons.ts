/** 12x12 interface icons drawn from character maps. */
import type { GoodId } from '../game/types';

const INK: Record<string, string> = {
  '.': '', k: '#2c1f1f', w: '#ffffff', c: '#efe6d0', y: '#ffd24a', o: '#d9922b', r: '#c8392f', R: '#8f2620', g: '#6fae3a', G: '#3f7a34',
  b: '#4f8fd0', B: '#2b4377', n: '#a0713f', N: '#5e3d24', s: '#c3ced8', S: '#76818e', p: '#f2a7ba', P: '#9a5aa8', t: '#dcb866', T: '#a5803c',
};

const ART: Record<string, string> = {
  rice: '......yy....|.....yoyy...|....yoyyo...|....yyoyy...|...yoyyo.y..|...yyoy.yo..|....yo..y...|....g..g....|....gg.g....|.....ggg....|.....ggg....|......g.....',
  tea: '............|......gg....|....ggGgg...|...gGgggGg..|.gg.gGgGg...|gGgg.gGg.gg.|gGgGgggg.gGg|.gGg.gG.gGg.|..gg.gGgGg..|.....gggg...|.....G......|............',
  soy: '............|...ggg......|..gtttg.....|..gtGtgg....|..gttttgg...|...ggtGttg..|....ggtttg..|......gtGtg.|.......gttg.|........gg..|............|............',
  buckwheat: '............|....w.w.....|...wcwcw....|....wcw.w...|.....g.wcw..|..w..g..w...|.wcw.gg.g...|..w.ggg.g...|...g..ggg...|....g.gg....|.....gg.....|.....g......',
  wood: '............|.......nnn..|.....nnnnNn.|...nnnnnNnn.|.ttnnnnNnnn.|tTTtnnNnnn..|tTtTtNnnn...|tTTTtnnn....|.tTTtnn.....|..ttt.......|............|............',
  ore: '............|............|....SSSS....|...SsoSSS...|..SsSSSoSS..|..SSSoSSSSk.|.SoSSSSsSSk.|.SSSSoSSSkk.|.kSSSSSoSk..|..kkkkkkk...|............|............',
  polishedRice: '............|...wwww.....|..wwwcww....|.wwcwwwcw...|.wwwwcwww...|rrrrrrrrrr..|rRrrrrrrRr..|.rrrrrrrr...|.RrrrrrrR...|..RRRRRR....|...cccc.....|............',
  soba: '........nn..|.......nn...|......nn....|..tTtTnTt...|.TtTtTtTtT..|BBBBBBBBBBB.|BbBBBBBBBbB.|.BBBBBBBBB..|.BBBBBBBBB..|..BBBBBBB...|....ccc.....|............',
  miso: '............|...kkkkk....|..nnnnnnn...|..NNNNNNN...|.nnnnnnnnn..|.nccccccnn..|.ncNNcNcnn..|.nccccccnn..|.nnnnnnnnn..|..NNNNNNN...|...nnnnn....|............',
  sake: '.....ww.....|....wccw....|....wBBw....|.....ww.....|....wccw....|...wccccw...|..wccccccw..|..wcBBBccw..|..wccccccw..|..wccccccw..|...wccccw...|....wwww....',
  planks: '............|......tttt..|...tttTTTtt.|ttttTTtttTT.|tTTtttTTTttn|.ttTTTtttTTn|.nttttTTTttn|.TTnttttTTT.|.ttTTnttttn.|..tttTTnn...|...ttt......|............',
  iron: '............|............|............|...ssssss...|..sSSSSSSs..|.sssssssss..|.SSSSSSSSS..|...ssssssss.|..sSSSSSSSs.|.ssssssssss.|.SSSSSSSSSS.|............',
  tools: '.SSSS.......|SsssSS......|SssssnS.....|.SssSnn.....|..SS..nn....|.......nn...|........nn..|.........nn.|..........nn|...........n|............|............',
  blades: '..........ww|.........wss|........wss.|.......wss..|......wss...|.....wss....|.y..wss.....|..yyss......|..Byy.......|.BB.yy......|BB..........|B...........',
  plates: '............|.rr......rr.|.rRr.rr.rRr.|.rrrrRRrrrr.|..rRRRRRRr..|..yyyyyyyy..|..rrrrrrrr..|..RRRRRRRR..|..yyyyyyyy..|..rrrrrrrr..|...RRRRRR...|............',
  coins: '............|...oooooo...|..oyyyyyyo..|.oyyoooyyyo.|.oyo...oyyo.|.oyo...oyyo.|.oyo...oyyo.|.oyyoooyyyo.|..oyyyyyyo..|...oooooo...|............|............',
  renown: '............|r...........|rrrrrrrrr...|rRrrrwrrrr..|r.rrwwwrrrr.|r..rrwrrrr..|r...rrrrr...|r...........|N...........|N...........|N...........|N...........',
  insight: '............|.NNNNNNNNNN.|..cccccccc..|..ckkkckkc..|..cccccccc..|..ckckkkkc..|..cccccccc..|..ckkkckcc..|..cccccccc..|.NNNNNNNNNN.|............|............',
  people: '............|...kkk......|..kkkkk.....|..kccck.kk..|..cccc.kkkk.|...cc..kcck.|..bbbb..cc..|.bbBbbbrrrr.|.bbBbb.rRrr.|.bbBbb.rRrr.|..BBB..rRr..|............',
  food: '............|............|.....ww.....|....wwww....|...wwwwww...|...wwwwww...|..wwwwwwww..|..wwBBBBww..|.wwwBBBBwww.|.wwwBBBBwww.|..wwBBBBww..|............',
  happy: '............|..rr...rr...|.rrrr.rrrr..|.rprrrrrrr..|.rrrrrrrrr..|..rrrrrrr...|...rrrrr....|....rrr.....|.....r......|............|............|............',
  sad: '............|...bbbbb....|..bwwwwwb...|.bwwwwwwwb..|.bwkwwwkwb..|.bwwwwwwwb..|.bwwkkkwwb..|.bwkwwwkwb..|..bwwwwwb...|...bbbbb....|............|............',
  blocked: '............|....rrrr....|..rrwwwwrr..|..rwwwwrrr..|.rwwwwrrwwr.|.rwwwrrwwwr.|.rwwrrwwwwr.|.rwrrwwwwwr.|..rrrwwwwr..|..rrwwwwrr..|....rrrr....|............',
  road: '............|.kkkkkkkkkk.|.kttttttttk.|.ktNttttNtk.|.kttttttttk.|.kkkkkkkkkk.|.....NN.....|.....NN.....|.....NN.....|.....NN.....|............|............',
  nobody: '............|...kkkkkk...|..kwwwwwwk..|.kwwwrrwwwk.|.kwwwrrwwwk.|.kwwwrrwwwk.|.kwwwwwwwwk.|.kwwwrrwwwk.|..kwwwwwwk..|...kkwkkk...|.....kwk....|......k.....',
  hammer: '............|..SSSSSS....|.SsssssSS...|.SssssssSS..|.SSSnnSSS...|....nn......|....nn......|....nn......|....nn......|....nn......|....nn......|............',
  trade: '............|......kkk...|.....k...k..|...tttttttt.|..tTtttttTt.|.ttttttttttt|.tttrrrttttt|.tttrwrttttt|.tttrrrttttt|.TtttttttttT|..TTTTTTTTT.|............',
  map: '............|cc...ccc..cc|cgccccbccccc|cggcccbbcccc|cgggccbbcrcc|ccggccbccccc|cccgcbbccccc|cccccbbcggcc|cccccbccgggc|cc..cccc..cc|............|............',
  book: '............|.BBBBB.BBBB.|.BcccccccccB|.BckkckcckcB|.BcccccccccB|.BckckkckkcB|.BcccccccccB|.BckkkckccB.|.BcccccccccB|.BBBBBcBBBBB|............|............',
  boots: '............|....G.......|...GGG...G..|..GGGGG.GGG.|...GGG.GGGGG|..GGGGG.GGG.|.GGGGGGGGGGG|....N..GGG..|....N...N...|..tttttttt..|.ttt....tttt|............',
  gear: '............|....SSS.....|.S..SsS..S..|.SSSsssSSS..|..SssssssS..|SSssSSSssSS.|SssS...SssS.|SSssSSSssSS.|..SssssssS..|.SSSsssSSS..|.S..SsS..S..|....SSS.....',
  sword: '..........ww|.........wsS|........wsS.|.......wsS..|......wsS...|.....wsS....|.y..wsS.....|..yysS......|..ryy.......|.rr.yy......|rr..........|r...........',
  heart: '............|..rr...rr...|.rrrr.rrrr..|.rprrrrrrr..|.rrrrrrrrr..|..rrrrrrr...|...rrrrr....|....rrr.....|.....r......|............|............|............',
  sun: '............|.....o......|..o..o..o...|...yyyyy....|...yyyyy....|.oyyyyyyyoo.|...yyyyy....|...yyyyy....|..o..o..o...|.....o......|............|............',
  cloud: '............|............|.....www....|...wwwwww...|..wwwwwwww..|.wwwwwwwwww.|.ssssssssss.|............|..b..b..b...|.b..b..b....|............|............',
  snow: '............|.....w......|..w..w..w...|...w.w.w....|....www.....|.wwwwwwwww..|....www.....|...w.w.w....|..w..w..w...|.....w......|............|............',
  fog: '............|............|...ssssssss.|............|.ssssssss...|............|...ssssssss.|............|.ssssssss...|............|............|............',
  wind: '............|......www...|.....w...w..|.........w..|.wwwwwwww...|............|.wwwwwwwwww.|...........w|......w...w.|.......www..|............|............',
  pause: '............|............|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|..ccc..ccc..|............|............',
  play: '............|............|...cc.......|...cccc.....|...cccccc...|...cccccccc.|...cccccccc.|...cccccc...|...cccc.....|...cc.......|............|............',
};

export type IconId = GoodId | 'coins' | 'renown' | 'insight' | 'people' | 'food' | 'happy' | 'sad' | 'blocked' | 'road' | 'nobody' | 'hammer' | 'trade' | 'map' | 'book' | 'boots' | 'gear' | 'sword' | 'heart' | 'sun' | 'cloud' | 'snow' | 'fog' | 'wind' | 'pause' | 'play';

const images = new Map<string, HTMLCanvasElement>();

export function iconImage(id: string): HTMLCanvasElement {
  const known = images.get(id);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  (ART[id] ?? ART.nobody).split('|').forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = INK[row[x]];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  images.set(id, canvas);
  return canvas;
}

const urls = new Map<string, string>();
export function iconUrl(id: string): string {
  const known = urls.get(id);
  if (known) return known;
  const made = iconImage(id).toDataURL();
  urls.set(id, made);
  return made;
}

/** A round family crest: a quarter pattern grown from the clan's name and mirrored. */
export function crestUrl(name: string, colour: string): string {
  const key = `crest:${name}:${colour}`;
  const known = urls.get(key);
  if (known) return known;
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 17;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const dot = (x: number, y: number, c: string): void => {
    ctx.fillStyle = c;
    for (const [px, py] of [[x, y], [-x, y], [x, -y], [-x, -y]]) ctx.fillRect(8 + px, 8 + py, 1, 1);
  };
  const arms = 3 + ((h >>> 3) & 3);
  const turn = ((h >>> 7) & 3) * 0.4;
  const core = 1 + ((h >>> 11) & 1);
  for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) {
    const r = Math.hypot(x, y);
    if (r > 8.4) continue;
    if (r > 7.2) { dot(x, y, '#2c1f1f'); continue; }
    const petal = Math.cos(Math.atan2(y, x) * arms + turn) * 2.1 + 4.1;
    dot(x, y, r < core || (r < petal && r > core + 1) || (r > 6.1 && (h >>> 13) & 1) ? '#fff6e0' : colour);
  }
  const made = canvas.toDataURL();
  urls.set(key, made);
  return made;
}
