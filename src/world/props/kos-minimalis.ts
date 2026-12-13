import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { NIGHT_GLOW } from '../../config/lighting';
import { KOS, KOS_MINIMALIS, STOREY } from '../../config/world';
import { markGlow } from '../../render/glow';
import { glass, windowUnit } from './buildings';
import { box, color, metal, textured, texturedBox } from './kit';
import { decal, placeItem } from './kos-life';
import {
  DEFAULT_KOS_MINIMALIS,
  floorBase,
  kosMinimalisPlan,
  kosMinimalisShape,
  sideRoomZ,
  type KosMinimalisSpec,
  type MinimalisShape,
} from './kos-minimalis-plan';
import { lettering } from './signs';
import { TEX } from './textures';

const K = KOS_MINIMALIS;

const named = (mesh: Mesh, name: string): Mesh => {
  mesh.name = name;
  return mesh;
};

function shell(g: Group, s: MinimalisShape, spec: KosMinimalisSpec): void {
  const { base } = STOREY;
  const { plank, parapet } = K;
  g.add(named(box(s.w + 0.08, base, s.d + 0.08, color(K.plinth), 0, base / 2, 0), 'plint-gedung'));
  g.add(texturedBox(s.w, s.top - base, s.d, TEX.plasterWhite(), 0.9, 0, base + (s.top - base) / 2, 0, spec.wall));
  const W = s.w + plank.over * 2;
  const D = s.d + plank.over * 2;
  g.add(named(box(W, plank.h, D, color(plank.color), 0, s.top + plank.h / 2, 0), 'list-plank'));
  const y = s.top + plank.h + parapet / 2;
  const wall = color(spec.wall);
  const t = 0.15;
  for (const z of [-1, 1]) g.add(box(W, parapet, t, wall, 0, y, z * (D / 2 - t / 2)));
  for (const x of [-1, 1]) g.add(box(t, parapet, D - t * 2, wall, x * (W / 2 - t / 2), y, 0));
  const { r, h, stand, color: tankColor, inset } = K.tank;
  const tx = -s.entry * (s.w / 2 - inset);
  const tz = -s.d / 2 + inset;
  const roofY = s.top + plank.h;
  const steel = metal('#5f6468', 0.5, 0.6);
  for (const [dx, dz] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const)
    g.add(box(0.06, stand, 0.06, steel, tx + dx * (r - 0.1), roofY + stand / 2, tz + dz * (r - 0.1)));
  g.add(box(r * 2, 0.06, r * 2, steel, tx, roofY + stand + 0.03, tz));
  const tank = new Mesh(new CylinderGeometry(r, r, h, 20), color(tankColor));
  tank.position.set(tx, roofY + stand + 0.06 + h / 2, tz);
  tank.name = 'toren';
  g.add(tank);
}

function feature(g: Group, s: MinimalisShape, spec: KosMinimalisSpec): void {
  const look = K.cladding[spec.cladding];
  const tex = spec.cladding === 'batu' ? TEX.andesite() : TEX.ceramic();
  const cx = (s.feature.from + s.feature.to) / 2;
  const clad = texturedBox(K.feature.w, s.top, K.feature.depth, tex, look.density, cx, s.top / 2, s.front + K.feature.depth / 2, look.tint);
  clad.name = 'dinding-aksen';
  g.add(clad);
  if (spec.sign === '') return;
  const n = K.name;
  const plateW = K.feature.w - 0.2;
  const plateH = n.h + 0.18;
  const y = K.canopy.y + K.canopy.slab + n.lift + plateH / 2;
  const z = s.front + K.feature.depth + n.plate / 2;
  g.add(named(box(plateW, plateH, n.plate, color(n.back), cx, y, z), 'papan-nama-kos'));
  const { mesh } = lettering(spec.sign, { ink: n.ink, glow: n.glow }, n.h, plateW - 0.12);
  mesh.position.set(cx, y, z + n.plate / 2 + 0.004);
  g.add(mesh);
}

