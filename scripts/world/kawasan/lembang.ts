import { VectorBuilder, ellipse, roundedRect, type Point } from '../lib.ts';

const m = new VectorBuilder('lembang', 48, 36);
const INSIDE = [
  {
    edge: 'cliff' as const,
    points: [
      [-4, 0],
      [48, 0],
      [48, 36],
      [-4, 36],
    ] as Point[],
  },
];
const line = (material: string, width: number, ...points: Point[]) => m.shape({ kind: 'path', points, width, material });
m.shape({ kind: 'flowers', density: 0.1 })
  .shape({
    kind: 'plateau',
    points: [
      [-3, -3],
      [20.5, -3],
      [20.5, 7.2],
      [20.2, 8],
      [19.5, 8.45],
      [18.6, 8.5],
      [14.6, 8.5],
      [14, 8.3],
      [13.5, 7.85],
      [12.8, 7.55],
      [11.8, 7.5],
      [-3, 7.5],
    ],
    height: 1,
    edge: 'slope',
    width: 4,
    edges: INSIDE,
  })
  .shape({ kind: 'plateau', points: roundedRect(-3, -3, 19.5, 6.5, 1.2), height: 2, edge: 'slope', width: 4, edges: INSIDE })
  .shape({ kind: 'plateau', points: roundedRect(27, -3, 24, 10.5, 1.5), height: 1, edge: 'slope', width: 4, edges: INSIDE })
  .shape({ kind: 'plateau', points: roundedRect(34, -3, 17, 6.5, 1.2), height: 2, edge: 'slope', width: 4, edges: INSIDE })
  .patchRect('dirt', 21, -1, 6, 9)
  .patchRect('dirt', 3, 21, 19, 1)
  .patchRect('dirt', 29, 28, 16, 7)
  .shape({ kind: 'field', x: 4, y: 23, w: 4, h: 6 })
  .shape({ kind: 'field', x: 10, y: 23, w: 4, h: 6 })
  .shape({ kind: 'field', x: 16, y: 23, w: 4, h: 6 })
  .shape({ kind: 'hill', x: 38, z: 4.5, rx: 7, rz: 3.8, height: 1.4, flat: 0.2 })
  .shape({ kind: 'hill', x: 3.3, z: 13.2, rx: 2.6, rz: 2.2, height: 0.9 })
  .shape({ kind: 'hill', x: 21.5, z: 14, rx: 2.8, rz: 3, height: 1.2, flat: 0.2 })
  .shape({ kind: 'hill', x: 43.7, z: 12, rx: 3.6, rz: 3.5, height: 1.2, flat: 0.2 })
  .shape({ kind: 'pond', points: ellipse(15, -0.7, 1.3, 1, 0.1, 21), shore: 'grass', shoreWidth: 0.2 })
  .shape({
    kind: 'river',
    shore: 'grass',
    shoreWidth: 0.2,
    points: [
      [15, -0.7, 2, 0.35],
      [15, 3, 2, 0.35],
      [15, 6, 2, 0.35],
      [16, 9.9, 2.2, 0.4],
    ],
  })
  .shape({ kind: 'pond', points: ellipse(16.7, 10.4, 2.3, 1.5, 0.08, 4), shore: 'sand', shoreWidth: 0.7 })
  .shape({
    kind: 'river',
    shore: 'grass',
    shoreWidth: 0.2,
    points: [
      [14.9, 9.5, 1, 0.4],
      [13.9, 8.8, 0.8, 0.35],
      [8, 8.35, 0.9, 0.35],
      [3, 8.5, 1.1, 0.35],
      [-1, 8.45, 1.1, 0.35],
    ],
  })
  .shape({ kind: 'pond', points: ellipse(25.9, 1.4, 1.1, 0.9, 0.1, 22), shore: 'grass', shoreWidth: 0.2 })
  .shape({
    kind: 'river',
    shore: 'grass',
    shoreWidth: 0.2,
    points: [
      [26, 1.4, 2, 0.4],
      [26, 10, 2, 0.45],
      [26, 19, 2.2, 0.5],
      [25.6, 27.8, 2.2, 0.5],
    ],
  })
  .shape({ kind: 'pond', points: ellipse(25, 30, 3, 2.3, 0.08, 9), shore: 'sand' })
  .shape({
    kind: 'river',
    shore: 'grass',
    shoreWidth: 0.2,
    points: [
      [25.6, 32.2, 2.2, 0.5],
      [26, 37, 2.2, 0.5],
    ],
  });
line('path', 2, [24, -1], [24, 20]);
line('path', 2, [-1, 19], [49, 19]);
line('path', 1, [9.5, 16], [9.5, 18]);
line('path', 1.2, [10.5, 5.7], [19.8, 5.7], [20.6, 4], [24, 4]);
line('path', 1, [36.5, 15.3], [36.5, 18]);
line('path', 1, [11.5, 20], [11.5, 22]);
line('path', 1, [31.5, 20], [31.5, 27]);
line('path', 1, [31, 26.5], [37, 26.5]);

m.object('spawn', 23.5, 21.5, { id: 'lembang' })
  .object('spawn', 9.5, 17, { id: 'depan_toko_bibit' })
  .object('spawn', 36.5, 16.8, { id: 'depan_rumah_asep' })
  .object('spawn', 36.5, 26.6, { id: 'depan_kandang' })
  .object('spawn', 11.5, 21.5, { id: 'kebun' })
  .object('zone', 0, 7.9, { name: 'fishing:curug' }, 18.8, 3.8)
  .object('zone', 4, 23, { name: 'farm:kebun_warga' }, 16, 6)
  .object('npc_anchor', 33.5, 16.5, { id: 'kang_asep_rumah' })
  .object('npc_anchor', 11, 16.5, { id: 'kang_asep_toko' });

