import { BLOK, DARATAN, KAWASAN, PANTAI_LAMA } from '../../../src/config/world.ts';
import { BLOK_IDS, anchorIn, within, type BlokId } from '../blok.ts';
import { Isi, type Grove, type Lot } from '../isi.ts';
import airpanas from '../kawasan/airpanas.ts';
import braga from '../kawasan/braga.ts';
import buahbatu, { jalan } from '../kawasan/buahbatu.ts';
import cihampelas from '../kawasan/cihampelas.ts';
import ciwidey from '../kawasan/ciwidey.ts';
import dago from '../kawasan/dago.ts';
import kos from '../kawasan/kos.ts';
import lembang from '../kawasan/lembang.ts';
import mataair, { POOL } from '../kawasan/mataair.ts';
import panggung from '../kawasan/panggung.ts';
import pantai from '../kawasan/pantai.ts';
import kawah from '../kawasan/kawah.ts';
import tangkuban from '../kawasan/tangkuban.ts';
import { drawStream, dressStream, groundOf, planStream, type Course } from '../sungai.ts';
import { VectorBuilder, ellipse, roundedRect, type Point } from '../lib.ts';
import { Keepout, inDisc, scatter } from '../scatter.ts';
import { Site, type Anchor, type Kawasan } from '../site.ts';

const SIZE = 2240;
const m = new VectorBuilder('bandung', SIZE, SIZE, { stream: true });
const plot = () => new VectorBuilder('bandung', 320, 320);
const blok: Record<BlokId, VectorBuilder> = { lembang: plot(), dago: plot(), ciwidey: plot(), buahbatu: plot(), kota: plot() };
const p = blok.kota;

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

type Line = [number, number, number, number][];
const RIVER: Line = [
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
];
const BRANCH: Line = [
  [86, 226, 2.2, 0.4],
  [104, 220, 2.6, 0.45],
  [124, 214, 3, 0.5],
  [153, 211, 3.4, 0.6],
];
const DITCH: Line = [
  [139.6, 80.45, 1, 0.35],
  [137.2, 82.2, 1, 0.35],
  [134.5, 84, 1.1, 0.35],
];
const RIVERS: [BlokId, Line, boolean][] = [
  ['kota', RIVER, false],
  ['kota', BRANCH, false],
  ['lembang', DITCH, true],
  ['lembang', [...RIVER.slice(0, 3), [157, 148, 4.4, 0.8]], false],
];
const PONDS: {
  in: BlokId;
  x: number;
  z: number;
  rx: number;
  rz: number;
  seed: number;
  grass?: boolean;
  fresh?: boolean;
  spring?: boolean;
}[] = [
  { in: 'ciwidey', x: 112, z: 252, rx: 12, rz: 8, seed: 5 },
  { in: 'lembang', x: 132.5, z: 84.5, rx: 4.5, rz: 3, seed: 8, grass: true },
  { in: 'kota', x: 85, z: 226.6, rx: 2, rz: 1.6, seed: 23, grass: true, spring: true },
  { in: 'lembang', x: 154, z: 154, rx: 15, rz: 9, seed: 51, fresh: true },
  { in: 'kota', x: 166, z: 106.5, rx: 3, rz: 2.4, seed: 52, grass: true, fresh: true, spring: true },
];
const OLD_ROADS: { points: Point[]; width: number }[] = [
  {
    points: [
      [189, 91],
      [190, 110],
      [186, 128],
      [182, 150],
      [166, 170],
      [196, 196],
      [205, 210],
    ],
    width: 4,
  },
  {
    points: [
      [166, 170],
      [126, 168],
      [100, 164],
    ],
    width: 3,
  },
  {
    points: [
      [126, 168],
      [112, 196],
      [96, 236],
    ],
    width: 2,
  },
  {
    points: [
      [196, 196],
      [200, 240],
      [203.4, 275],
      [204, 281.8],
    ],
    width: 2,
  },
];
const FIELDS: [BlokId, number, number, number, number][] = [
  ['lembang', 106, 84, 14, 10],
  ['lembang', 196, 76, 12, 8],
  ['ciwidey', 118, 228, 10, 7],
  ['kota', 44, 160, 9, 7],
  ['kota', 104, 272, 10, 7],
  ['kota', 256, 186, 10, 7],
  ['lembang', 122, 110, 9, 6],
];

