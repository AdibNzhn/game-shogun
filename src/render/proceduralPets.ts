/** The companions who follow people about, each drawn as itself. They face right. */
import { hex, Pixels, shade } from './pixels';
import type { RGB } from './pixels';
import type { Drawn } from './proceduralBuildings';

const INK: RGB = hex('#2c1f1f');
/** These keep to the air. */
export const FLIERS: Record<string, number> = { oldCrow: 24, ringedHawk: 36 };

export function drawPet(kind: string, step: number): Drawn {
  const px = new Pixels(30, 26);
  const s = step ? 1 : 0;
  const ground = 22;
  /** Four legs in stride. */
  const legs = (xs: number[], top: number, c: RGB, wide = 2): void => xs.forEach((x, i) => {
    const d = i % 2 ? s : -s;
    px.rect(x + d, top, wide, ground - top, shade(c, i < 2 ? 0.7 : 0.95));
  });
  const eye = (x: number, y: number): void => px.rect(x, y, 1, 1, INK);
  switch (kind) {
    case 'shibaPup': {
      const c = hex('#dd8a3e'), cream = hex('#fff0d2');
      legs([8, 15, 10, 17], 18, c);
      px.rect(7, 13, 13, 6, c);
      px.rect(9, 17, 9, 2, cream);
      // The tail curls over the back.
      px.rect(5, 10, 3, 4, c);
      px.rect(6, 9, 4, 2, cream);
      px.rect(17, 7, 7, 7, c);
      px.rect(20, 10, 6, 4, cream);
      px.rect(17, 5, 2, 3, shade(c, 0.8));
      px.rect(22, 5, 2, 3, c);
      px.rect(25, 10, 2, 2, INK);
      px.rect(17, 14, 6, 1, hex('#d8352c'));
      eye(22, 9);
      break;
    }
    case 'calicoCat': {
      const white = hex('#fff8ea'), orange = hex('#e08a3a'), black = hex('#4a4048');
      legs([9, 15, 11], 18, white);
      px.rect(8, 14, 11, 5, white);
      px.rect(9, 14, 4, 3, orange);
      px.rect(14, 14, 3, 2, black);
      px.rect(6, 13, 2, 3, black);
      px.rect(16, 8, 8, 7, white);
      px.rect(16, 8, 3, 3, orange);
      px.rect(22, 8, 2, 2, black);
      px.rect(16, 6, 2, 2, orange);
      px.rect(22, 6, 2, 2, black);
      eye(21, 11);
      px.rect(23, 12, 1, 1, hex('#e58a8a'));
      // One paw goes up at customers.
      px.rect(20, 15 - s * 2, 2, 5, white);
      px.rect(20, 15 - s * 2, 3, 2, white);
      px.rect(17, 15, 5, 1, hex('#d8352c'));
      px.rect(19, 16, 1, 1, hex('#f2cb3d'));
      break;
    }
    case 'tanukiKit': {
      const c = hex('#94775a'), dark = hex('#40332d'), pale = hex('#ead9bd');
      legs([9, 16, 11, 18], 18, dark);
      px.blob(14, 15, 7, 5, [shade(c, 1.2), c, shade(c, 0.8)]);
      px.rect(3, 14, 6, 4, c);
      px.rect(5, 14, 2, 4, dark);
      px.rect(2, 14, 2, 4, dark);
      px.rect(17, 8, 8, 7, pale);
      px.rect(17, 8, 8, 2, c);
      px.rect(19, 10, 5, 3, dark);
      px.rect(17, 6, 2, 2, dark);
      px.rect(23, 6, 2, 2, dark);
      px.rect(25, 12, 2, 2, INK);
      px.rect(22, 11, 1, 1, hex('#ffffff'));
      // A leaf on the head, for luck and for mischief.
      px.rect(19, 5, 4, 2, hex('#6faa3c'));
      px.rect(22, 4, 2, 1, hex('#8fce4e'));
      break;
    }
    case 'boarPiglet': {
      const c = hex('#a8734a');
      legs([8, 15, 10, 17], 18, shade(c, 0.8));
      px.blob(13, 15, 7, 5, [shade(c, 1.15), c, shade(c, 0.8)]);
      for (const y of [12, 14, 16]) px.rect(8, y, 9, 1, hex('#f0d9a8'));
      px.rect(17, 11, 7, 7, c);
      px.rect(23, 13, 3, 4, hex('#e8a090'));
      px.rect(25, 14, 1, 2, INK);
      px.rect(17, 9, 3, 3, shade(c, 0.75));
      eye(21, 13);
      px.rect(5, 12 + s, 1, 3, c);
      break;
    }
    case 'wolfPup': {
      const c = hex('#8d97a8'), white = hex('#f4f7fb');
      legs([8, 17, 10, 19], 17, c);
      px.rect(7, 11, 15, 6, c);
      px.rect(9, 16, 11, 2, white);
      px.rect(7, 11, 13, 1, shade(c, 0.65));
      px.line(6, 12, 2, 15 + s, c, 3);
      px.rect(1, 16 + s, 3, 2, white);
      px.rect(18, 5, 7, 8, c);
      px.rect(21, 9, 7, 3, shade(c, 1.2));
      px.rect(27, 9, 2, 2, INK);
      px.rect(18, 2, 2, 4, white);
      px.rect(23, 2, 2, 4, white);
      px.rect(23, 7, 1, 1, hex('#ffd23f'));
      px.rect(18, 12, 5, 2, white);
      break;
    }
    case 'springMonkey': {
      const c = hex('#b98a62'), face = hex('#e0574a');
      px.rect(11 - s, 18, 3, 4, shade(c, 0.75));
      px.rect(16 + s, 18, 3, 4, c);
      px.blob(14, 15, 5, 5, [shade(c, 1.2), c, shade(c, 0.8)]);
      px.blob(17, 8, 6, 5, [hex('#dcb58c'), shade(c, 1.1), c]);
      px.rect(17, 7, 5, 5, face);
      px.rect(18, 11, 4, 2, hex('#f0937f'));
      eye(18, 8);
      eye(21, 8);
      px.line(18, 14, 23, 13 - s * 3, c, 2);
      px.rect(23, 12 - s * 3, 3, 3, hex('#f2a23a'));
      px.rect(8, 16, 2, 2, c);
      break;
    }
    case 'bearCub': {
      const c = hex('#6b4a37'), tan = hex('#d9ae7c');
      legs([7, 16, 10, 18], 17, c, 3);
      px.blob(13, 14, 9, 6, [shade(c, 1.25), c, shade(c, 0.75)]);
      px.blob(21, 9, 6, 5, [shade(c, 1.25), c, shade(c, 0.85)]);
      px.rect(16, 3, 3, 3, c);
      px.rect(22, 3, 3, 3, c);
      px.rect(23, 10, 5, 3, tan);
      px.rect(27, 10, 1, 2, INK);
      eye(22, 8);
      // The pale moon on its chest.
      px.line(17, 15, 21, 16, hex('#fff0d2'));
      break;
    }
    case 'oldCrow':
    case 'ringedHawk': {
      const hawk = kind === 'ringedHawk';
      const c = hawk ? hex('#9b6d42') : hex('#3b3a4c');
      const tip = hawk ? hex('#5a3a24') : hex('#6b6f96');
      px.rect(8, 13, 12, 4, c);
      px.rect(4, 14, 5, 2, shade(c, 0.8));
      if (hawk) { px.rect(4, 14, 1, 2, hex('#f4e6c8')); px.rect(6, 14, 1, 2, hex('#f4e6c8')); }
      px.rect(18, 10, 5, 5, hawk ? hex('#f4e6c8') : c);
      if (hawk) px.rect(18, 10, 5, 2, c);
      px.rect(23, 12, 3, 2, hawk ? hex('#f2b53a') : hex('#8b8478'));
      px.rect(21, 11, 1, 1, hawk ? INK : hex('#ffffff'));
      px.rect(10, 16, 7, 1, hawk ? hex('#f4e6c8') : shade(c, 1.3));
      // Wings up, then down.
      for (let i = 0; i < 9; i++) {
        const y = step ? 14 + i : 12 - i;
        px.rect(10 - (i >> 1), y, 8 - (i >> 1), 1, i > 5 ? tip : shade(c, step ? 0.8 : 1.2));
      }
      if (hawk) px.rect(13, 17, 1, 2, hex('#f2cb3d'));
      break;
    }
  }
  px.outline(INK, 0.6);
  return { px, ax: 14, ay: ground };
}
