import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, type Material } from 'three';
import { HOUSE, KOS, KOS_GANG, STOREY } from '../../config/world';
import { building, doorUnit, windowUnit } from './buildings';
import { yard } from './house';
import { box, color, metal, textured, texturedBox } from './kit';
import { tiled } from './kos';
import { boundaryRuns, DEFAULT_KOS_GANG, gangRooms, kosGangPlan, kosGangShape, type GangShape, type KosGangSpec } from './kos-gang-plan';
import { decal, kosBoard, placeItem } from './kos-life';
import { seeded } from './variety';
import { TEX } from './textures';

const K = KOS_GANG;

const named = <T extends Mesh | Group>(node: T, name: string): T => {
  node.name = name;
  return node;
};

const thin = (mesh: Mesh, name: string): Mesh => {
  mesh.userData.seeThrough = true;
  return named(mesh, name);
};

function house(g: Group, s: GangShape, spec: KosGangSpec): void {
  const home = building({
    w: s.houseW,
    d: s.d,
    floors: 1,
    wall: 'plaster',
    wallColor: spec.wall,
    roof: spec.roof,
    roofColor: spec.roofColor,
    trim: KOS.trim,
    doorColor: spec.door,
    windows: 2,
    plan: 'box',
    mirror: spec.mirror,
    bars: true,
  });
  home.position.x = s.houseX;
  g.add(named(home, 'rumah-induk'));
  g.add(yard('besi', s.w, s.d, s.gateX, spec.wall, KOS.trim, K.yard));
}

function boundary(g: Group, s: GangShape, spec: KosGangSpec): void {
  const t = 0.16;
  for (const run of boundaryRuns(s)) {
    if (!run.high) continue;
    const length = run.to - run.from;
    const wall = texturedBox(t, K.room.h, length, TEX.plasterWhite(), 0.8, run.x, K.room.h / 2, (run.from + run.to) / 2, spec.wall);
    g.add(named(wall, 'tembok-batas'), box(t + 0.04, 0.06, length, color(KOS.trim), run.x, K.room.h + 0.03, (run.from + run.to) / 2));
  }
}

function gate(g: Group, s: GangShape): void {
  const iron = metal(KOS.iron, 0.5, 0.6);
  const width = HOUSE.yard.gate - 0.2;
  const leaf = new Group();
  const { h, bar } = K.gate;
  leaf.add(box(bar * 2, 0.05, width, iron, 0, h, -width / 2), box(bar * 2, 0.05, width, iron, 0, 0.08, -width / 2));
  for (let i = 0; i <= 8; i++) leaf.add(box(bar, h - 0.08, bar, iron, 0, 0.08 + (h - 0.08) / 2, -(width * i) / 8));
  leaf.position.set(s.side * (s.w / 2 - 0.08 - K.gate.open), 0, s.line - 0.1);
  g.add(named(leaf, 'pintu-lorong'));
}

