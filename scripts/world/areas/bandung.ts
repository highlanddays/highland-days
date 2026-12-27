import { HOUSE, KAWASAN, KOS, KOS_GANG, KOS_MINIMALIS, KOS_RUMAH, MINIMARKET, PANGGUNG, RUKO, TENDA } from '../../../src/config/world.ts';
import { distinctLook, minimarketBlocks, rukoBlocks, rukoSize, type HouseLook } from '../../../src/world/props/variety.ts';
import { kosExtent } from '../../../src/world/props/kos-plan.ts';
import { DEFAULT_RUMAH_KOS } from '../../../src/world/props/kos-rumah-plan.ts';
import { DEFAULT_KOS_MINIMALIS } from '../../../src/world/props/kos-minimalis-plan.ts';
import { DEFAULT_KOS_GANG, kosGangShape } from '../../../src/world/props/kos-gang-plan.ts';
import buahbatu from '../kawasan/buahbatu.ts';
import lembang from '../kawasan/lembang.ts';
import { VectorBuilder, ellipse, roundedRect, type Point } from '../lib.ts';
import { Keepout, inDisc, random, scatter } from '../scatter.ts';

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
const PLACES: [string, string, number, number][] = [
  ['tangkuban', 'place.tangkuban', 160, 66],
  ['dago', 'place.dago', 190, 140],
  ['braga', 'place.braga', 170, 174],
  ['cihampelas', 'place.cihampelas', 102, 172],
  ['ciwidey', 'place.ciwidey', 96, 240],
  ['pantai', 'place.pantai', 208, 282],
];
const PIER = { x: 203.9, z: 283.2, angle: Math.atan2(0.92, 0.4), length: 10.5, width: 1.8 } as const;
const FIELDS: [number, number, number, number][] = [
  [106, 84, 14, 10],
  [196, 76, 12, 8],
  [118, 228, 10, 7],
  [44, 160, 9, 7],
  [104, 272, 10, 7],
  [256, 186, 10, 7],
  [122, 110, 9, 6],
];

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
  });
for (const r of RIVERS) m.shape({ kind: 'river', points: r.points, ...(r.grass ? { shore: 'grass', shoreWidth: 0.2 } : {}) });
for (const p of PONDS)
  m.shape({
    kind: 'pond',
    points: ellipse(p.x, p.z, p.rx, p.rz, p.grass ? 0.1 : 0.08, p.seed),
    shore: p.grass ? 'grass' : 'sand',
    ...(p.grass ? { shoreWidth: 0.3 } : {}),
  });
for (const p of PATHS) m.shape({ kind: 'path', ...p });
m.shape({ kind: 'patch', points: roundedRect(158, 162, 20, 16, 3), material: 'paving' }).shape({
  kind: 'patch',
  points: roundedRect(92, 158, 16, 12, 2),
  material: 'paving',
});
for (const [x, y, w, h] of FIELDS) m.shape({ kind: 'field', x, y, w, h });
for (const [x, z, rx, rz, seed] of [
  [140, 140, 9, 6, 31],
  [232, 140, 8, 6, 32],
  [90, 204, 9, 5, 33],
  [182, 244, 8, 6, 34],
  [132, 300, 9, 5, 35],
  [270, 172, 7, 6, 36],
  [60, 110, 8, 6, 37],
] as const)
  m.shape({ kind: 'flowers', points: ellipse(x, z, rx, rz, 0.25, seed), density: 0.5 });

const keep = new Keepout(coast, 9);
for (const r of RIVERS) keep.line(r.points, Math.max(...r.points.map((p) => p[2] ?? 2)) / 2 + 2.5);
for (const p of PONDS) keep.circle(p.x, p.z, Math.max(p.rx, p.rz) + 2.5);
for (const p of PATHS) keep.line(p.points, p.width / 2 + 1.5);
for (const [, , x, z] of PLACES) keep.circle(x, z, 6);
for (const [x, z, w, h] of FIELDS) keep.box(x, z, w, h, 2);
for (const k of Object.values(KAWASAN)) keep.box(k.x, k.z, k.w, k.h, 4);
keep.box(158, 162, 20, 16, 2).box(92, 158, 16, 12, 2).box(150, 120, 22, 14, 3);