function pane(g: Group, w: number, h: number, x: number, y: number, z: number, frame: Material, rows: number): void {
  const { frame: f, mullion } = K.window;
  g.add(box(w, h, 0.02, glass(), x, y, z + 0.01));
  g.add(box(w + f * 2, f, 0.08, frame, x, y + h / 2 + f / 2, z + 0.04));
  g.add(box(w + f * 2, f, 0.08, frame, x, y - h / 2 - f / 2, z + 0.04));
  for (const side of [-1, 1]) g.add(box(f, h, 0.08, frame, x + side * (w / 2 + f / 2), y, z + 0.04));
  const cols = Math.max(1, Math.round(w / 1.1));
  for (let c = 1; c < cols; c++) g.add(box(mullion, h + f, 0.06, frame, x - w / 2 + (w * c) / cols, y, z + 0.035));
  for (let r = 1; r <= rows; r++) g.add(box(w + f, mullion, 0.036, frame, x, y + h / 2 - (h * r) / (rows + 2), z + 0.03));
}

function entrance(g: Group, s: MinimalisShape): void {
  const { base } = STOREY;
  const { w, h } = K.entry;
  const frame = metal(K.window.color, 0.4, 0.6);
  const door = new Group();
  door.name = 'pintu-utama';
  door.position.set(s.doorX, base, s.front);
  door.add(box(w, h, 0.03, glass(), 0, h / 2, 0.02));
  door.add(box(0.05, h + 0.03, 0.06, frame, 0, (h + 0.03) / 2, 0.04));
  for (const side of [-1, 1]) door.add(box(0.06, h, 0.12, frame, side * (w / 2 + 0.03), h / 2, 0.04));
  door.add(box(w + 0.12, 0.06, 0.12, frame, 0, h + 0.03, 0.04));
  const steel = metal('#c9ccd0', 0.3, 0.9);
  for (const side of [-1, 1]) door.add(box(0.025, 0.7, 0.025, steel, side * 0.12, 1.05, 0.1));
  g.add(door);
  const { d, over } = K.step;
  g.add(named(box(w + over * 2, base / 2, d, color(K.plinth), s.doorX, base / 4, s.front + 0.04 + d / 2), 'undakan-utama'));
  const c = K.canopy;
  const slab = box(w + c.reach * 2, c.slab, c.d - 0.02, color('#d8d6d0'), s.doorX, c.y + c.slab / 2, s.front + 0.02 + (c.d - 0.02) / 2);
  slab.name = 'kanopi-beton';
  g.add(slab);
  const lamp = markGlow(new MeshStandardMaterial({ color: '#fff6e0', roughness: 0.5 }), NIGHT_GLOW.lamp);
  g.add(named(box(c.light, 0.02, c.light, lamp, s.doorX, c.y - 0.01, s.front + c.d / 2), 'lampu-kanopi'));
}

