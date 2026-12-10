import { VectorBuilder, ellipse, roundedRect } from '../lib.ts';

const m = new VectorBuilder('sandbox', 40, 30);
m.shape({ kind: 'flowers', density: 0.22 })
  .shape({
    kind: 'plateau',
    points: roundedRect(2, 19, 10, 9, 1.2),
    height: 1,
    edge: 'slope',
    width: 2,
    edges: [{ edge: 'cliff', points: roundedRect(10.5, 17, 4, 13, 0.5) }],
  })
  .shape({ kind: 'plateau', points: roundedRect(4, 22, 5, 4, 0.8), height: 2, edge: 'cliff' })
  .shape({ kind: 'plateau', points: roundedRect(1.2, 4, 4, 5.5, 0.8), height: 0.7, edge: 'cliff' })
  .shape({
    kind: 'plateau',
    points: roundedRect(37.5, 10, 4, 4.5, 0.6),
    height: 1,
    edge: 'slope',
    width: 2,
    edges: [
      { edge: 'cliff', points: roundedRect(36, 11.4, 3, 3.8, 0.4) },
      { edge: 'cliff', points: roundedRect(38.8, 7, 4, 12, 0.4) },
    ],
  })
  .shape({ kind: 'patch', points: roundedRect(7, 10, 5, 2, 0.5), material: 'stone' })
  .shape({ kind: 'field', x: 23, y: 5, w: 9, h: 6 })
  .shape({
    kind: 'path',
    points: [
      [0, 16],
      [40, 16],
    ],
    width: 2,
    material: 'path',
  })
  .shape({
    kind: 'path',
    points: [
      [20, 0],
      [20, 30],
    ],
    width: 2,
    material: 'path',
  })
  .shape({
    kind: 'path',
    points: [
      [9.5, 11.5],
      [9.5, 15],
    ],
    width: 1.1,
    material: 'path',
  })
  .shape({ kind: 'pond', points: ellipse(31, 22, 4.4, 3.1, 0.06, 7), shore: 'sand' })
  .shape({
    kind: 'river',
    points: [
      [40.8, 13.3, 2, 0.35],
      [36.5, 13.5, 2.2, 0.35],
      [32, 13.2, 2.3, 0.4],
      [28.4, 13.5, 2.6, 0.6],
      [26.5, 15.2, 2.8, 0.7],
      [26.4, 17.4, 2.8, 0.7],
      [27.4, 19.4, 3, 0.65],
      [28.8, 20.9, 3, 0.6],
    ],
  })
  .shape({
    kind: 'river',
    points: [
      [31.2, 24.2, 2, 0.4],
      [30.4, 27, 2, 0.35],
      [31.4, 30.8, 2.2, 0.35],
    ],
  })
  .shape({ kind: 'hill', x: 36, z: 7, rx: 3.5, rz: 4, height: 1.3, flat: 0.2 })
  .shape({ kind: 'hill', x: 23, z: 26.5, rx: 2.5, rz: 2, height: -0.6, flat: 0.2 });
m.bridge(33.4, 18.5, 2, 7, 'concrete');
m.shape({
  kind: 'path',
  points: [
    [34.4, 16],
    [34.4, 30.5],
  ],
  width: 1.6,
  material: 'path',
});
m.prop('stairs', 13, 21, { w: 2, d: 2, dir: 'w', rise: 1 }).prop('stairs', 10, 24, { w: 2, d: 2, dir: 'w', rise: 1 });
m.object('spawn', 20.5, 17.5, { id: 'start' })
  .object('spawn', 9.5, 12, { id: 'depan_rumah' })
  .object('spawn', 16.5, 20.5, { id: 'bukit' })
  .prop('farmhouse', 9.5, 7, { rotation: 0 })
  .block(6.5, 4.6, 6, 4.8)
  .object('door', 9, 9.5, { targetArea: 'sandbox', targetSpawn: 'depan_rumah' }, 1, 0.5)
  .fence(23, 4.5, 32, 4.5)
  .fence(23, 11.5, 32, 11.5)
  .object('interact', 22, 8, { action: 'shipping_bin' }, 1, 1)
  .object('zone', 26.5, 18.8, { name: 'fishing:pond' }, 9, 6.4);
for (const [x, y, s] of [
  [2, 2, 1.2],
  [15, 3, 1],
  [16, 9, 0.9],
  [3, 12, 1.1],
  [36, 3, 1.3],
  [38.4, 9.4, 1],
  [17, 12.5, 0.9],
  [14, 23, 1.2],
  [24, 27, 1.1],
  [38, 27, 1.2],
  [5, 21, 1],
  [10, 26, 1.1],
  [38.5, 17.5, 1],
] as const)
  m.tree('tree', x + 0.5, y + 0.5, s);
for (const [x, y, color] of [
  [8.3, 12.2, 'merah_muda'],
  [8.6, 12.8, 'merah_muda'],
  [8.2, 13.4, 'putih'],
  [8.7, 14, 'merah_muda'],
  [10.7, 12.3, 'kuning'],
  [10.4, 12.9, 'kuning'],
  [10.8, 13.5, 'jingga'],
  [10.5, 14.1, 'kuning'],
] as const)
  m.decor('flower', x, y, { color, scale: 1.3 });
for (const [x, y] of [
  [32.45, 24.5],
  [32.7, 25.2],
] as const)
  m.decor('reed', x, y, { scale: 1.1 });
m.decor('lily', 29.6, 21.4, { bloom: true, scale: 1.2 });
m.decor('rock', 36, 22.6, { scale: 1.4 }).decor('rock', 36.5, 23.4).decor('rock', 25.6, 21.2, { scale: 1.2 });

export default m;
