import { DARATAN, HOUSE, KAWASAN, PANTAI_LAMA, PULAU_LAMA } from '../../../src/config/world.ts';
import { distinctLook, type HouseLook } from '../../../src/world/props/variety.ts';
import braga from '../kawasan/braga.ts';
import buahbatu, { jalan } from '../kawasan/buahbatu.ts';
import cihampelas from '../kawasan/cihampelas.ts';
import ciwidey from '../kawasan/ciwidey.ts';
import dago from '../kawasan/dago.ts';
import kos from '../kawasan/kos.ts';
import lembang from '../kawasan/lembang.ts';
import panggung from '../kawasan/panggung.ts';
import pantai from '../kawasan/pantai.ts';
import tangkuban from '../kawasan/tangkuban.ts';
import { VectorBuilder, ellipse, roundedRect, type Point } from '../lib.ts';
import { Keepout, inDisc, random, scatter } from '../scatter.ts';
import { Site, type Anchor, type Kawasan } from '../site.ts';

const SIZE = 2240;
const m = new VectorBuilder('bandung', SIZE, SIZE, { stream: true });
const p = new VectorBuilder('bandung', 320, 320);
const local = (k: { x: number; z: number }): Anchor => ({ x: k.x - PULAU_LAMA.x, z: k.z - PULAU_LAMA.z });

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

const RIVERS: { points: number[][]; grass?: boolean }[] = [
  {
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
  },
  {
    points: [
      [86, 226, 2.2, 0.4],
      [104, 220, 2.6, 0.45],
      [124, 214, 3, 0.5],
      [153, 211, 3.4, 0.6],
    ],
  },
  {
    grass: true,
    points: [
      [139.6, 80.45, 1, 0.35],
      [137.2, 82.2, 1, 0.35],
      [134.5, 84, 1.1, 0.35],
    ],
  },
];
const PONDS: { x: number; z: number; rx: number; rz: number; seed: number; grass?: boolean }[] = [
  { x: 112, z: 252, rx: 12, rz: 8, seed: 5 },
  { x: 132.5, z: 84.5, rx: 4.5, rz: 3, seed: 8, grass: true },
  { x: 85, z: 226.6, rx: 2, rz: 1.6, seed: 23, grass: true },
];
const PATHS: { points: Point[]; width: number; material: string }[] = [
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
    material: 'asphalt',
  },
  {
    points: [
      [166, 170],
      [126, 168],
      [100, 164],
    ],
    width: 3,
    material: 'asphalt',
  },
  {
    points: [
      [126, 168],
      [112, 196],
      [96, 236],
    ],
    width: 2,
    material: 'path',
  },
  {
    points: [
      [196, 196],
      [200, 240],
      [203.4, 275],
      [204, 281.8],
    ],
    width: 2,
    material: 'path',
  },
];
const FIELDS: [number, number, number, number][] = [
  [106, 84, 14, 10],
  [196, 76, 12, 8],
  [118, 228, 10, 7],
  [44, 160, 9, 7],
  [104, 272, 10, 7],
  [256, 186, 10, 7],
  [122, 110, 9, 6],
];

m.shape({ kind: 'flowers', density: 0.16 });
p.shape({ kind: 'hill', x: 160, z: 46, rx: 42, rz: 24, height: 7, flat: 0.25 })
  .shape({ kind: 'hill', x: 70, z: 238, rx: 30, rz: 26, height: 4.5, flat: 0.3 })
  .shape({ kind: 'hill', x: 252, z: 98, rx: 22, rz: 18, height: 3 })
  .shape({
    kind: 'plateau',
    points: roundedRect(92, 62, 140, 66, 14, 6),
    height: 2,
    edge: 'slope',
    width: 10,
    edges: [{ edge: 'cliff', points: roundedRect(150, 120, 22, 14, 3) }],
  });
