import { CylinderGeometry, Group, Mesh, MeshLambertMaterial, PlaneGeometry, type Object3D } from 'three';
import { KOS } from '../../config/world';
import { keep } from '../../render/material';
import { asset, assetReady, bounds, fit } from './assets';
import { darker, WINDOW } from './buildings';
import { box, color, metal, textured } from './kit';
import { kosFloors, kosRooms, kosSize, levelY, stairLayout, type KosSpec } from './kos-plan';
import { lettering } from './signs';
import { grime, repeated, TEX } from './textures';
import { kosLifePlan, type Slot } from './kos-life-plan';
import { lampPool } from './utility';
import { seeded } from './variety';
import { vehicle, vehicleReady } from './vehicles';

const grimeMaterials = new Map<string, MeshLambertMaterial>();

function grimeMaterial(kind: 'streak' | 'splash', repeat: number): MeshLambertMaterial {
  const key = `${kind}:${repeat.toFixed(2)}`;
  const cached = grimeMaterials.get(key);
  if (cached) return cached;
  const m = new MeshLambertMaterial({
    map: repeated(grime(kind), repeat, 1),
    transparent: true,
    opacity: KOS.grime.opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.name = `noda:${kind}`;
  grimeMaterials.set(key, keep(m));
  return m;
}

export function decal(kind: 'streak' | 'splash', w: number, h: number, x: number, y: number, z: number, turn = 0): Mesh {
  const m = new Mesh(new PlaneGeometry(w, h), grimeMaterial(kind, Math.max(1, Math.round(w / 1.5))));
  m.position.set(x, y, z);
  m.rotation.y = turn;
  m.name = 'noda';
  m.userData.shadow = false;
  return m;
}

function curtain(g: Group, x: number, y: number, z: number, hex: string, seed: number): void {
  const rand = seeded(seed);
  const { w, h, transom, bar } = WINDOW;
  const top = h / 2 - transom - bar / 2 - 0.005;
  const bottom = -h / 2 + 0.01;
  const ch = top - bottom;
  const light = color(darker(hex, 0.78));
  const dark = color(darker(hex, 0.64));
  for (const side of [-1, 1]) {
    const cover = 0.22 + rand() * 0.28;
    const folds = 3;
    const fw = (w * cover) / folds;
    for (let i = 0; i < folds; i++) {
      const fold = box(fw, ch, 0.008, i % 2 ? dark : light, x + side * (w / 2 - fw * (i + 0.5)), y + (top + bottom) / 2, z);
      fold.name = 'gorden';
      g.add(fold);
    }
  }
}

function conduits(g: Group, x: number, y: number, front: number, ceiling: number): void {
  const c = KOS.meter.conduit;
  const from = y + KOS.meter.y + KOS.items.meter.h;
  const conduit = box(c, ceiling - from - 0.12, c, color('#eeeae2'), x, (from + ceiling - 0.12) / 2, front + c / 2 + 0.01);
  conduit.name = 'pipa-kabel';
  g.add(conduit);
}

function glow(g: Group, x: number, z: number, floor: number, span: number): void {
  const pool = new Mesh(new PlaneGeometry(KOS.lamp.pool, span), lampPool());
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, floor + 0.012, z);
  pool.name = 'cahaya-teras';
  pool.userData.shadow = false;
  g.add(pool);
}

export function placeItem(slot: Pick<Slot, 'item' | 'vehicle' | 'x' | 'y' | 'z' | 'turn' | 'wall'>): Object3D | null {
  if (slot.item === 'motor') {
    if (!slot.vehicle || !vehicleReady(slot.vehicle)) return null;
    const bike = vehicle(slot.vehicle);
    bike.position.set(slot.x, slot.y, slot.z);
    bike.rotation.y = slot.turn;
    return bike;
  }
  const spec = KOS.items[slot.item];
  if (!assetReady(spec.file)) return null;
  const model = fit(asset(spec.file), spec.h);
  if ('shadow' in spec)
    model.traverse((node) => {
      node.userData.shadow = false;
    });
  const holder = new Group();
  holder.add(model);
  holder.rotation.y = spec.yaw;
  const back = slot.wall ? 0.005 - bounds(holder).min.z : 0;
  const outer = new Group();
  outer.add(holder);
  outer.rotation.y = slot.turn;
  outer.name = `kos-${slot.item}`;
  outer.position.set(slot.x + Math.sin(slot.turn) * back, slot.y, slot.z + Math.cos(slot.turn) * back);
  return outer;
}

function rooms(g: Group, spec: KosSpec): void {
  const { W, D, front } = kosSize(spec);
  const floors = kosFloors(spec.floors);
  const plan = kosLifePlan(spec);
  for (let f = 0; f < floors; f++) {
    const y = f === 0 ? KOS.base : levelY(f);
    const ceiling = f + 1 < floors ? levelY(f + 1) - KOS.slab : levelY(floors);
    const c = KOS.meter.conduit;
    const run = box(W - 0.2, c, c, color('#eeeae2'), 0, ceiling - 0.12 + c / 2, front + 0.025);
    run.name = 'pipa-kabel';
    g.add(run);
    for (let r = 0; r < kosRooms(spec.rooms); r++) {
      const cx = -W / 2 + KOS.room * (r + 0.5);
      conduits(g, cx + KOS.meter.x, y, front, ceiling);
      glow(g, cx + KOS.lamp.x + 0.3, (front + D / 2) / 2, y, KOS.selasar - 0.05);
    }
  }
  for (const d of plan.dressing) {
    const y = d.floor === 0 ? KOS.base : levelY(d.floor);
    const cx = -W / 2 + KOS.room * (d.room + 0.5);
    if (d.curtain) curtain(g, cx + 0.7, y + 1.45, front + 0.05 + 0.036, d.curtain, d.room + d.floor * 7);
    if (d.mat) {
      const mat = box(0.62, 0.014, 0.4, textured(TEX.fabric(), 1, 1, d.mat), cx - 0.75, y + 0.007, front + 0.32);
      mat.name = 'keset';
      g.add(mat);
    }
  }
  for (const slot of plan.slots) {
    const placed = placeItem(slot);
    if (placed) g.add(placed);
  }
}

export function kosBoard(text: string): Group {
  const s = KOS.sign;
  const g = new Group();
  const board = box(s.w, s.h, s.d, color(s.paper), 0, 0, 0);
  board.name = 'papan-kos';
  g.add(board, box(s.w + 0.04, 0.03, s.d + 0.01, color(s.ink), 0, s.h / 2 - 0.015, 0));
  const { mesh } = lettering(text, { ink: s.ink }, s.h * 0.62, s.w * 0.9);
  mesh.position.set(0, -0.02, s.d / 2 + 0.004);
  g.add(mesh);
  return g;
}

function sign(g: Group, spec: KosSpec): void {
  if (spec.sign === '') return;
  const { W, D } = kosSize(spec);
  const s = KOS.sign;
  const side = stairLayout(spec).side;
  const board = kosBoard(spec.sign);
  board.position.set(
    side * (W / 2 - s.w / 2 - 0.35),
    levelY(1) + KOS.rail.h / 2 + 0.05,
    D / 2 - 0.08 + KOS.rail.pipe / 2 + s.d / 2 + 0.005,
  );
  g.add(board);
}

function downpipe(g: Group, x: number, z: number, top: number): void {
  const { r, color: hex } = KOS.pipe;
  const mat = color(hex);
  const pipe = new Mesh(new CylinderGeometry(r, r, top - r, 10), mat);
  pipe.position.set(x, r + (top - r) / 2, z);
  pipe.name = 'pipa-talang';
  g.add(pipe);
  const shoe = new Mesh(new CylinderGeometry(r, r, 0.22, 10), mat);
  shoe.rotation.x = Math.PI / 2;
  shoe.position.set(x, r, z + 0.08);
  g.add(shoe);
  for (let y = 1; y < top - 0.3; y += 1.2) g.add(box(r * 2 + 0.03, 0.04, r * 2 + 0.03, metal('#8d9399', 0.5, 0.5), x, y, z));
}

function weather(g: Group, spec: KosSpec): void {
  const { W, D, front } = kosSize(spec);
  const lay = stairLayout(spec);
  const top = levelY(kosFloors(spec.floors));
  const { base, streak } = KOS.grime;
  const bare = -lay.side;
  const wall = KOS.d;
  const zc = (front - D / 2) / 2;
  g.add(decal('splash', W, base, 0, KOS.base + base / 2, front + 0.006));
  g.add(decal('splash', wall, base, bare * (W / 2 + 0.006), KOS.base + base / 2, zc, (bare * Math.PI) / 2));
  g.add(decal('streak', wall, streak, bare * (W / 2 + 0.006), top - streak / 2, zc, (bare * Math.PI) / 2));
  if (spec.roof === 'datar') {
    const full = W + lay.zone;
    const cx = (lay.side * lay.zone) / 2;
    const h = KOS.parapet + KOS.slab;
    g.add(decal('streak', full, h, cx, top + h / 2, D / 2 + 0.006));
    downpipe(g, bare * (W / 2 + KOS.pipe.r + 0.04), D / 2 - 0.55, top + KOS.slab + 0.1);
    return;
  }
  const { w, h } = KOS.gutter;
  const full = W + lay.zone + KOS.over * 2;
  const cx = (lay.side * lay.zone) / 2;
  const half = D / 2 + KOS.over;
  for (const z of [half - w / 2, -half + w / 2]) {
    const gutter = box(full, h, w, color(KOS.pipe.color), cx, top + KOS.slab - h / 2 + 0.02, z);
    gutter.name = 'talang';
    g.add(gutter);
  }
  downpipe(g, cx + bare * (full / 2 - 0.3), -half + w / 2, top + KOS.slab - h + 0.02);
}

export function kosLife(g: Group, spec: KosSpec): void {
  const life = new Group();
  life.name = 'kehidupan-kos';
  rooms(life, spec);
  sign(life, spec);
  weather(life, spec);
  g.add(life);
}
