import type { Kawasan } from '../site.ts';

const dago: Kawasan = {
  build: (s) =>
    s
      .place('dago', 'place.dago', 6, 6)
      .house(
        12,
        12,
        6,
        4.5,
        { wall: 'plaster', wallColor: '#f4e3c6', roof: 'hip', roofColor: '#9b3b2f', windows: 2, porch: true },
        { targetArea: 'kos_a', targetSpawn: 'pintu' },
      )
      .house(13, 21, 5, 4, { wall: 'plaster', wallColor: '#dfe9d6', roof: 'gable', roofColor: '#4a6b8a', windows: 2 })
      .object('spawn', 12, 15.6, { id: 'depan_kos_a' }),
};

export default dago;