const rand = random(2026);
type Look = Record<string, string | number | boolean>;
const HOUSES: [number, number, number, number, Look, { targetArea: string; targetSpawn: string }?][] = [
  [
    196,
    146,
    6,
    4.5,
    { wall: 'plaster', wallColor: '#f4e3c6', roof: 'hip', roofColor: '#9b3b2f', windows: 2, porch: true },
    { targetArea: 'kos_a', targetSpawn: 'pintu' },
  ],
  [197, 155, 5, 4, { wall: 'plaster', wallColor: '#dfe9d6', roof: 'gable', roofColor: '#4a6b8a', windows: 2 }],
  [175, 146, 5.5, 4.5, { wall: 'brick', roof: 'gable', roofColor: '#7a3a2a', windows: 2, floors: 2 }],
  [104, 152, 5, 4, { wall: 'plaster', wallColor: '#f2d0a4', roof: 'hip', roofColor: '#3f6e9a', windows: 2, awning: '#c9473d' }],
  [112, 152, 5, 4, { wall: 'plaster', wallColor: '#cfe2f0', roof: 'flat', roofColor: '#5a7f9a', windows: 2, awning: '#3f8f4a' }],
  [120, 153, 4.5, 4, { wall: 'brick', roof: 'gable', roofColor: '#8e2f2a', windows: 1, floors: 2 }],
  [187.5, 180, 5, 4, { wall: 'plaster', wallColor: '#f6e7b8', roof: 'hip', roofColor: '#a0522d', windows: 2 }],
  [214, 274, 4.5, 3.5, { wall: 'bamboo', roof: 'gable', zinc: true, windows: 1, trim: '#7a4a28' }],
  [192, 262, 4.5, 3.5, { wall: 'bamboo', roof: 'gable', zinc: true, windows: 1, trim: '#7a4a28' }],
];
for (const [x, z, w, d, look, door] of HOUSES) {
  m.building(x, z, w, d, look, door);
  keep.box(x - w / 2, z - d / 2, w, d, 2.5);
}
const MAIN: [Point, Point] = [
  [126, 168],
  [166, 170],
];
const roadside = (x: number, off: number): { at: Point; deg: number } => {
  const [[ax, az], [bx, bz]] = MAIN;
  const a = Math.atan2(bz - az, bx - ax);
  const z = az + (x - ax) * Math.tan(a);
  return { at: [x + off * Math.sin(a), z - off * Math.cos(a)], deg: (a * 180) / Math.PI };
};
const ROAD_HALF = 1.5;
const RUKO_ROWS: [number, 1 | -1, number, number, number, string][] = [
  [135.4, 1, 4, 3, 11, 'sign.fotokopi,sign.apotek,sign.bakso,sign.optik'],
  [135.2, -1, 3, 2, 12, 'sign.tokoKain,sign.roti,sign.bangunan'],
];
for (const [x, side, units, floors, seed, signs] of RUKO_ROWS) {
  const { at, deg } = roadside(x, side * (ROAD_HALF + RUKO.curb + RUKO.walk + RUKO.d / 2));
  const { w } = rukoSize(units, floors);
  m.turned('ruko', at[0], at[1], side > 0 ? deg : deg + 180, rukoBlocks(units, RUKO.d), { units, floors, d: RUKO.d, seed, signs });
  keep.box(at[0] - w / 2, at[1] - RUKO.d / 2 - RUKO.walk, w, RUKO.d + RUKO.walk * 2, 2);
}
{
  const { d, teras, parking } = MINIMARKET;
  const { at, deg } = roadside(157, -(ROAD_HALF + parking.gap + parking.d + teras.d + d / 2));
  m.turned('minimarket', at[0], at[1], deg + 180, minimarketBlocks(), { seed: 21 });
  keep.box(at[0] - MINIMARKET.w / 2 - 0.2, at[1] - d / 2 - teras.d - parking.d, MINIMARKET.w + 0.4, d + teras.d + parking.d, 1.5);
}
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
      m.building(cx, cz, w, d, { ...look });
      keep.box(cx - w / 2, cz - d / 2, w, d + (look.gate === '' ? 0 : HOUSE.yard.d), 2.5);
      left = look;
      above.set(slot, look);
    }
  }
