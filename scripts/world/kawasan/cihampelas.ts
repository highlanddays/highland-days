import { roundedRect } from '../lib.ts';
import type { Kawasan } from '../site.ts';

const cihampelas: Kawasan = {
  build: (s) =>
    s
      .shape({ kind: 'patch', points: roundedRect(2, 10, 16, 12, 2), material: 'paving' })
      .reserve(2, 10, 16, 12, 2)
      .place('cihampelas', 'place.cihampelas', 12, 24)
      .house(14, 4, 5, 4, { wall: 'plaster', wallColor: '#f2d0a4', roof: 'hip', roofColor: '#3f6e9a', windows: 2, awning: '#c9473d' })
      .house(22, 4, 5, 4, { wall: 'plaster', wallColor: '#cfe2f0', roof: 'flat', roofColor: '#5a7f9a', windows: 2, awning: '#3f8f4a' })
      .house(30, 5, 4.5, 4, { wall: 'brick', roof: 'gable', roofColor: '#8e2f2a', windows: 1, floors: 2 }),
};

export default cihampelas;