const spot = (id: BlokId, x: number, z: number): Point => [x + BLOK[id].dx, z + BLOK[id].dz];
const ROADS: { points: Point[]; width: number; material: string }[] = [
  {
    points: [
      spot('lembang', 189, 91),
      spot('lembang', 190, 110),
      spot('lembang', 187, 128),
      [1092, 606],
      [1124, 640],
      [1118, 676],
      [1066, 700],
      [1046, 732],
      [1074, 766],
      [1092, 792],
      spot('dago', 190, 110),
      spot('dago', 186, 128),
      spot('dago', 182, 150),
      [1060, 890],
      [1042, 930],
      [1060, 966],
      spot('kota', 189, 91),
      spot('kota', 190, 110),
      spot('kota', 186, 128),
      spot('kota', 182, 150),
      spot('kota', 166, 170),
      spot('kota', 196, 196),
      spot('kota', 230, 206),
      [1186, 1112],
      [1240, 1090],
      [1300, 1100],
      [1336, 1132],
      spot('buahbatu', 196, 196),
      spot('buahbatu', 205, 210),
    ],
    width: 4,
    material: 'asphalt',
  },
  { points: [spot('kota', 166, 170), spot('kota', 126, 168), spot('kota', 100, 164)], width: 3, material: 'asphalt' },
  {
    points: [
      spot('kota', 126, 168),
      spot('kota', 112, 196),
      spot('kota', 96, 236),
      spot('kota', 70, 247),
      spot('kota', 36, 250),
      [860, 1190],
      [780, 1196],
      [700, 1176],
      [640, 1130],
      [580, 1060],
      [530, 1030],
      spot('ciwidey', 112, 196),
      spot('ciwidey', 96, 236),
    ],
    width: 2,
    material: 'path',
  },
  {
    points: [
      spot('kota', 196, 196),
      spot('kota', 200, 240),
      spot('kota', 203.4, 275),
      spot('kota', 204, 281.8),
      spot('kota', 200, 304),
      spot('kota', 190, 315),
    ],
    width: 2,
    material: 'path',
  },
  { points: [spot('buahbatu', 196, 196), spot('buahbatu', 198.2, 220.5), spot('buahbatu', 205.5, 220.5)], width: 2, material: 'path' },
  {
    points: [
      spot('lembang', 189, 91),
      spot('lembang', 191, 72),
      spot('lembang', 195, 56),
      [1112, 462],
      [1070, 400],
      [1030, 335],
      [1010.5, 249],
    ],
    width: 1.6,
    material: 'path',
  },
  {
    points: [
      [1112, 462],
      [1146, 452],
      [1184, 440],
      [1222, 434],
      [1256, 430],
      [1277, 424],
      [1289, 412],
    ],
    width: 1.8,
    material: 'path',
  },
];

m.shape({ kind: 'flowers', density: 0.16 });
blok.lembang.shape({ kind: 'hill', x: 160, z: 46, rx: 42, rz: 24, height: 7, flat: 0.25 }).shape({
  kind: 'plateau',
  points: roundedRect(92, 62, 140, 66, 14, 6),
  height: 2,
  edge: 'slope',
  width: 10,
  edges: [{ edge: 'cliff', points: roundedRect(150, 120, 22, 14, 3) }],
});
blok.ciwidey.shape({ kind: 'hill', x: 70, z: 238, rx: 30, rz: 26, height: 4.5, flat: 0.3 });
blok.dago.shape({ kind: 'hill', x: 252, z: 98, rx: 22, rz: 18, height: 3 });
for (const [id, points, grass] of RIVERS) blok[id].shape({ kind: 'river', points, ...(grass ? { shore: 'grass', shoreWidth: 0.2 } : {}) });
for (const o of PONDS)
  blok[o.in].shape({
    kind: 'pond',
    points: ellipse(o.x, o.z, o.rx, o.rz, o.grass ? 0.1 : 0.08, o.seed),
    shore: o.grass ? 'grass' : 'sand',
    ...(o.grass ? { shoreWidth: 0.3 } : {}),
    ...(o.spring ? { spring: true } : {}),
  });