for (const [x, z] of [
  [108, 236],
  [126, 239],
  [136, 248],
] as const) {
  m.item('farmhouse', x, z, 5, 4);
  keep.box(x - 2.5, z - 2, 5, 4, 2.5);
}

type TreeKind = 'tree' | 'pine' | 'bamboo' | 'banana';
const plant = (model: TreeKind, [x, z]: Point, spacing: number) => {
  if (keep.take(x, z, spacing / 2)) m.tree(model, x, z, 0.85 + rand() * 0.35);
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
        if (len >= 2) m.prop('tea_row', (start + x) / 2 - 0.5, z, { length: len }).block(start - 0.5, z - 0.45, len, 0.9);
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
  m.prop('bush', x, z, { flowers: ground() < 0.35, scale: 0.8 + ground() * 0.5 });
}
for (const [x, z] of scatter(
  ground,
  45,
  (r) => [16 + r() * 288, 16 + r() * 288],
  ([x, z]) => keep.free(x, z, 1),
)) {
  keep.circle(x, z, 1);
  m.solid('rock', x, z, 0.8, { scale: 0.7 + ground() * 0.7 });
}

const PANGGUNG_ROW = { z: 123, path: { z: 127.9, x0: 240, x1: 268, width: 3.2 } } as const;
for (const [x, spec] of [
  [245.5, { w: 6, d: 4.4, roof: 'ijuk', stair: 'depan', bilik: PANGGUNG.bilik[0], mirror: false }],
  [254.6, { w: 5.5, d: 4.2, roof: 'genteng', stair: 'samping', bilik: PANGGUNG.bilik[1], mirror: true }],
  [263.6, { w: 6.4, d: 4.6, roof: 'ijuk', stair: 'depan', bilik: PANGGUNG.bilik[2], mirror: true }],
] as const)
  m.panggung(x, PANGGUNG_ROW.z, spec);
const { path } = PANGGUNG_ROW;
m.clearNature(path.x0, path.z - path.width, path.x1 - path.x0, path.width * 2).shape({
  kind: 'path',
  points: [
    [path.x0, path.z],
    [path.x1, path.z],
  ],
  width: path.width,
  material: 'path',
});

