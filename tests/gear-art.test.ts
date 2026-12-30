import { describe, expect, it } from 'vitest';
import { GEAR, GEAR_IDS } from '../src/game/data';
import { drawArmour, drawWeapon, hasPicture } from '../src/render/gearArt';
import { drawMount } from '../src/render/proceduralMounts';
import { drawPet } from '../src/render/proceduralPets';

const print = (id: string): string => {
  const { slot } = GEAR[id];
  const { px } = slot === 'weapon' ? drawWeapon(id) : slot === 'armor' ? drawArmour(id) : slot === 'mount' ? drawMount(id, 0) : drawPet(id, 0);
  return `${px.w}x${px.h}:${[...px.data].join()}`;
};

describe('pictures of gear', () => {
  it('draws every piece, and no two alike', () => {
    for (const id of GEAR_IDS) {
      if (GEAR[id].slot === 'weapon') expect(hasPicture(id), id).toBe(true);
      expect(/[1-9]/.test(print(id).split(':')[1]), id).toBe(true);
    }
    expect(new Set(GEAR_IDS.map(print)).size).toBe(GEAR_IDS.length);
  });
});