for (const [id, x, y, w, h] of FIELDS) blok[id].shape({ kind: 'field', x, y, w, h });
for (const [id, x, z, rx, rz, seed] of [
  ['kota', 140, 140, 9, 6, 31],
  ['dago', 232, 140, 8, 6, 32],
  ['kota', 90, 204, 9, 5, 33],
  ['kota', 182, 244, 8, 6, 34],
  ['kota', 132, 300, 9, 5, 35],
  ['kota', 270, 172, 7, 6, 36],
  ['kota', 60, 110, 8, 6, 37],
] as const)
  blok[id].shape({ kind: 'flowers', points: ellipse(x, z, rx, rz, 0.25, seed), density: 0.5 });

const widest = (points: Line) => Math.max(...points.map(([, , w]) => w));
const keep = new Keepout(coast, 9);
for (const points of [RIVER, BRANCH, DITCH]) keep.line(points, widest(points) / 2 + 2.5);
for (const o of PONDS) if (!o.fresh) keep.circle(o.x, o.z, Math.max(o.rx, o.rz) + 2.5);
for (const o of OLD_ROADS) keep.line(o.points, o.width / 2 + 1.5);
for (const [, x, z, w, h] of FIELDS) keep.box(x, z, w, h, 2);
for (const [id, k] of [
  ['lembang', KAWASAN.lembang],
  ['buahbatu', KAWASAN.buahbatu],
] as const)
  keep.box(k.x - BLOK[id].dx, k.z - BLOK[id].dz, k.w, k.h, 4);
keep.box(150, 120, 22, 14, 3);

const PLACED: [Kawasan, BlokId, Anchor][] = [
  [dago, 'dago', anchorIn('dago', 'dago')],
  [braga, 'kota', anchorIn('kota', 'braga')],
  [cihampelas, 'kota', anchorIn('kota', 'cihampelas')],
  [ciwidey, 'ciwidey', anchorIn('ciwidey', 'ciwidey')],
  [jalan, 'buahbatu', anchorIn('buahbatu', 'buahbatu')],
  [panggung, 'dago', anchorIn('dago', 'panggung')],
  [kos, 'dago', anchorIn('dago', 'kos')],
];
for (const [k, id, at] of PLACED) k.build?.(new Site(blok[id], keep, at));

const old = new Isi(p, keep, 2026);
old.kampung([
  [50, 148, 30, 28],
  [116, 262, 32, 20],
  [242, 158, 32, 26],
  [198, 86, 30, 26],
  [104, 100, 32, 22],
  [158, 182, 22, 10],
  [60, 200, 26, 12],
  [220, 262, 22, 16],
]);
for (const at of scatter(old.rand, 70, inDisc(160, 38, 40, 20), ([x, z]) => z < 58 && keep.free(x, z, 3))) old.plant('pine', at, 6);
old.groves([
  [104, 118, 11, 9, ['tree', 'tree', 'bamboo']],
  [226, 120, 9, 7, ['tree', 'pine', 'tree']],
  [252, 146, 12, 9, ['tree', 'tree', 'banana']],
  [240, 250, 10, 8, ['tree', 'banana', 'tree']],
  [124, 196, 10, 8, ['tree', 'bamboo', 'tree']],
  [70, 186, 12, 10, ['tree', 'pine', 'tree']],
  [58, 140, 12, 10, ['pine', 'tree', 'pine']],
  [212, 162, 8, 6, ['tree', 'tree']],
  [128, 282, 10, 8, ['tree', 'banana']],
  [184, 300, 8, 6, ['banana', 'banana', 'tree']],
  [96, 96, 9, 7, ['tree', 'bamboo']],
  [236, 200, 8, 6, ['tree', 'banana']],
  [84, 280, 10, 7, ['tree', 'pine']],
  [268, 196, 9, 7, ['tree', 'tree', 'banana']],
]);
for (const points of [RIVER, BRANCH])
  for (let i = 1; i < points.length; i++) {
    const [ax = 0, az = 0, aw = 2] = points[i - 1] ?? [];
    const [bx = 0, bz = 0] = points[i] ?? [];
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = 6; s < len; s += 19) {
      const t = s / len;
      const side = (i + Math.round(s)) % 2 === 0 ? 1 : -1;
      const off = aw / 2 + 4.5;
      const x = ax + (bx - ax) * t + (-(bz - az) / len) * off * side;
      const z = az + (bz - az) * t + ((bx - ax) / len) * off * side;
      if (old.rand() < 0.55 && keep.free(x, z, 1.5)) old.plant('bamboo', [x, z], 3);
    }
  }
