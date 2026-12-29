import { PANGGUNG } from '../../../src/config/world.ts';
import type { Kawasan } from '../site.ts';

const ROW = { z: 5, path: { z: 9.9, x0: 0, x1: 28, width: 3.2 } } as const;
const HOMES = [
  [5.5, { w: 6, d: 4.4, roof: 'ijuk', stair: 'depan', bilik: PANGGUNG.bilik[0], mirror: false }],
  [14.6, { w: 5.5, d: 4.2, roof: 'genteng', stair: 'samping', bilik: PANGGUNG.bilik[1], mirror: true }],
  [23.6, { w: 6.4, d: 4.6, roof: 'ijuk', stair: 'depan', bilik: PANGGUNG.bilik[2], mirror: true }],
] as const;

const panggung: Kawasan = {
  finish: (s) => {
    for (const [x, spec] of HOMES) s.panggung(x, ROW.z, spec);
    const { path } = ROW;
    s.clearNature(path.x0, path.z - path.width, path.x1 - path.x0, path.width * 2).path(
      'path',
      path.width,
      [path.x0, path.z],
      [path.x1, path.z],
    );
  },
};

export default panggung;