function facade(g: Group, s: MinimalisShape, spec: KosMinimalisSpec): void {
  const frameMat = metal(K.window.color, 0.4, 0.6);
  const { base } = STOREY;
  const gw = K.window.ground;
  const outer = -s.entry * (s.w / 2 - 0.5);
  const inner0 = s.doorX - s.entry * (K.entry.w / 2 + 0.5);
  const lw = Math.abs(inner0 - outer);
  if (lw > 0.8) pane(g, lw, gw.h, (outer + inner0) / 2, base + gw.sill + gw.h / 2, s.front, frameMat, 0);
  const f = K.frame;
  const yLo = floorBase(1) + f.lift;
  const yHi = s.top;
  const faceW = s.face.to - s.face.from;
  const cx = (s.face.from + s.face.to) / 2;
  const z = s.front + f.depth / 2;
  const fm = color(spec.frame);
  g.add(named(box(faceW, f.t, f.depth, fm, cx, yHi - f.t / 2, z), 'bingkai-fasad'));
  g.add(named(box(faceW, f.t, f.depth, fm, cx, yLo + f.t / 2, z), 'bingkai-fasad'));
  for (const side of [-1, 1])
    g.add(named(box(f.t, yHi - yLo - f.t * 2, f.depth, fm, cx + side * (faceW / 2 - f.t / 2), (yLo + yHi) / 2, z), 'bingkai-fasad'));
  const inner = faceW - f.t * 2;
  for (let fl = 2; fl < s.floors; fl++)
    g.add(named(box(inner, f.band, f.depth * 0.6, fm, cx, floorBase(fl), s.front + f.depth * 0.3), 'lis-lantai'));
  const bays = Math.max(1, Math.round(inner / K.bay));
  const bayW = inner / bays;
  const ww = bayW - K.window.gap;
  for (let fl = 1; fl < s.floors; fl++)
    for (let i = 0; i < bays; i++) {
      const x = s.face.from + f.t + bayW * (i + 0.5);
      pane(g, ww, K.window.h, x, floorBase(fl) + K.window.sill + K.window.h / 2, s.front, frameMat, 1);
    }
  const wood = textured(TEX.woodFine(), 1, 3, spec.wood);
  const sl = K.slats;
  const slatH = yHi - yLo - f.t * 2;
  const run = bayW * sl.bays;
  const x0 = s.entry > 0 ? s.face.from + f.t : s.face.to - f.t - run;
  const count = Math.floor(run / sl.pitch);
  for (let i = 0; i < count; i++)
    g.add(named(box(sl.w, slatH, sl.depth, wood, x0 + sl.pitch * (i + 0.5), (yLo + yHi) / 2, s.front + f.depth - sl.back), 'kisi-kayu'));
  for (const y of [yLo + f.t + 0.25, yHi - f.t - 0.25])
    g.add(box(run, 0.04, 0.03, frameMat, x0 + run / 2, y, s.front + f.depth - sl.back - sl.depth / 2 - 0.015));
}

function sides(g: Group, s: MinimalisShape): void {
  for (let fl = 0; fl < s.floors; fl++)
    for (const side of [-1, 1])
      for (let r = 0; r < s.sideRooms; r++) {
        const win = windowUnit({ trim: K.window.color, window: K.side.window, bars: fl === 0, shutters: '' });
        win.position.set(side * (s.w / 2 + 0.05), floorBase(fl) + 1.35, sideRoomZ(s, r));
        win.rotation.y = side * (Math.PI / 2);
        win.name = 'jendela-kamar';
        g.add(win);
      }
}

function fenceRun(g: Group, a: number, b: number, at: number, along: 'x' | 'z', wall: Material, iron: Material): void {
  const f = K.fence;
  const length = b - a;
  const mid = (a + b) / 2;
  const place = (w: number, h: number, d: number, m: Material, y: number) =>
    along === 'x' ? box(w, h, d, m, mid, y, at) : box(d, h, w, m, at, y, mid);
  g.add(place(length, f.base, f.thick, wall, f.base / 2));
  const rows = Math.floor((f.h - f.base - 0.05) / f.pitch);
  for (let i = 0; i < rows; i++) g.add(place(length - f.post, f.slat, 0.04, iron, f.base + 0.08 + f.pitch * i + f.slat / 2));
}

function fence(g: Group, s: MinimalisShape, spec: KosMinimalisSpec): void {
  const f = K.fence;
  const wall = color(spec.wall);
  const iron = metal(K.window.color, 0.5, 0.6);
  const cap = color(K.plank.color);
  const lineZ = s.line - f.thick / 2;
  const half = s.w / 2;
  for (const [a, b] of [
    [-half, s.gate.from],
    [s.gate.to, half],
  ] as const)
    if (b - a > f.post * 2) fenceRun(g, a + f.post, b - f.post, lineZ, 'x', wall, iron);
  for (const side of [-1, 1])
    fenceRun(g, s.front + K.feature.depth + 0.02, s.line - f.thick / 2 - f.post / 2, side * (half - f.thick / 2), 'z', wall, iron);
  const posts = [-half + f.post / 2, s.gate.from - f.post / 2, s.gate.to + f.post / 2, half - f.post / 2].filter(
    (x) => Math.abs(x) <= half,
  );
  for (const x of new Set(posts.map((v) => Number(v.toFixed(3))))) {
    g.add(named(box(f.post, f.h + 0.1, f.post, wall, x, (f.h + 0.1) / 2, lineZ), 'tiang-pagar'));
    g.add(box(f.post + 0.06, f.cap, f.post + 0.06, cap, x, f.h + 0.1 + f.cap / 2, lineZ));
  }
}

