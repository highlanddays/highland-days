import { KAWASAN } from '../../../src/config/world.ts';
import lembang from '../kawasan/lembang.ts';
import { VectorBuilder, ellipse, roundedRect, type Point } from '../lib.ts';

const SIZE = 320;
const m = new VectorBuilder('bandung', SIZE, SIZE, { stream: true });

const WAVES: [number, number, number][] = [
  [2, 0.035, 0.6],
  [3, 0.05, 1.9],
  [5, 0.03, 4.1],
  [8, 0.015, 2.7],
];
const coast: Point[] = Array.from({ length: 120 }, (_, i): Point => {
  const a = (i / 120) * Math.PI * 2;
  const k = 1 + WAVES.reduce((s, [f, amp, ph]) => s + amp * Math.sin(f * a + ph), 0);
  return [160 + Math.cos(a) * 136 * k, 160 + Math.sin(a) * 140 * k];
});

m.shape({ kind: 'coast', points: coast })
  .shape({ kind: 'flowers', density: 0.16 })
  .shape({ kind: 'hill', x: 160, z: 46, rx: 42, rz: 24, height: 7, flat: 0.25 })
  .shape({ kind: 'hill', x: 70, z: 238, rx: 30, rz: 26, height: 4.5, flat: 0.3 })
  .shape({ kind: 'hill', x: 252, z: 98, rx: 22, rz: 18, height: 3 })
  .shape({
    kind: 'plateau',
    points: roundedRect(92, 62, 140, 66, 14, 6),
    height: 2,
    edge: 'slope',
    width: 10,
    edges: [{ edge: 'cliff', points: roundedRect(150, 120, 22, 14, 3) }],
  })
  .shape({
    kind: 'river',
    points: [
      [166, 107.5, 2.6, 0.5],
      [164, 118, 3.4, 0.55],
      [161, 132, 4.2, 0.7],
      [156, 152, 4.6, 0.8],
      [146, 176, 5, 0.85],
      [150, 204, 5.4, 0.9],
      [164, 230, 5.8, 1],
      [160, 258, 6.4, 1.1],
      [154, 284, 7, 1.2],
      [152, 312, 8, 1.4],
    ],
  })
  .shape({
    kind: 'river',
    points: [
      [86, 226, 2.2, 0.4],
      [104, 220, 2.6, 0.45],
      [124, 214, 3, 0.5],
      [153, 211, 3.4, 0.6],
    ],
  })
  .shape({ kind: 'pond', points: ellipse(112, 252, 12, 8, 0.08, 5), shore: 'sand' })
  .shape({ kind: 'pond', points: ellipse(132.5, 84.5, 4.5, 3, 0.1, 8), shore: 'grass', shoreWidth: 0.3 })
  .shape({
    kind: 'river',
    shore: 'grass',
    shoreWidth: 0.2,
    points: [
      [139.6, 80.45, 1, 0.35],
      [137.2, 82.2, 1, 0.35],
      [134.5, 84, 1.1, 0.35],
    ],
  })
  .shape({
    kind: 'path',
    points: [
      [189, 91],
      [190, 110],
      [186, 128],
      [182, 150],
      [166, 170],
      [196, 196],
      [226, 214],
    ],
    width: 4,
    material: 'asphalt',
  })
  .shape({
    kind: 'path',
    points: [
      [166, 170],
      [126, 168],
      [100, 164],
    ],
    width: 3,
    material: 'asphalt',
  })
  .shape({
    kind: 'path',
    points: [
      [126, 168],
      [112, 196],
      [96, 236],
    ],
    width: 2,
    material: 'path',
  })
  .shape({
    kind: 'path',
    points: [
      [196, 196],
      [200, 240],
      [206, 278],
    ],
    width: 2,
    material: 'path',
  })
  .shape({ kind: 'patch', points: roundedRect(158, 162, 20, 16, 3), material: 'paving' })
  .shape({ kind: 'patch', points: roundedRect(216, 206, 22, 18, 3), material: 'paving' })
  .shape({ kind: 'patch', points: roundedRect(92, 158, 16, 12, 2), material: 'stone' })
  .shape({ kind: 'field', x: 106, y: 84, w: 14, h: 10 })
  .shape({ kind: 'field', x: 196, y: 76, w: 12, h: 8 })
  .shape({ kind: 'field', x: 118, y: 228, w: 10, h: 7 });

const places: [string, string, number, number][] = [
  ['tangkuban', 'place.tangkuban', 160, 66],
  ['dago', 'place.dago', 190, 140],
  ['braga', 'place.braga', 170, 174],
  ['cihampelas', 'place.cihampelas', 102, 172],
  ['buahbatu', 'place.buahbatu', 224, 210],
  ['ciwidey', 'place.ciwidey', 96, 240],
  ['pantai', 'place.pantai', 208, 282],
];
m.include(lembang, KAWASAN.lembang.x, KAWASAN.lembang.z, KAWASAN.lembang.lift);
m.object('spawn', 168, 176, { id: 'start' });
for (const [id, text, x, z] of places) m.object('spawn', x, z, { id }).prop('sign', x + 2.5, z - 1.5, { text });

export default m;