m.building(
  9.5,
  13,
  6,
  4.5,
  {
    wall: 'plaster',
    wallColor: '#d6e8b8',
    roof: 'hip',
    roofColor: '#3f6e4a',
    awning: '#3f8f4a',
    sign: 'sign.tokoBibit',
    signColor: '#3f6e4a',
    windows: 2,
    trim: '#f4f1ea',
  },
  { targetArea: 'toko_bibit', targetSpawn: 'pintu' },
)
  .building(
    36.5,
    12.5,
    6,
    5,
    {
      wall: 'planks',
      roof: 'julang',
      roofColor: '#7a3b2e',
      porch: true,
      shutters: '#4f8a5a',
      windows: 2,
      trim: '#e8dcc2',
      doorColor: '#5a341b',
    },
    { targetArea: 'rumah_kang_asep', targetSpawn: 'pintu' },
  )
  .building(
    37,
    23.5,
    8,
    4.5,
    {
      wall: 'planks',
      roof: 'gable',
      zinc: true,
      windows: 3,
      trim: '#a63a32',
      doorColor: '#a63a32',
      sign: 'sign.peternakan',
      signStyle: 'painted',
      signColor: '#a63a32',
    },
    { targetArea: 'kandang_sapi', targetSpawn: 'pintu', doorX: -0.5 },
  );

m.bridge(24.6, 18, 2.8, 2, 'wood').bridge(13.4, 5, 3.2, 1.4, 'wood');
m.prop('stairs', 21.5, 4, { w: 2, d: 2, dir: 'w', rise: 1 })
  .prop('stairs', 10.5, 4.5, { w: 2, d: 2, dir: 'n', rise: 1 })
  .prop('stairs', 30, 8.5, { w: 2, d: 2, dir: 'n', rise: 1 })
  .prop('stairs', 46.5, 4.5, { w: 2, d: 2, dir: 'n', rise: 1 });
m.fence(3, 22.5, 10.5, 22.5)
  .fence(12.5, 22.5, 21, 22.5)
  .fence(3, 22.5, 3, 30)
  .fence(21, 22.5, 21, 30)
  .fence(3, 30, 21, 30)
  .fence(29, 27.5, 35.5, 27.5)
  .fence(37.5, 27.5, 45, 27.5)
  .fence(29, 27.5, 29, 35)
  .fence(45, 27.5, 45, 35)
  .prop('strawberry_plot', 6, 26, { cols: 3, rows: 5 })
  .item('sign', 7.5, 21.6, 1.8, 0.3, { text: 'sign.kebunWarga' })
  .item('sign', 46.2, 17.2, 1.4, 0.3, { text: 'sign.lembang' })
  .item('sign', 30, 25.2, 1.6, 0.3, { text: 'sign.susuMurni' })
  .object('interact', 13, 21, { action: 'board:kebun_warga' }, 1, 1)
  .item('bulletin_board', 13.5, 21.7, 2.1, 0.45, { label: 'sign.kebunWarga' });
for (const [x, y] of [
  [31, 30],
  [33, 33],
  [42, 30],
  [40, 33.5],
] as const)
  m.solid('haystack', x, y, 2.2);
m.solid('haystack', 43.2, 22.6, 2.2)
  .solid('pot', 7, 15.8, 0.5, { flower: '#f2c94c' })
  .solid('pot', 12, 15.8, 0.5, { flower: '#e04a5a' })
  .solid('bench', 41.2, 16.3, 1)
  .item('warung', 29.6, 15.4, 3, 3, { label: 'sign.warung' })
  .rock(19, 33, 1.3)
  .rock(27, 31.5)
  .rock(2, 33, 1.1);
const poles = [4, 13, 22, 32, 43.2];
for (const x of poles) m.solid('power_pole', x, 17.3, 0.3);
poles.slice(1).forEach((x, i) => m.prop('power_line', (x + (poles[i] ?? x)) / 2, 17.3, { length: x - (poles[i] ?? x) }));
for (const [x, y, s] of [
  [2, 2, 1.3],
  [6, 1.5, 1.1],
  [10, 2.5, 1.2],
  [3, 6, 1],
  [8, 6.5, 1.1],
  [17, 4.2, 1],
  [18, 2, 1.2],
  [18, 6.5, 0.9],
  [29, 2, 1.1],
  [32, 6, 1],
  [36, 2, 1.3],
  [40, 1.5, 1.2],
  [44, 2.5, 1.1],
  [38, 6.5, 1],
  [43, 6.5, 0.9],
  [47.2, 1.2, 1.2],
  [1.5, 11, 1],
  [46, 11, 1.1],
  [1.5, 27, 1],
  [46.5, 25, 1],
] as const)
  m.tree('pine', x, y, s);
for (const [x, y, s] of [
  [27, 15.6, 1.1],
  [28, 12, 1],
  [28.8, 23, 1],
  [21.5, 33.5, 1.2],
] as const)
  m.tree('tree', x, y, s);
for (const [model, x, y, s] of [
  ['bamboo', 22.6, 26, 1],
  ['bamboo', 46.3, 22.5, 1.1],
  ['banana', 13.9, 13.4, 1],
  ['banana', 32, 13, 0.9],
  ['banana', 41.2, 12, 1],
] as const)
  m.tree(model, x, y, s);
for (const [x, y, f] of [
  [5, 16, '#f6f0ff'],
  [14.5, 16, ''],
  [33.2, 15.6, '#e04a5a'],
  [42.5, 13, ''],
  [28, 21.5, '#f2c94c'],
  [1.5, 21, ''],
] as const)
  m.prop('bush', x, y, { flowers: f });
export default m;
