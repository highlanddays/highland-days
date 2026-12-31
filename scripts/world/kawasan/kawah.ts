import { ellipse, roundedRect } from '../lib.ts';
import type { Kawasan, Site } from '../site.ts';

const C = { x: 50, z: 45 } as const;
const RIM = { height: 232, width: 34, rx: 47, rz: 41 } as const;
const KNOLLS = [
  { x: 24, z: 19, rx: 11, rz: 7, height: 234.5, width: 50 },
  { x: 79, z: 21, rx: 11, rz: 8, height: 233.5, width: 50 },
] as const;
const DECK = { x: 27, z: 78, w: 46, d: 21.5, height: 228, width: 14 } as const;
const SHELF = { x: 35, z: 73, w: 30, d: 5.5, height: 226.2, width: 3 } as const;
const WALL = { height: 221, rx: 38, rz: 29 } as const;
const FLOOR = { height: 219, width: 8, rx: 30, rz: 20 } as const;
const POOLS = [
  { x: 50, z: 44.5, rx: 19, rz: 11, seed: 71, depth: 0.9 },
  { x: 25.6, z: 51.2, rx: 1.9, rz: 1.5, seed: 72, depth: 0.4 },
  { x: 74.4, z: 39.4, rx: 2.2, rz: 1.6, seed: 73, depth: 0.4 },
] as const;
const ROCKS: readonly [number, number, number, number][] = [
  [30, 38.6, 1.3, 0],
  [33.4, 57, 0.9, 3],
  [41.2, 59.4, 1.2, 2],
  [59.4, 59, 0.8, 1],
  [67.2, 54.6, 1.4, 4],
  [70.8, 46.4, 0.9, 3],
  [66.6, 33.4, 1, 5],
  [57.4, 29.8, 1.3, 2],
  [44.2, 29.6, 0.9, 0],
  [34.2, 32, 1.1, 1],
  [27.2, 45.8, 0.8, 4],
];
const RIM_ROCKS: readonly [number, number, number, number][] = [
  [29.6, 79.8, 1.4, 2],
  [23.6, 84.6, 0.9, 0],
  [71.2, 79.4, 1.3, 1],
  [74, 77, 0.8, 3],
  [8.4, 60.2, 1.2, 4],
  [91.6, 57, 1.3, 0],
  [12.4, 33, 1.1, 2],
  [88.8, 34.6, 1, 5],
];
const SHRUBS: readonly [number, number, number][] = [
  [31.4, 88.4, 1],
  [29.8, 91.2, 0.85],
  [68.8, 87.6, 0.95],
  [70.6, 90.4, 0.8],
  [22.6, 78.2, 0.9],
  [78.4, 74.8, 0.9],
  [15.2, 71.4, 0.8],
  [85.2, 69.6, 0.85],
];
const PINES: readonly [number, number, number][] = [
  [26.4, 97.2, 0.8],
  [22.4, 93.4, 0.95],
  [75.8, 95.6, 0.85],
  [79.8, 91.8, 0.75],
];

const relief = (s: Site) => {
  s.shape({
    kind: 'plateau',
    carve: true,
    points: ellipse(C.x, C.z, RIM.rx, RIM.rz, 0.08, 31),
    height: RIM.height,
    edge: 'slope',
    width: RIM.width,
  });
  for (const k of KNOLLS)
    s.shape({
      kind: 'plateau',
      carve: true,
      points: ellipse(k.x, k.z, k.rx, k.rz, 0.14, 32),
      height: k.height,
      edge: 'slope',
      width: k.width,
    });
  s.shape({
    kind: 'plateau',
    carve: true,
    points: roundedRect(DECK.x, DECK.z, DECK.w, DECK.d, 5),
    height: DECK.height,
    edge: 'slope',
    width: DECK.width,
  })
    .shape({
      kind: 'plateau',
      carve: true,
      points: roundedRect(SHELF.x, SHELF.z, SHELF.w, SHELF.d, 2),
      height: SHELF.height,
      edge: 'slope',
      width: SHELF.width,
    })
    .shape({
      kind: 'plateau',
      carve: true,
      points: ellipse(C.x, C.z, WALL.rx, WALL.rz, 0.05, 33),
      height: WALL.height,
      edge: 'cliff',
      width: 0.9,
    })
    .shape({
      kind: 'plateau',
      carve: true,
      points: ellipse(C.x, C.z, FLOOR.rx, FLOOR.rz, 0.06, 34),
      height: FLOOR.height,
      edge: 'slope',
      width: FLOOR.width,
    });
};

const kawah: Kawasan = {
  build: (s) => {
    relief(s);
    s.shape({ kind: 'patch', points: ellipse(C.x, C.z, 43, 34, 0.12, 35), material: 'dirt', soft: 3 })
      .shape({ kind: 'patch', points: ellipse(C.x, C.z, 40, 31, 0.05, 33), material: 'cliff', soft: 1.2 })
      .shape({ kind: 'patch', points: ellipse(C.x, C.z, 29, 19, 0.12, 36), material: 'dirt', soft: 4 })
      .shape({ kind: 'patch', points: roundedRect(38, 81.4, 24, 11, 2), material: 'paving' });
    for (const p of POOLS)
      s.shape({ kind: 'pond', points: ellipse(p.x, p.z, p.rx, p.rz, 0.1, p.seed), shore: 'sand', shoreWidth: 1.2, depth: p.depth }).object(
        'spring',
        p.x,
        p.z,
        { type: 'crater', radius: Math.max(p.rx, p.rz) + 0.8 },
      );
    s.fence(36, 76.6, 64, 76.6)
      .item('bench', 43, 83.4, 1.6, 0.6, { rotation: 180 })
      .item('bench', 57, 83.4, 1.6, 0.6, { rotation: 180 })
      .item('warung', 33, 87, 3, 3, { label: 'sign.warung' })
      .item('pos_ronda', 67, 86.4, 2.6, 2.2);
    for (const [x, z, scale, shape] of [...ROCKS, ...RIM_ROCKS]) s.rock(x, z, scale, shape);
    for (const [x, z, scale] of PINES) s.tree('pine', x, z, scale);
    for (const [x, z, scale] of SHRUBS) s.prop('bush', x, z, { flowers: false, scale });
  },
};

export default kawah;