function triangle(run: number, rise: number, material: Material, x: number, y: number, z: number, flip: number): Mesh {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo(flip * run, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const mesh = new Mesh(new ShapeGeometry(shape), material);
  mesh.position.set(x, y, z);
  return named(mesh, 'tutup-atap');
}

function row(g: Group, s: GangShape, spec: KosGangSpec, r: -1 | 1): void {
  const { base } = STOREY;
  const { room, roof } = K;
  const mid = (s.court + s.end) / 2;
  const x = r * s.rowX;
  const inner = r * (K.gang / 2);
  g.add(named(tiled(room.d + 0.08, base, s.length + 0.04, x, base / 2, mid + 0.02), 'lantai-kamar'));
  g.add(named(texturedBox(room.d, room.h, s.length, TEX.plasterWhite(), 0.8, x, base + room.h / 2, mid, spec.wall), 'deret-kamar'));
  const wall = textured(TEX.plasterWhite(), 1, 1, spec.wall, DoubleSide);
  g.add(named(box(room.wall, roof.fall, s.length, wall, inner + r * (room.wall / 2), s.eave + roof.fall / 2, mid), 'dinding-atas'));
  for (const z of [s.court, s.end]) g.add(triangle(room.d - room.wall, roof.fall, wall, inner + r * room.wall, s.eave, z, r));
  const xi = inner - r * 0.1;
  const xo = r * (s.w / 2 + roof.over);
  const run = Math.abs(xo - xi);
  const drop = (roof.fall * run) / room.d;
  const height = (at: number): number => s.ridge - (roof.fall * (Math.abs(at) - K.gang / 2)) / room.d;
  const sheet = texturedBox(Math.hypot(run, drop), roof.sheet, s.length + 0.3, TEX.zinc(), 0.8, (xi + xo) / 2, 0, mid);
  sheet.position.y = height((xi + xo) / 2) + roof.sheet / 2 + 0.005;
  sheet.rotation.z = -r * Math.atan2(roof.fall, room.d);
  g.add(named(sheet, 'atap-seng'));
  for (let i = 1; i < s.perRow; i++)
    g.add(
      named(
        box(0.07, room.h - 0.02, 0.12, color(KOS.trim), inner - r * 0.015, base + (room.h - 0.02) / 2, s.court - i * room.w),
        'lis-kamar',
      ),
    );
  g.add(decal('splash', s.length, KOS.grime.base, r * (s.w / 2 + 0.006), base + KOS.grime.base / 2, mid, (r * Math.PI) / 2));
}

function rooms(g: Group, s: GangShape, spec: KosGangSpec): void {
  const { base } = STOREY;
  for (const room of gangRooms(s)) {
    const face = room.row * (K.gang / 2);
    const turn = room.row < 0 ? Math.PI / 2 : -Math.PI / 2;
    const door = doorUnit(spec.door, KOS.trim);
    door.position.set(face, base, room.door);
    door.rotation.y = turn;
    const win = windowUnit({ trim: KOS.trim, bars: true, shutters: '', window: 'nako', doorColor: spec.door });
    win.position.set(face - room.row * 0.05, base + K.window.y, room.window);
    win.rotation.y = turn;
    const step = box(K.step.d, base / 2, K.step.w, color(KOS.concrete), face - room.row * (K.step.d / 2), base / 4, room.door);
    g.add(named(door, 'pintu-kamar'), named(win, 'jendela-kamar'), named(step, 'undakan-kamar'));
  }
}

function cover(g: Group, s: GangShape, spec: KosGangSpec): void {
  const { lift, sheet, fiber, opacity, purlin, post } = K.cover;
  const steel = metal('#6b7075', 0.5, 0.6);
  const mid = (s.court + s.end) / 2;
  const top = s.cover;
  for (const r of [-1, 1]) {
    const x = r * (K.gang / 2 + K.room.wall / 2);
    g.add(thin(box(purlin, purlin, s.length, steel, x, top - sheet / 2 - purlin / 2, mid), 'gording'));
    const n = Math.max(1, Math.round(s.length / post));
    for (let i = 0; i <= n; i++) {
      const z = s.court - 0.05 - ((s.length - 0.1) * i) / n;
      g.add(thin(box(0.04, lift - purlin, 0.04, steel, x, s.ridge + (lift - purlin) / 2, z), 'tiang-atap'));
    }
  }
  const material =
    spec.cover === 'fiber'
      ? new MeshStandardMaterial({ color: fiber, transparent: true, opacity, roughness: 0.35, side: DoubleSide, depthWrite: false })
      : textured(TEX.zinc(), 2, s.length / 1.2);
  const roofing = box(K.gang + K.room.wall * 2 + 0.3, sheet, s.length + 0.2, material, 0, top, mid);
  roofing.castShadow = spec.cover !== 'fiber';
  if (spec.cover === 'fiber') Object.assign(roofing.userData, { shadow: false, seeThrough: true });
  g.add(named(roofing, spec.cover === 'fiber' ? 'atap-fiber' : 'atap-gang'));
}

function bath(g: Group, s: GangShape, spec: KosGangSpec, rand: () => number): void {
  const { base } = STOREY;
  const { d, h } = K.bath;
  const mid = (s.end + s.rear) / 2;
  g.add(named(tiled(s.w + 0.08, base, d + 0.04, 0, base / 2, mid - 0.02), 'lantai-kamar-mandi'));
  g.add(named(texturedBox(s.w, h, d, TEX.plasterWhite(), 0.8, 0, base + h / 2, mid, spec.wall), 'kamar-mandi'));
  const roofY = base + h;
  g.add(named(box(s.w + 0.1, 0.12, d + 0.1, textured(TEX.plaster(), 2, 1, KOS.concrete), 0, roofY + 0.06, mid), 'dak-kamar-mandi'));
  const door = doorUnit(KOS.doors[2], KOS.trim);
  door.position.set(0, base, s.end);
  g.add(named(door, 'pintu-kamar-mandi'));
  for (const dir of [-1, 1])
    g.add(
      box(0.5, 0.3, 0.03, color(KOS.trim), dir * (s.w / 4 + 0.4), base + h - 0.4, s.rear - 0.015),
      box(0.4, 0.2, 0.03, color('#3b4146'), dir * (s.w / 4 + 0.4), base + h - 0.4, s.rear - 0.03),
    );
  const { r, h: th, stand, inset, colors } = K.tank;
  const tx = -s.side * (s.w / 2 - inset);
  const tz = mid;
  const deck = roofY + 0.12;
  const steel = metal('#5f6468', 0.5, 0.6);
  for (const [dx, dz] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const)
    g.add(box(0.06, stand, 0.06, steel, tx + dx * (r - 0.1), deck + stand / 2, tz + dz * (r - 0.1)));
  g.add(box(r * 2, 0.06, r * 2, steel, tx, deck + stand + 0.03, tz));
  const tank = new Mesh(new CylinderGeometry(r, r, th, 20), color(colors[rand() < 0.5 ? 0 : 1]));
  tank.position.set(tx, deck + stand + 0.06 + th / 2, tz);
  g.add(named(tank, 'toren'));
}

function clothesLine(g: Group, s: GangShape, rand: () => number): void {
  const { y, wire, min, max } = K.line;
  const from = s.court - 0.4;
  const to = s.end + 0.4;
  g.add(thin(box(wire, wire, from - to, color('#d9d6cf'), 0, y, (from + to) / 2), 'tali-jemuran'));
  const pieces = min + Math.floor(rand() * (max - min + 1));
  for (let i = 0; i < pieces; i++) {
    const w = 0.35 + rand() * 0.25;
    const h = 0.35 + rand() * 0.2;
    const z = from - ((from - to) * (i + 0.5)) / pieces + (rand() - 0.5) * 0.2;
    const hex = KOS.cloth[Math.floor(rand() * KOS.cloth.length)] ?? KOS.cloth[0];
    g.add(thin(box(0.02, h, w, color(hex), 0, y - h / 2 - wire, z), 'jemuran'));
  }
}

export function kosGang(input: Partial<KosGangSpec> = {}): Group {
  const spec = { ...DEFAULT_KOS_GANG, ...input };
  const s = kosGangShape(spec);
  const rand = seeded(spec.seed * 2654435761 + 5);
  const g = new Group();
  g.name = 'kos_gang';
  house(g, s, spec);
  boundary(g, s, spec);
  gate(g, s);
  for (const r of [-1, 1] as const) row(g, s, spec, r);
  rooms(g, s, spec);
  cover(g, s, spec);
  bath(g, s, spec, rand);
  clothesLine(g, s, rand);
  for (const slot of kosGangPlan(spec)) {
    const item = placeItem(slot);
    if (item) g.add(item);
  }
  if (spec.sign !== '') {
    const board = kosBoard(spec.sign);
    const gateFrom = s.gateX - s.side * (HOUSE.yard.gate / 2);
    board.position.set(gateFrom - s.side * (KOS.sign.w / 2 + K.sign.gap), HOUSE.yard.besi - KOS.sign.h / 2 - K.sign.y, s.line + 0.12);
    g.add(board);
  }
  return g;
}