old.teaRows(98, 66, 22, 5).teaRows(48, 220, 34, 9).teaRows(205, 64, 14, 4);
new Isi(p, keep, 4049).undergrowth(320, 45, (r) => [16 + r() * 288, 16 + r() * 288]);

for (const id of BLOK_IDS) if (id !== 'kota') p.cut(blok[id], (x, z) => within(BLOK[id].rects, x, z));
for (const [k, id, at] of PLACED) k.finish?.(new Site(blok[id], keep, at));

const roadside = (id: BlokId): Keepout => {
  const { dx, dz } = BLOK[id];
  const free = new Keepout();
  for (const r of ROADS)
    free.line(
      r.points.map(([x, z]) => [x - dx, z - dz]),
      r.width / 2 + 1.5,
    );
  for (const [at, points] of RIVERS) if (at === id) free.line(points, widest(points) / 2 + 2.5);
  for (const o of PONDS) if (o.in === id) free.circle(o.x, o.z, Math.max(o.rx, o.rz) + 2.5);
  for (const [at, x, z, w, h] of FIELDS) if (at === id) free.box(x, z, w, h, 2);
  return free;
};
const NEW: { id: BlokId; seed: number; fields?: Lot[]; kampung: Lot[]; groves: Grove[]; ground: Lot[]; bushes: number; rocks: number }[] = [
  {
    id: 'kota',
    seed: 3701,
    fields: [
      [48, 219, 14, 9],
      [66, 219, 13, 9],
      [206, 74, 14, 9],
    ],
    kampung: [
      [96, 92, 32, 30],
      [128, 82, 30, 24],
      [96, 52, 40, 30],
      [170, 52, 34, 28],
      [200, 96, 34, 28],
      [194, 128, 44, 28],
      [242, 128, 44, 28],
      [240, 86, 50, 30],
      [102, 240, 40, 20],
      [206, 212, 46, 20],
      [212, 187, 42, 12],
    ],
    groves: [
      [118, 40, 12, 9, ['tree', 'pine', 'tree']],
      [150, 70, 10, 8, ['tree', 'bamboo', 'tree']],
      [152, 116, 8, 5, ['bamboo', 'tree']],
      [218, 50, 12, 9, ['tree', 'tree', 'pine']],
      [230, 92, 9, 6, ['tree', 'banana']],
      [262, 118, 10, 6, ['tree', 'banana', 'tree']],
      [54, 240, 10, 7, ['banana', 'tree', 'bamboo']],
      [246, 208, 9, 6, ['tree', 'banana']],
      [200, 180, 5, 3, ['tree']],
    ],
    ground: [
      [95, 36, 138, 87],
      [196, 128, 90, 27],
      [43, 215, 98, 44],
      [198, 188, 54, 42],
    ],
    bushes: 110,
    rocks: 14,
  },
  {
    id: 'lembang',
    seed: 3702,
    kampung: [
      [98, 140, 36, 26],
      [192, 140, 36, 24],
    ],
    groves: [
      [136, 142, 9, 7, ['pine', 'tree', 'pine']],
      [174, 162, 9, 7, ['pine', 'pine', 'tree']],
      [148, 172, 12, 8, ['pine', 'bamboo', 'pine']],
    ],
    ground: [[96, 138, 136, 40]],
    bushes: 45,
    rocks: 8,
  },
  {
    id: 'dago',
    seed: 3703,
    kampung: [[136, 122, 40, 38]],
    groves: [
      [124, 140, 11, 9, ['tree', 'pine', 'tree']],
      [214, 108, 11, 8, ['tree', 'tree', 'pine']],
      [160, 108, 11, 8, ['tree', 'bamboo', 'tree']],
    ],
    ground: [
      [112, 98, 66, 64],
      [194, 96, 40, 28],
    ],
    bushes: 45,
    rocks: 6,
  },
  {
    id: 'ciwidey',
    seed: 3704,
    kampung: [],
    groves: [
      [64, 204, 11, 9, ['pine', 'pine', 'tree']],
      [132, 204, 10, 8, ['pine', 'tree', 'pine']],
      [152, 238, 9, 8, ['pine', 'pine']],
      [88, 272, 14, 10, ['pine', 'tree', 'pine']],
    ],
    ground: [
      [44, 194, 98, 16],
      [44, 264, 98, 18],
    ],
    bushes: 40,
    rocks: 10,
  },
  {
    id: 'buahbatu',
    seed: 3705,
    kampung: [[206, 238, 46, 20]],
    groves: [
      [176, 214, 11, 8, ['tree', 'tree', 'banana']],
      [226, 176, 11, 8, ['tree', 'bamboo', 'tree']],
      [266, 212, 9, 7, ['tree', 'banana', 'tree']],
    ],
    ground: [
      [166, 188, 22, 46],
      [200, 168, 60, 16],
      [198, 236, 62, 24],
    ],
    bushes: 45,
    rocks: 5,
  },
];
for (const { id, seed, fields = [], kampung, groves, ground, bushes, rocks } of NEW) {
  const free = roadside(id);
  for (const [x, y, w, h] of fields) {
    blok[id].shape({ kind: 'field', x, y, w, h });
    free.box(x, y, w, h, 2);
  }
  const isi = new Isi(blok[id], free, seed).kampung(kampung).groves(groves);
  const area = ground.reduce((sum, [, , w, h]) => sum + w * h, 0);
  isi.undergrowth(bushes, rocks, (r) => {
    let k = r() * area;
    const [x, z, w, h] = ground.find(([, , gw, gh]) => (k -= gw * gh) < 0) ?? ground[0] ?? [0, 0, 1, 1];
    return [x + r() * w, z + r() * h];
  });
}