for (const r of RIVERS) p.shape({ kind: 'river', points: r.points, ...(r.grass ? { shore: 'grass', shoreWidth: 0.2 } : {}) });
for (const o of PONDS)
  p.shape({
    kind: 'pond',
    points: ellipse(o.x, o.z, o.rx, o.rz, o.grass ? 0.1 : 0.08, o.seed),
    shore: o.grass ? 'grass' : 'sand',
    ...(o.grass ? { shoreWidth: 0.3 } : {}),
  });
for (const o of PATHS) p.shape({ kind: 'path', ...o });
for (const [x, y, w, h] of FIELDS) p.shape({ kind: 'field', x, y, w, h });
for (const [x, z, rx, rz, seed] of [
  [140, 140, 9, 6, 31],
  [232, 140, 8, 6, 32],
  [90, 204, 9, 5, 33],
  [182, 244, 8, 6, 34],
  [132, 300, 9, 5, 35],
  [270, 172, 7, 6, 36],
  [60, 110, 8, 6, 37],
] as const)
  p.shape({ kind: 'flowers', points: ellipse(x, z, rx, rz, 0.25, seed), density: 0.5 });

const keep = new Keepout(coast, 9);
for (const r of RIVERS) keep.line(r.points, Math.max(...r.points.map((p) => p[2] ?? 2)) / 2 + 2.5);
for (const o of PONDS) keep.circle(o.x, o.z, Math.max(o.rx, o.rz) + 2.5);
for (const o of PATHS) keep.line(o.points, o.width / 2 + 1.5);
for (const [x, z, w, h] of FIELDS) keep.box(x, z, w, h, 2);
for (const k of [KAWASAN.lembang, KAWASAN.buahbatu]) keep.box(k.x - PULAU_LAMA.x, k.z - PULAU_LAMA.z, k.w, k.h, 4);
keep.box(150, 120, 22, 14, 3);

const rand = random(2026);
const shore = new VectorBuilder('bandung', 320, 320);
const PLACED: [Kawasan, Anchor, VectorBuilder][] = [
  [dago, local(KAWASAN.dago), p],
  [braga, local(KAWASAN.braga), p],
  [cihampelas, local(KAWASAN.cihampelas), p],
  [pantai, PANTAI_LAMA, shore],
  [ciwidey, local(KAWASAN.ciwidey), p],
  [tangkuban, local(KAWASAN.tangkuban), p],
  [jalan, local(KAWASAN.buahbatu), p],
  [panggung, local(KAWASAN.panggung), p],
  [kos, local(KAWASAN.kos), p],
];
for (const [k, at, into] of PLACED) k.build?.(new Site(into, keep, at));
const KAMPUNG: [number, number, number, number][] = [
  [50, 148, 30, 28],
  [116, 262, 32, 20],
  [242, 158, 32, 26],
  [198, 86, 30, 26],
  [104, 100, 32, 22],
  [158, 182, 22, 10],
  [60, 200, 26, 12],
  [220, 262, 22, 16],
];
const above = new Map<string, HouseLook>();
for (const [k, [x0, z0, w0, h0]] of KAMPUNG.entries())
  for (let z = z0 + 3; z < z0 + h0 - 2; z += 9) {
    let left: HouseLook | undefined;
    for (let x = x0 + 3; x < x0 + w0 - 2; x += 8.5) {
      const w = 4.5 + Math.round(rand() * 3) / 2;
      const d = 3.5 + Math.round(rand() * 2) / 2;
      const cx = x + (rand() - 0.5) * 2;
      const cz = z + (rand() - 0.5) * 2;
      if (rand() < 0.2 || !keep.free(cx, cz, Math.max(w, d) / 2 + 2)) continue;
      const seed = (Math.floor(rand() * 2 ** 30) ^ Math.floor(rand() * 2 ** 30)) >>> 0;
      const slot = `${String(k)}:${String(Math.round((x - x0) / 8.5))}`;
      const look = distinctLook(
        random(seed),
        w,
        [left, above.get(slot)].filter((l) => l !== undefined),
      );
      p.building(cx, cz, w, d, { ...look });
      keep.box(cx - w / 2, cz - d / 2, w, d + (look.gate === '' ? 0 : HOUSE.yard.d), 2.5);
      left = look;
      above.set(slot, look);
    }
  }

