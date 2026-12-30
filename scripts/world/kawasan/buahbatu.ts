import { TENDA } from '../../../src/config/world.ts';
import { VectorBuilder, ellipse } from '../lib.ts';
import type { Kawasan } from '../site.ts';

const URBAN = 0.25;
const m = new VectorBuilder('buahbatu', 44, 34);
m.patchRect('paving', -1, 10, 46, 2, URBAN)
  .patchRect('asphalt', -1, 12, 46, 4, URBAN)
  .patchRect('paving', -1, 16, 46, 2, URBAN)
  .patchRect('paving', 20, 18, 2, 17, URBAN)
  .patchRect('paving', -1, 24, 46, 1, URBAN)
  .patchRect('paving', -1, 32, 32, 1, URBAN)
  .shape({
    kind: 'flowers',
    points: [
      [31, 26],
      [43, 26],
      [43, 33],
      [31, 33],
    ],
    density: 0.55,
  })
  .shape({
    kind: 'path',
    points: [
      [31.4, 28.5],
      [42.6, 28.5],
    ],
    width: 1,
    material: 'path',
  })
  .shape({
    kind: 'path',
    points: [
      [36.5, 26],
      [36.5, 33],
    ],
    width: 1,
    material: 'path',
  })
  .shape({ kind: 'pond', points: ellipse(40, 30.6, 2.3, 1.5, 0.1, 3), shore: 'grass', shoreWidth: 0.2 });
m.object('spawn', 21, 19.5, { id: 'buahbatu' })
  .object('spawn', 6, 30.9, { id: 'depan_rumah_pemain' })
  .object('spawn', 13, 10.6, { id: 'depan_warung' })
  .object('spawn', 36.5, 27, { id: 'taman' })
  .object('road', 0, 12, { sidewalk: 2 }, 44, 4)
  .object('zone', 31, 26, { name: 'park:taman_kompleks' }, 12, 7)
  .object('npc_anchor', 12, 17.2, { id: 'pedagang_batagor' });

m.building(5, 7.5, 5, 4, {
  wall: 'brick',
  floors: 2,
  roof: 'flat',
  roofColor: '#7a4a2a',
  awning: '#3b2a20',
  sign: 'sign.kopi',
  signStyle: 'hanging',
  signColor: '#3b2a20',
  windows: 2,
  trim: '#e8dcc2',
  doorColor: '#2f2620',
})
  .building(
    12,
    7.5,
    5,
    4,
    {
      wall: 'bamboo',
      roof: 'gable',
      zinc: true,
      awning: '#3f8f4a',
      sign: 'sign.warungSunda',
      signStyle: 'painted',
      signColor: '#3f6e4a',
      windows: 2,
      trim: '#7a4a28',
    },
    { targetArea: 'warung_buahbatu', targetSpawn: 'pintu' },
  )
  .building(18.5, 7.8, 4, 3.6, {
    wall: 'plaster',
    wallColor: '#bfe0ef',
    roof: 'flat',
    roofColor: '#3f7fc4',
    sign: 'sign.laundry',
    signStyle: 'banner',
    signColor: '#3f7fc4',
    windows: 1,
  })
  .building(24, 7.8, 4, 3.6, {
    wall: 'plaster',
    wallColor: '#f6c9d3',
    roof: 'hip',
    roofColor: '#8e2f2a',
    awning: '#d9534a',
    sign: 'sign.konter',
    signStyle: 'neon',
    signColor: '#d9534a',
    windows: 1,
  })
  .building(30, 7.5, 5, 4, {
    wall: 'plaster',
    wallColor: '#fde6a6',
    roof: 'gable',
    roofColor: '#3f6e9a',
    awning: '#f2994a',
    sign: 'sign.seblak',
    signStyle: 'banner',
    signColor: '#d9534a',
    windows: 2,
    shutters: '#3f6e9a',
  })
  .building(37.5, 7, 6, 5, {
    wall: 'plaster',
    wallColor: '#d9c2e8',
    floors: 2,
    roof: 'hip',
    roofColor: '#5a4a7a',
    windows: 3,
    trim: '#f4f1ea',
    doorColor: '#5a4a7a',
  });