blok.lembang.include(lembang, anchorIn('lembang', 'lembang').x, anchorIn('lembang', 'lembang').z, KAWASAN.lembang.lift - BLOK.lembang.lift);
blok.buahbatu.include(buahbatu, anchorIn('buahbatu', 'buahbatu').x, anchorIn('buahbatu', 'buahbatu').z);
for (const id of BLOK_IDS)
  for (const r of ROADS)
    blok[id].clearAlong(
      r.points.map(([x, z]): Point => [x - BLOK[id].dx, z - BLOK[id].dz]),
      r.width / 2 + 0.8,
    );

const { land, border, crest, terraces, domes, peaks, lakes } = DARATAN;
const shoreZ = (x: number) => DARATAN.shore.z + DARATAN.shore.waves.reduce((s, [len, amp, ph]) => s + amp * Math.sin(x / len + ph), 0);
const beach = coast
  .filter(([x, z]) => z > 262 && x > 150 && x < 250)
  .map(([x, z]): Point => [x + KAWASAN.pantai.x - PANTAI_LAMA.x, z + KAWASAN.pantai.z - PANTAI_LAMA.z])
  .sort((a, b) => b[0] - a[0]);
const [east = [0, 0], west = [0, 0]] = [beach[0], beach.at(-1)];
const line: Point[] = [];
for (let x = SIZE + 60; x > east[0] + 40; x -= 40)
  line.push([x, shoreZ(x) + (east[1] - shoreZ(east[0] + 40)) * Math.max(0, 1 - (x - east[0]) / 400)]);