type TreeKind = 'tree' | 'pine' | 'bamboo' | 'banana';
const plant = (model: TreeKind, [x, z]: Point, spacing: number) => {
  if (keep.take(x, z, spacing / 2)) p.tree(model, x, z, 0.85 + rand() * 0.35);
};
for (const p of scatter(rand, 70, inDisc(160, 38, 40, 20), ([x, z]) => z < 58 && keep.free(x, z, 3))) plant('pine', p, 6);
const GROVES: [number, number, number, number, TreeKind[]][] = [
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
];
for (const [x, z, r, n, kinds] of GROVES)
  for (const p of scatter(rand, n, inDisc(x, z, r), ([px, pz]) => keep.free(px, pz, 2)))
    plant(kinds[Math.floor(rand() * kinds.length)] ?? 'tree', p, 4);
for (const r of RIVERS.slice(0, 2))
  for (let i = 1; i < r.points.length; i++) {
    const [ax = 0, az = 0, aw = 2] = r.points[i - 1] ?? [];
    const [bx = 0, bz = 0] = r.points[i] ?? [];
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = 6; s < len; s += 19) {
      const t = s / len;
      const side = (i + Math.round(s)) % 2 === 0 ? 1 : -1;
      const off = aw / 2 + 4.5;
      const x = ax + (bx - ax) * t + (-(bz - az) / len) * off * side;
      const z = az + (bz - az) * t + ((bx - ax) / len) * off * side;
      if (rand() < 0.55 && keep.free(x, z, 1.5)) plant('bamboo', [x, z], 3);
    }
  }
const teaRows = (x0: number, z0: number, length: number, rows: number) => {
  for (let r = 0; r < rows; r++) {
    const z = z0 + r * 2.4;
    let start: number | null = null;
    for (let x = x0; x <= x0 + length; x += 1) {
      const ok = x < x0 + length && keep.free(x, z, 0.6);
      if (ok) start ??= x;
      else if (start !== null) {
        const len = x - start;
        if (len >= 2) p.prop('tea_row', (start + x) / 2 - 0.5, z, { length: len }).block(start - 0.5, z - 0.45, len, 0.9);
        start = null;
      }
    }
  }
  keep.box(x0 - 1, z0 - 1, length + 1, rows * 2.4 + 0.5);
};
teaRows(98, 66, 22, 5);
teaRows(48, 220, 34, 9);
teaRows(205, 64, 14, 4);
const ground = random(4049);
for (const [x, z] of scatter(
  ground,
  320,
  (r) => [16 + r() * 288, 16 + r() * 288],
  ([x, z]) => keep.free(x, z, 1.4),
)) {
  keep.circle(x, z, 1.4);
  p.prop('bush', x, z, { flowers: ground() < 0.35, scale: 0.8 + ground() * 0.5 });
}
for (const [x, z] of scatter(
  ground,
  45,
  (r) => [16 + r() * 288, 16 + r() * 288],
  ([x, z]) => keep.free(x, z, 1),
)) {
  keep.circle(x, z, 1);
  p.rock(x, z, 0.7 + ground() * 0.7);
}

for (const [k, at, into] of PLACED) k.finish?.(new Site(into, keep, at));

const lifted = (k: { lift: number }) => k.lift - PULAU_LAMA.lift;
p.include(lembang, local(KAWASAN.lembang).x, local(KAWASAN.lembang).z, lifted(KAWASAN.lembang));
p.include(buahbatu, local(KAWASAN.buahbatu).x, local(KAWASAN.buahbatu).z, lifted(KAWASAN.buahbatu));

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

m.include(p, PULAU_LAMA.x, PULAU_LAMA.z, PULAU_LAMA.lift);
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
