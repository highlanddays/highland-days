import { ellipse, roundedRect, type Point } from '../lib.ts';
import type { Kawasan, Site } from '../site.ts';

interface Pool {
  x: number;
  z: number;
  rx: number;
  rz: number;
  seed: number;
  depth: number;
  open: readonly (readonly [number, number])[];
}

const LEVELS = [
  { height: 132, width: 18, ground: roundedRect(4, 30, 43, 32, 6) },
  { height: 134, width: 26, ground: roundedRect(7, 16, 37, 23, 5), front: 39, steps: 6, fall: [17.5, 15] },
  { height: 136, width: 26, ground: roundedRect(10, 4, 31, 18, 5), front: 22, steps: 6, fall: [18.5, 13] },
] as const;
const POOLS: readonly Pool[] = [
  {
    x: 25,
    z: 47.6,
    rx: 9,
    rz: 6.6,
    seed: 61,
    depth: 0.7,
    open: [
      [55, 125],
      [255, 285],
    ],
  },
  {
    x: 25,
    z: 29,
    rx: 6,
    rz: 5,
    seed: 62,
    depth: 0.65,
    open: [
      [-30, 35],
      [62, 118],
      [250, 290],
    ],
  },
  {
    x: 25,
    z: 14.6,
    rx: 4.6,
    rz: 3.6,
    seed: 63,
    depth: 0.6,
    open: [
      [-35, 30],
      [55, 125],
    ],
  },
];
const STREAMS: readonly Point[][] = [
  [
    [25, 14.6],
    [25, 18],
    [25, 22.4],
    [25, 26],
  ],
  [
    [25, 29],
    [25, 34],
    [25, 39.4],
    [25, 43],
  ],
];
const RIM_SHAPES = 6;
const TREES: readonly [number, number, number][] = [
  [2.4, 6.5, 1.1],
  [5.2, 2.2, 0.9],
  [8.6, 0.6, 1.15],
  [6.8, 6.2, 0.85],
  [20.5, 0.8, 1.05],
  [24, 2.6, 0.85],
  [36.4, 0.7, 1.15],
  [39.8, 3.2, 0.95],
  [43.5, 0.9, 0.9],
  [46.6, 6.2, 1.1],
  [44.9, 10.6, 0.85],
  [1.2, 19.6, 1.05],
  [3.6, 24.4, 0.9],
  [0.8, 30.2, 1.1],
  [48.2, 27.5, 1],
  [47.4, 33.6, 0.85],
  [2.2, 63.8, 1.05],
  [47.6, 64.2, 0.95],
];
const BUSHES: readonly [number, number, number][] = [
  [11.5, 8, 1],
  [13.2, 5.4, 0.9],
  [30.5, 4.8, 1],
  [37.5, 7.4, 1],
  [39.2, 10, 0.85],
  [9.5, 21.6, 0.95],
  [11.4, 23.4, 0.8],
  [9, 27.5, 0.8],
  [41.8, 21.5, 0.95],
  [42.6, 24, 0.8],
  [13.8, 41.2, 0.9],
  [15.4, 42.6, 1],
  [36, 41.8, 0.85],
  [42.8, 44.5, 1],
  [43.6, 47, 0.85],
  [5.2, 60.2, 0.9],
  [7, 61.6, 1],
  [33.5, 60.6, 0.85],
  [44.5, 59.5, 0.95],
];
const STONES: readonly [number, number, number, number][] = [
  [12.6, 42.8, 0.95, 2],
  [36.6, 43.4, 1.1, 1],
  [13.6, 24.9, 1.1, 3],
  [40.4, 25.2, 0.9, 2],
  [43.4, 45.6, 1.2, 0],
  [30.6, 62.2, 0.9, 1],
];

const terrace = (s: Site) => {
  for (const { height, width, ground, ...step } of LEVELS)
    s.shape({
      kind: 'plateau',
      carve: true,
      points: ground,
      height,
      edge: 'slope',
      width,
      ...('front' in step
        ? {
            edges: [
              { edge: 'slope', width: step.steps, points: roundedRect(-30, step.front - 2.5, 110, 70, 0.1) },
              { edge: 'cliff', points: roundedRect(step.fall[0], step.front - 6, step.fall[1], 12, 0.1) },
            ],
          }
        : {}),
    });
};

const rim = (s: Site, p: Pool) => {
  const count = Math.round((Math.PI * (p.rx + p.rz)) / 1.25);
  for (let i = 0; i < count; i++) {
    const deg = (i / count) * 360;
    if (p.open.some(([a, b]) => (deg >= a && deg <= b) || (deg - 360 >= a && deg - 360 <= b))) continue;
    const a = (deg * Math.PI) / 180;
    const wave = Math.sin(i * 2.4 + p.seed);
    const out = 0.45 + wave * 0.18;
    s.rock(p.x + Math.cos(a) * (p.rx + out), p.z + Math.sin(a) * (p.rz + out), 0.62 + (wave + 1) * 0.16, (i * 5 + p.seed) % RIM_SHAPES);
  }
};

const airpanas: Kawasan = {
  build: (s) => {
    terrace(s);
    for (const p of POOLS)
      s.shape({
        kind: 'pond',
        points: ellipse(p.x, p.z, p.rx, p.rz, 0.07, p.seed),
        shore: 'stone',
        shoreWidth: 1.5,
        depth: p.depth,
      }).object('spring', p.x, p.z, { type: 'hot', radius: Math.max(p.rx, p.rz) + 1 });
    for (const points of STREAMS)
      s.shape({ kind: 'river', points: points.map(([x, z]) => [x, z, 1.8, 0.35]), shore: 'stone', shoreWidth: 0.5 });
    s.path('stone', 2, [25, 64], [25, 56.5])
      .path('stone', 1.8, [25, 57], [35, 55], [39, 50], [39, 38], [36.5, 31], [35.5, 23], [34, 16])
      .path('stone', 1.4, [25, 57], [17, 58], [11, 57]);
    for (const p of POOLS) rim(s, p);
    s.panggung(10, 51.5, { w: 5, d: 4, roof: 'ijuk', stair: 'depan', bilik: '#c9a56b', mirror: false })
      .item('pos_ronda', 12.2, 31, 2.6, 2.2)
      .item('bench', 18, 57.6, 1.6, 0.6, { rotation: 180 })
      .item('bench', 32, 57.8, 1.6, 0.6, { rotation: 180 })
      .item('bench', 33.4, 28.5, 0.6, 1.6, { rotation: 90 })
      .item('bench', 33, 12.5, 0.6, 1.6, { rotation: 90 })
      .place('air_panas', 'place.airPanas', 25, 60.5);
    for (const [x, z, scale] of TREES) s.tree('pine', x, z, scale);
    for (const [x, z, scale, shape] of STONES) s.rock(x, z, scale, shape);
    for (const [x, z, scale] of BUSHES) s.prop('bush', x, z, { flowers: scale > 0.9, scale });
  },
};

export default airpanas;
