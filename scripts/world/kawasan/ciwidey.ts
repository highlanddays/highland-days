import type { Point } from '../lib.ts';
import type { Kawasan } from '../site.ts';

const FARMHOUSES: Point[] = [
  [18, 6],
  [36, 9],
  [46, 18],
];

const ciwidey: Kawasan = {
  build: (s) => {
    s.place('ciwidey', 'place.ciwidey', 6, 10);
    for (const [x, z] of FARMHOUSES) s.item('farmhouse', x, z, 5, 4).reserve(x - 2.5, z - 2, 5, 4, 2.5);
  },
};

export default ciwidey;
