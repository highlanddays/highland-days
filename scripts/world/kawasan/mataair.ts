import { ellipse, type Point } from '../lib.ts';
import type { Kawasan } from '../site.ts';

export const POOL = { x: 22, z: 16.5, rx: 4.6, rz: 3.2, level: 157 } as const;
const BASIN = { x: 22, z: 11, rx: 1.7, rz: 1.3, level: 160 } as const;
const LIP = 13;
const ROCKS: readonly [number, number, number, number][] = [
  [20.1, 9.7, 1.5, 2],
  [22.2, 8.9, 1.8, 0],
  [24.2, 9.9, 1.4, 4],
  [19.6, 12, 1.3, 1],
  [24.5, 12.2, 1.35, 3],
  [17.6, 13.6, 1.2, 5],
  [26.6, 13.8, 1.25, 2],
  [16.4, 16.4, 1, 0],
  [27.8, 16.4, 0.95, 1],
  [17.6, 19.2, 0.8, 3],
  [26.4, 20.4, 0.75, 4],
  [19.2, 14.6, 0.7, 2],
  [24.9, 14.7, 0.65, 5],
];
const FERNS: readonly [number, number, number][] = [
  [18.2, 10.8, 1],
  [25.9, 11, 1.05],
  [21, 7.4, 1.1],
  [23.8, 7.8, 0.95],
  [15.6, 14.6, 0.9],
  [28.6, 14.8, 0.9],
  [16, 18.6, 0.8],
  [29.2, 17.8, 0.85],
];
const PINES: readonly [number, number, number][] = [
  [14.6, 9.2, 1.1],
  [17.4, 5.4, 1.2],
  [22.4, 3.8, 1.15],
  [27.6, 5.6, 1.1],
  [31, 9.6, 1],
  [11.4, 14.8, 1.05],
  [10.8, 21.4, 0.95],
  [34.4, 13.6, 0.9],
];
const TRAIL: readonly Point[] = [
  [59, 30],
  [54, 28.4],
  [46, 25.4],
  [37, 22.2],
  [30.4, 19],
];

const mataair: Kawasan = {
  build: (s) => {
    s.shape({
      kind: 'plateau',
      carve: true,
      points: ellipse(POOL.x, POOL.z, POOL.rx + 1.1, POOL.rz + 1.1, 0.06, 81),
      height: POOL.level,
      edge: 'slope',
      width: 3.4,
    })
      .shape({
        kind: 'plateau',
        carve: true,
        points: ellipse(BASIN.x, BASIN.z, BASIN.rx + 0.5, BASIN.rz + 0.7, 0.05, 82),
        height: BASIN.level,
        edge: 'slope',
        width: 1.8,
      })
      .shape({
        kind: 'pond',
        points: ellipse(BASIN.x, BASIN.z, BASIN.rx, BASIN.rz, 0.08, 82),
        shore: 'stone',
        shoreWidth: 0.6,
        depth: 0.45,
        spring: true,
      })
      .shape({
        kind: 'pond',
        points: ellipse(POOL.x, POOL.z, POOL.rx, POOL.rz, 0.1, 81),
        shore: 'stone',
        shoreWidth: 0.9,
        depth: 0.7,
      })
      .shape({
        kind: 'river',
        points: [
          [BASIN.x, BASIN.z, 1.6, 0.4, BASIN.level],
          [BASIN.x, LIP, 1.7, 0.4, POOL.level],
          [POOL.x, POOL.z - 1, 1.9, 0.5, POOL.level],
        ],
        shore: 'stone',
        shoreWidth: 0.5,
        valley: 1.6,
      })
      .path('path', 1.3, ...TRAIL)
      .item('bench', 30.8, 16.4, 0.6, 1.6, { rotation: 90 })
      .place('mata_air', 'place.mataAir', 31.5, 19.4);
    for (const [x, z, scale, shape] of ROCKS) s.rock(x, z, scale, shape);
    for (const [x, z, scale] of FERNS) s.prop('bush', x, z, { flowers: false, scale });
    for (const [x, z, scale] of PINES) s.tree('pine', x, z, scale);
  },
};

export default mataair;