line.push(...beach);
for (let x = west[0] - 40; x > -60; x -= 40)
  line.push([x, shoreZ(x) + (west[1] - shoreZ(west[0] - 40)) * Math.max(0, 1 - (west[0] - x) / 400)]);
const mainland: Point[] = [[-60, -60], [SIZE + 60, -60], ...line, [-60, line.at(-1)?.[1] ?? DARATAN.shore.z]];
m.shape({ kind: 'coast', points: mainland });
m.shape({
  kind: 'plateau',
  points: roundedRect(-100, -100, SIZE + 200, land.south + 100, 20),
  height: land.height,
  edge: 'slope',
  width: land.slope,
});
const ridge = (points: Point[]) => m.shape({ kind: 'plateau', points, height: border.height, edge: 'slope', width: border.slope });
ridge(roundedRect(-100, -100, SIZE + 200, border.band + 100, 10));
ridge(roundedRect(-100, -100, border.band + 100, border.until + 100, 10));
ridge(roundedRect(SIZE - border.band, -100, border.band + 100, border.until + 100, 10));
m.shape({
  kind: 'plateau',
  points: [
    [-100, -100],
    [SIZE + 100, -100],
    [SIZE + 100, crest.until],
    [SIZE - crest.band, crest.until],
    [SIZE - crest.band, crest.band],
    [crest.band, crest.band],
    [crest.band, crest.until],
    [-100, crest.until],
  ],
  height: crest.height,
  edge: 'cliff',
  width: crest.cliff,
});
for (const t of terraces)
  m.shape({ kind: 'plateau', points: roundedRect(t.x, t.z, t.w, t.h, 24), height: t.height, edge: 'slope', width: t.slope });
for (const d of domes)
  m.shape({ kind: 'plateau', points: ellipse(d.x, d.z, d.rx, d.rz, 0.12, 7), height: d.height, edge: 'slope', width: d.slope });
for (const k of peaks) m.shape({ kind: 'hill', x: k.x, z: k.z, rx: k.rx, rz: k.rz, height: k.height, flat: k.flat });

m.shape({ kind: 'plateau', points: roundedRect(1043, 438, 60, 67, 12), height: 129, edge: 'slope', width: 13 });