m.building(
  6,
  27.3,
  7,
  4.5,
  {
    wall: 'plaster',
    wallColor: '#fbe3c8',
    floors: 2,
    roof: 'hip',
    roofColor: '#c9473d',
    porch: true,
    ac: true,
    shutters: '#4f8a5a',
    windows: 3,
    trim: '#ffffff',
    doorColor: '#6b4223',
  },
  { targetArea: 'rumah_pemain', targetSpawn: 'pintu' },
)
  .building(14, 27.3, 6, 4.5, {
    wall: 'plaster',
    wallColor: '#cfe8d0',
    roof: 'shed',
    window: 'kupu',
    canopy: true,
    roofColor: '#4a6a3a',
    windows: 2,
    trim: '#f4f1ea',
    shutters: '#6b4223',
  })
  .building(26, 27.3, 6, 4.5, {
    bars: true,
    wall: 'brick',
    roof: 'hip',
    roofColor: '#6b6f78',
    windows: 2,
    porch: true,
    trim: '#e8dcc2',
    window: 'kupu',
  })
  .building(5.5, 21, 6, 4.5, {
    plan: 'ell',
    window: 'lebar',
    wall: 'plaster',
    wallColor: '#f2f0c4',
    roof: 'gable',
    roofColor: '#b5583d',
    windows: 2,
    trim: '#ffffff',
  })
  .building(13.5, 21, 6, 4.5, {
    wall: 'plaster',
    wallColor: '#e3d3f0',
    floors: 2,
    roof: 'flat',
    roofColor: '#9a8fb0',
    windows: 2,
    trim: '#3b3f45',
    doorColor: '#3b3f45',
    window: 'lebar',
    canopy: true,
  })
  .building(28, 21, 7, 4.5, {
    wall: 'planks',
    roof: 'hip',
    roofColor: '#2f4a5a',
    windows: 3,
    trim: '#f4f1ea',
    window: 'krepyak',
    doorColor: '#6b4223',
  })
  .building(37.5, 21, 6, 4.5, {
    plan: 'twin',
    mirror: true,
    floors: 2,
    wall: 'plaster',
    wallColor: '#fcd3b4',
    roof: 'gable',
    roofColor: '#6b4223',
    windows: 1,
    trim: '#ffffff',
    window: 'kupu',
  });

for (const [x0, x1, y] of [
  [2, 5, 31.6],
  [7, 10, 31.6],
  [10.5, 13, 31.6],
  [15, 18, 31.6],
  [22.5, 25, 31.6],
  [27, 30, 31.6],
  [2, 3.45, 23.8],
  [5, 9, 23.8],
  [10, 13, 23.8],
  [14.5, 17, 23.8],
  [24, 27.5, 23.8],
  [29, 31.5, 23.8],
  [34, 38.05, 23.8],
  [39.6, 41, 23.8],
] as const)
  m.fence(x0, y, x1, y, 'wall');
m.fence(31, 25.5, 31, 33, 'bamboo').fence(43, 25.5, 43, 33, 'bamboo');

m.item('sign', 1.2, 17.4, 0.4, 0.4, { text: 'sign.buahbatu', style: 'street' })
  .item('sign', 34, 25.6, 1.6, 0.3, { text: 'sign.tamanKompleks' })
  .cart(12, 17.1, { color: '#c62828', label: 'sign.batagor', rotation: 180 })
  .cart(33, 10.9, { color: '#2f5f8a', label: 'sign.cilok' })
  .item('pos_ronda', 42.3, 8.2, 2.6, 2.2)
  .solid('bench', 34, 29.5, 1)
  .solid('bench', 39, 27.2, 1)
  .solid('pot', 1.85, 30.3, 0.5, { flower: '#e04a5a' })
  .solid('pot', 10.2, 30.6, 0.5, { flower: '#f2c94c' })
  .solid('pot', 3.5, 10.6, 0.5, { flower: '#f6f0ff' })
  .solid('pot', 28.4, 10.6, 0.5, { flower: '#e04a5a' });
for (const x of [3, 14.6, 23, 33, 43]) m.solid('street_lamp', x, 17.6, 0.3);
const poles = [8.6, 15.5, 21.3, 27.2, 35.6];
for (const x of poles) m.solid('power_pole', x, 10.4, 0.3);
poles.slice(1).forEach((x, i) => m.prop('power_line', (x + (poles[i] ?? x)) / 2, 10.4, { length: x - (poles[i] ?? x) }));
for (const [x, y, s] of [
  [2, 2, 1.1],
  [9, 1.5, 1],
  [16, 2.5, 1.2],
  [22, 1.5, 1],
  [28, 2.5, 1.1],
  [34, 1.5, 1.2],
  [41, 2.5, 1],
  [33, 31.5, 1.2],
  [42, 27, 1],
  [18.5, 32.5, 0.9],
] as const)
  m.tree('tree', x, y, s);
for (const [x, y, f] of [
  [10.5, 25.8, '#e04a5a'],
  [17.5, 25.8, ''],
  [23, 25.8, '#f6f0ff'],
  [33, 22.6, '#f2c94c'],
  [41.5, 25.8, ''],
  [37.5, 31.8, '#e04a5a'],
] as const)
  m.prop('bush', x, y, { flowers: f });
for (const [model, x, y, s] of [
  ['bamboo', 12.5, 2.2, 1],
  ['bamboo', 38, 2, 1.1],
  ['banana', 10.25, 28.6, 0.9],
  ['banana', 18.6, 29.6, 1],
  ['banana', 32.8, 20.2, 1],
] as const)
  m.tree(model, x, y, s);
export const jalan: Kawasan = {
  finish: (s) =>
    s
      .tenda(-12.7, 8, -90, { label: 'sign.pecelLele', terpal: TENDA.terpal[0], mirror: false, seed: 41 })
      .tenda(-12.7, 20.5, -90, { label: 'sign.nasiGoreng', terpal: TENDA.terpal[3], mirror: true, seed: 42 }),
};
export default m;