function gate(g: Group, s: MinimalisShape): void {
  const { w, h, rail, slat, pitch } = K.gate;
  const iron = metal(K.window.color, 0.5, 0.6);
  const leaf = new Group();
  leaf.name = 'gerbang-geser';
  const z = s.line - K.fence.thick - 0.1;
  leaf.add(box(w, 0.05, 0.05, iron, 0, rail + 0.025, 0), box(w, 0.05, 0.05, iron, 0, h - 0.025, 0));
  for (const side of [-1, 1]) leaf.add(box(0.05, h - rail - 0.1, 0.05, iron, side * (w / 2 - 0.025), rail + (h - rail) / 2, 0));
  const rows = Math.floor((h - rail - 0.2) / pitch);
  for (let i = 0; i < rows; i++) leaf.add(box(w - 0.1, slat, 0.03, iron, 0, rail + 0.12 + pitch * i + slat / 2, 0.005));
  const slide = 0.78;
  leaf.position.set(s.gateX - s.entry * w * slide, 0, z);
  const track = box(w * (1 + slide), rail, 0.07, iron, s.gateX - (s.entry * w * slide) / 2, rail / 2, z);
  track.name = 'rel-gerbang';
  g.add(leaf, track);
}

function parking(g: Group, s: MinimalisShape): void {
  const p = K.park;
  const steel = metal(K.window.color, 0.5, 0.6);
  const width = s.park.to - s.park.from;
  const cx = (s.park.from + s.park.to) / 2;
  const zf = s.line - p.back;
  const posts = Math.max(2, Math.ceil(width / 3.2) + 1);
  for (let i = 0; i < posts; i++) {
    const x = s.park.from + 0.15 + ((width - 0.3) * i) / (posts - 1);
    g.add(named(box(p.post, p.h - 0.1, p.post, steel, x, (p.h - 0.1) / 2, zf), 'tiang-parkir'));
  }
  g.add(box(width, 0.1, 0.1, steel, cx, p.h - 0.05, zf));
  g.add(box(width, 0.1, 0.08, steel, cx, p.h + p.rise - 0.05, s.front + 0.05));
  const reach = zf - s.front + 0.25;
  const sheet = box(
    width + 0.1,
    p.sheet,
    Math.hypot(reach, p.rise),
    color(p.roof),
    cx,
    p.h + p.rise / 2 + p.sheet / 2,
    s.front + reach / 2,
  );
  sheet.rotation.x = Math.atan2(p.rise, reach);
  sheet.name = 'atap-parkir';
  g.add(sheet);
}

export function kosMinimalis(input: Partial<KosMinimalisSpec> = {}): Group {
  const spec = { ...DEFAULT_KOS_MINIMALIS, ...input };
  const s = kosMinimalisShape(spec);
  const g = new Group();
  g.name = 'kos_minimalis';
  shell(g, s, spec);
  feature(g, s, spec);
  entrance(g, s);
  facade(g, s, spec);
  sides(g, s);
  fence(g, s, spec);
  gate(g, s);
  parking(g, s);
  for (const slot of kosMinimalisPlan(spec)) {
    const item = placeItem(slot);
    if (item) g.add(item);
  }
  for (const dir of [-1, 1])
    g.add(decal('splash', s.d, KOS.grime.base, dir * (s.w / 2 + 0.006), STOREY.base + KOS.grime.base / 2, 0, (dir * Math.PI) / 2));
  return g;
}