for (const r of ROADS) m.shape({ kind: 'path', ...r });
for (const id of BLOK_IDS) m.include(blok[id], BLOK[id].dx, BLOK[id].dz, BLOK[id].lift);
kawah.build?.(new Site(m, new Keepout(), KAWASAN.kawah));
tangkuban.build?.(new Site(m, new Keepout(), KAWASAN.tangkuban));
airpanas.build?.(new Site(m, new Keepout(), KAWASAN.air_panas));
mataair.build?.(new Site(m, new Keepout(), KAWASAN.mata_air));
const HULU: Course = [
  [KAWASAN.mata_air.x + POOL.x, KAWASAN.mata_air.z + POOL.z, 2, 0.45],
  [1016, 364, 2, 0.4],
  [1026, 376, 2.1, 0.4],
  [1031, 390, 2.2, 0.4],
  [1044, 402, 2.2, 0.4],
  [1049, 416, 2.3, 0.4],
  [1062, 428, 2.4, 0.45],
  [1068, 442, 2.4, 0.45],
  [1080, 454, 2.5, 0.45],
  [1084, 468, 2.6, 0.45],
  [1081, 482, 2.6, 0.45],
  [1080, 494, 2.6, 0.45],
  [1070, 505, 2.6, 0.45],
];
const LEMBANG_TIMUR: Course = [
  [1070, 505, 2.2, 0.4],
  [1063.5, 512, 2, 0.4],
  [1062, 521, 2, 0.4],
  [1062, 530, 2, 0.45],
  [1062, 539, 2.2, 0.5],
  [1061.6, 547.8, 2.2, 0.5],
];
const CURUG: Course = [
  [1070, 505, 1.8, 0.4],
  [1062, 508, 1.7, 0.35],
  [1055, 512.5, 1.7, 0.35],
  [1051, 518.6, 1.9, 0.35],
];
const lereng = groundOf(m);
const streams = [
  planStream(HULU, lereng, { start: POOL.level, end: 129 }),
  planStream(LEMBANG_TIMUR, lereng, { start: 129, end: 127 }),
  planStream(CURUG, lereng, { start: 129, end: 129 }),
];
for (const s of streams) drawStream(m, s);
const slopes = new Keepout();
for (const s of streams) {
  slopes.line(s.points, 3.2);
  m.clearAlong(
    s.points.map(([x, z]): Point => [x, z]),
    2.6,
  );
}
streams.forEach((s, n) => {
  dressStream(m, s, 370 + n);
});
slopes.box(KAWASAN.mata_air.x + 8, KAWASAN.mata_air.z + 2, 28, 24, 1);
for (const r of ROADS) slopes.line(r.points, r.width / 2 + 1.6);
slopes.box(KAWASAN.air_panas.x, KAWASAN.air_panas.z, KAWASAN.air_panas.w, KAWASAN.air_panas.h, 3);
slopes.box(KAWASAN.kawah.x, KAWASAN.kawah.z, KAWASAN.kawah.w, KAWASAN.kawah.h, 2);
slopes.box(KAWASAN.lembang.x, KAWASAN.lembang.z, KAWASAN.lembang.w, KAWASAN.lembang.h, 4);
new Isi(m, slopes, 3706)
  .groves([
    [1142, 444, 9, 5, ['pine', 'pine', 'tree']],
    [1166, 455, 8, 4, ['tree', 'pine']],
    [1192, 430, 9, 6, ['pine', 'pine', 'tree']],
    [1214, 445, 9, 5, ['tree', 'pine', 'bamboo']],
    [1240, 420, 9, 6, ['pine', 'pine']],
    [1252, 440, 8, 4, ['tree', 'pine']],
    [1262, 416, 6, 3, ['pine']],
    [1300, 426, 9, 5, ['pine', 'tree']],
    [1328, 392, 9, 6, ['pine', 'pine', 'tree']],
    [1246, 378, 10, 6, ['pine', 'pine']],
    [1290, 334, 13, 8, ['pine', 'pine', 'tree']],
  ])
  .undergrowth(46, 9, (r) => [1130 + r() * 190, 408 + r() * 50]);
new Isi(m, slopes, 3707)
  .groves([
    [1098, 420, 9, 6, ['pine', 'pine', 'tree']],
    [1066, 420, 10, 6, ['pine', 'tree']],
    [1092, 388, 9, 6, ['pine', 'pine']],
    [1050, 392, 10, 7, ['pine', 'pine', 'tree']],
    [1068, 362, 9, 6, ['pine', 'pine']],
    [1024, 366, 10, 6, ['pine', 'pine']],
    [1048, 336, 8, 5, ['pine']],
    [1008, 332, 9, 5, ['pine', 'pine']],
    [1038, 306, 8, 4, ['pine']],
    [1002, 296, 8, 4, ['pine']],
  ])
  .undergrowth(40, 9, (r) => [1000 + r() * 100, 280 + r() * 160], 1.2);
for (const l of lakes) m.shape({ kind: 'pond', points: ellipse(l.x, l.z, l.rx, l.rz, 0.08, l.seed), shore: 'sand' });
const keepShore = new Keepout(mainland, 9);
const toBeach = ([x, z]: Point): Point => [x + KAWASAN.pantai.x - PANTAI_LAMA.x, z + KAWASAN.pantai.z - PANTAI_LAMA.z];
const beachPath = (
  [
    [202, 236],
    [203.4, 275],
    [204, 281.8],
  ] as Point[]
).map(toBeach);
m.shape({ kind: 'path', points: beachPath, width: 2, material: 'path' });
keepShore.line(beachPath, 2.5);
pantai.build?.(new Site(m, keepShore, KAWASAN.pantai));
pantai.finish?.(new Site(m, keepShore, KAWASAN.pantai));

export default m;
