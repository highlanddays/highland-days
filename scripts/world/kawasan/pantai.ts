import { TENDA } from '../../../src/config/world.ts';
import type { Kawasan } from '../site.ts';

const PIER = { x: 17.9, z: 27.2, angle: Math.atan2(0.92, 0.4), length: 10.5, width: 1.8 } as const;
const HUT = { wall: 'bamboo', roof: 'gable', zinc: true, windows: 1, trim: '#7a4a28' } as const;
const BOATS = [
  ['fishing', 6.4, 2.2, 4],
  ['row', 8.7, -1.8, -8],
] as const;

const pantai: Kawasan = {
  build: (s) =>
    s
      .place('pantai', 'place.pantai', 22, 26)
      .house(28, 18, 4.5, 3.5, { ...HUT })
      .house(6, 6, 4.5, 3.5, { ...HUT }),
  finish: (s) => {
    s.tenda(12.6, 25.4, -21, { label: 'sign.seafood', terpal: TENDA.terpal[1], mirror: false, seed: 43 })
      .tenda(7.4, 27.4, -21, { label: 'sign.esKelapa', terpal: TENDA.terpal[2], mirror: true, seed: 44 })
      .fisherStall(22.3, 21.1, -21, 'nelayan_pantai', { label: 'sign.tokoPancing', seed: 45 })
      .pier(PIER.x, PIER.z, PIER.angle, PIER.length, PIER.width);
    const [dx, dz] = [Math.cos(PIER.angle), Math.sin(PIER.angle)];
    for (const [style, along, side, turn] of BOATS)
      s.prop('boat', PIER.x + dx * along - dz * side, PIER.z + dz * along + dx * side, {
        style,
        rotation: Math.round((PIER.angle * 180) / Math.PI) + turn,
      });
  },
};

export default pantai;