const KOS_ROW = { z: 145.85, left: 201, gap: 2.4, gang: { z: 141.3, x0: 183, x1: 277, width: 3 }, link: { x: 243.6, z: 127.9 } } as const;
let kosLeft: number = KOS_ROW.left;
const fence = KOS_ROW.gang.z + KOS_ROW.gang.width / 2 + 0.2;
const deret = (spec: Parameters<typeof m.kos>[2]): void => {
  const { x0, x1 } = kosExtent(spec);
  m.kos(kosLeft + x1, KOS_ROW.z, spec, 'utara');
  kosLeft += x1 - x0 + KOS_ROW.gap;
};
deret({ rooms: 3, floors: 2, roof: 'genteng', wall: KOS.walls[0], door: KOS.doors[0], mirror: false, seed: 31, sign: 'sign.kosPutri' });
const gangKos = { d: DEFAULT_KOS_GANG.d, rooms: 3, mirror: false } as const;
const gangHalf = kosGangShape(gangKos).w / 2 + 0.08;
m.kosGang(
  kosLeft + gangHalf,
  fence + kosGangShape(gangKos).line,
  {
    ...gangKos,
    roof: 'hip',
    cover: 'fiber',
    wall: KOS_GANG.walls[1],
    roofColor: '#7a3a2a',
    door: KOS.doors[2],
    seed: 36,
    sign: 'sign.kosPutra',
  },
  'utara',
);
kosLeft += gangHalf * 2 + KOS_ROW.gap;
deret({ rooms: 4, floors: 3, roof: 'datar', wall: KOS.walls[1], door: KOS.doors[1], mirror: true, seed: 32, sign: 'sign.kosKosong' });
m.rumahKos(
  251,
  KOS_ROW.gang.z + KOS_ROW.gang.width / 2 + 0.2 + KOS_RUMAH.yard + DEFAULT_RUMAH_KOS.d / 2,
  {
    w: DEFAULT_RUMAH_KOS.w,
    d: DEFAULT_RUMAH_KOS.d,
    floors: 2,
    roof: 'gable',
    wall: KOS_RUMAH.walls[1],
    roofColor: KOS_RUMAH.roofColors[0],
    door: KOS.doors[1],
    window: 'kupu',
    mirror: false,
    seed: 34,
    sign: 'sign.kosPutri',
  },
  'utara',
);
m.kosMinimalis(
  270.5,
  KOS_ROW.gang.z + KOS_ROW.gang.width / 2 + 0.2 + KOS_MINIMALIS.yard + DEFAULT_KOS_MINIMALIS.d / 2,
  {
    w: DEFAULT_KOS_MINIMALIS.w,
    d: DEFAULT_KOS_MINIMALIS.d,
    floors: 3,
    wall: KOS_MINIMALIS.walls[0],
    frame: KOS_MINIMALIS.frames[0],
    wood: KOS_MINIMALIS.woods[0],
    cladding: 'batu',
    mirror: false,
    seed: 35,
    sign: 'sign.kosGriyaAsri',
  },
  'utara',
);
const { gang, link } = KOS_ROW;
m.clearNature(gang.x0, gang.z - gang.width, gang.x1 - gang.x0, gang.width * 2)
  .clearNature(link.x - gang.width, link.z, gang.width * 2, gang.z - link.z)
  .shape({
    kind: 'path',
    points: [
      [gang.x0, gang.z],
      [link.x, gang.z],
      [link.x, link.z],
    ],
    width: gang.width,
    material: 'path',
  })
  .shape({
    kind: 'path',
    points: [
      [link.x, gang.z],
      [gang.x1, gang.z],
    ],
    width: gang.width,
    material: 'path',
  });

const TENDA_SPOTS = [
  [193.3, 204, -90, { label: 'sign.pecelLele', terpal: TENDA.terpal[0], mirror: false, seed: 41 }],
  [193.3, 216.5, -90, { label: 'sign.nasiGoreng', terpal: TENDA.terpal[3], mirror: true, seed: 42 }],
  [198.6, 281.4, -21, { label: 'sign.seafood', terpal: TENDA.terpal[1], mirror: false, seed: 43 }],
  [193.4, 283.4, -21, { label: 'sign.esKelapa', terpal: TENDA.terpal[2], mirror: true, seed: 44 }],
] as const;
for (const [x, z, deg, spec] of TENDA_SPOTS) m.tenda(x, z, deg, spec);
m.fisherStall(208.3, 277.1, -21, 'nelayan_pantai', { label: 'sign.tokoPancing', seed: 45 });

m.include(lembang, KAWASAN.lembang.x, KAWASAN.lembang.z, KAWASAN.lembang.lift);
m.include(buahbatu, KAWASAN.buahbatu.x, KAWASAN.buahbatu.z, KAWASAN.buahbatu.lift);
m.object('spawn', 168, 176, { id: 'start' }).object('spawn', 196, 149.6, { id: 'depan_kos_a' });
for (const [id, text, x, z] of PLACES) m.object('spawn', x, z, { id }).prop('sign', x + 2.5, z - 1.5, { text });
m.pier(PIER.x, PIER.z, PIER.angle, PIER.length, PIER.width);
const BOAT_SPOTS = [
  ['fishing', 6.4, 2.2, 4],
  ['row', 8.7, -1.8, -8],
] as const;
for (const [style, along, side, turn] of BOAT_SPOTS) {
  const [dx, dz] = [Math.cos(PIER.angle), Math.sin(PIER.angle)];
  m.prop('boat', PIER.x + dx * along - dz * side, PIER.z + dz * along + dx * side, {
    style,
    rotation: Math.round((PIER.angle * 180) / Math.PI) + turn,
  });
}

export default m;
