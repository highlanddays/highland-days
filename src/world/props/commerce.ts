import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { NIGHT_GLOW } from '../../config/lighting';
import { APRON, MINIMARKET, PAVING, RUKO, SHOP_SIGNS } from '../../config/world';
import { markGlow } from '../../render/glow';
import { keep } from '../../render/material';
import { glass, windowUnit } from './buildings';
import { box, color, metal, ramp, textured } from './kit';
import { shopSign } from './signs';
import { TEX } from './textures';
import { rukoSize, rukoUnits, seeded, type RukoUnit } from './variety';

const TRIM = '#f3efe2';
const ALU = '#b9bec2';
const CONCRETE = '#b5b0a6';
const IRON = '#2c2f33';

export interface RukoSpec {
  units: number;
  floors: number;
  d: number;
  signs: readonly string[];
  seed: number;
}

const shared = new Map<string, Material>();

function once<T extends Material>(key: string, make: () => T): T {
  const found = shared.get(key);
  if (found) return found as T;
  const made = keep(make());
  made.name = key;
  shared.set(key, made);
  return made;
}

const shopLight = () => once('isi-toko', () => markGlow(new MeshStandardMaterial({ color: '#3a332c', roughness: 0.9 }), NIGHT_GLOW.window));
const ceilingLight = () =>
  once('lampu-plafon', () =>
    markGlow(new MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.4 }), { color: '#ffffff', intensity: 1.4 }),
  );
const litFloor = (key: string, hex: string, intensity: number) =>
  once(key, () => markGlow(new MeshStandardMaterial({ color: hex, roughness: 0.6 }), { color: '#fff8ea', intensity }));
const clearGlass = () =>
  once('kaca-etalase', () =>
    markGlow(
      new MeshStandardMaterial({ color: '#a9cbd8', transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.2, depthWrite: false }),
      { color: '#eaf4ff', intensity: 0.55 },
    ),
  );

function shutterFront(g: Group, u: RukoUnit, cx: number, front: number, rand: () => number): void {
  const { base, shutter: s, shelf } = RUKO;
  const steel = metal('#7d8388', 0.5, 0.6);
  g.add(box(s.w + 0.12, s.box, 0.3, color(u.shutter), cx, base + s.h + s.box / 2, front + 0.15));
  for (const side of [-1, 1]) g.add(box(s.guide, s.h, 0.08, steel, cx + side * (s.w / 2 + s.guide / 2), base + s.h / 2, front + 0.04));
  if (u.front === 'tutup') {
    const roll = box(
      s.w,
      s.h,
      s.depth,
      once(`pintu-gulung:${u.shutter}`, () => textured(TEX.rolling(), 1, s.h * 2.5, u.shutter)),
      cx,
      base + s.h / 2,
      front + s.depth / 2,
    );
    roll.name = 'pintu-gulung';
    g.add(roll);
    g.add(box(0.5, 0.04, 0.03, steel, cx, base + 0.3, front + s.depth + 0.015));
    g.add(box(0.07, 0.1, 0.04, metal('#c9a54a', 0.3, 0.8), cx, base + 0.22, front + s.depth + 0.02));
    return;
  }
  if (u.front === 'teralis') {
    g.add(box(s.w, s.h, 0.02, glass(), cx, base + s.h / 2, front + 0.01));
    const iron = color(IRON);
    for (let x = -s.w / 2 + 0.08; x < s.w / 2 - 0.05; x += 0.14)
      g.add(box(0.025, s.h - 0.02, 0.025, iron, cx + x, base + s.h / 2, front + 0.05));
    for (const y of [0.35, s.h / 2, s.h - 0.25]) g.add(box(s.w - 0.04, 0.04, 0.045, iron, cx, base + y, front + 0.05));
    return;
  }
  g.add(box(s.w, s.h, 0.02, shopLight(), cx, base + s.h / 2, front + 0.01));
  const wood = color('#8a6a4a');
  for (let r = 0; r < shelf.rows; r++) {
    const y = base + 0.5 + r * 0.65;
    g.add(box(s.w - 0.3, 0.04, shelf.depth, wood, cx, y, front + 0.02 + shelf.depth / 2));
    const step = (s.w - 0.5) / shelf.goods;
    for (let k = 0; k < shelf.goods; k++) {
      const h = 0.18 + Math.round(rand() * 4) * 0.04 + r * 0.005;
      const w = step * (0.55 + rand() * 0.25);
      const hex = RUKO.looks.goods[Math.floor(rand() * RUKO.looks.goods.length)] ?? '#ffffff';
      g.add(box(w, h, 0.2, color(hex), cx - (s.w - 0.5) / 2 + step * (k + 0.5), y + 0.02 + h / 2, front + 0.17));
    }
  }
  for (let k = 0; k < 7; k++) {
    const hex = RUKO.looks.goods[(k * 3) % RUKO.looks.goods.length] ?? '#ffffff';
    g.add(box(0.13, 0.62, 0.012, color(hex), cx - 0.6 + k * 0.2, base + s.h - 0.42, front + shelf.depth + 0.04));
  }
}

function upperFloors(g: Group, u: RukoUnit, cx: number, front: number, floors: number): void {
  const { base, ground, upper } = RUKO;
  for (let f = 1; f < floors; f++) {
    const y0 = base + ground + (f - 1) * upper;
    const xs = u.window === 'lebar' ? [cx] : [cx - 0.95, cx + 0.95];
    for (const x of xs) {
      const win = windowUnit({ trim: TRIM, bars: f === 1 && u.front === 'teralis', shutters: '', window: u.window, doorColor: '#7a4a28' });
      win.position.set(x, y0 + 1.45, front + 0.05);
      g.add(win);
    }
    if (u.ac && f === floors - 1) {
      g.add(box(0.75, 0.5, 0.3, color('#ecebe6'), cx + 1.05, y0 + 0.5, front + 0.17));
      const fan = new Mesh(new CylinderGeometry(0.17, 0.17, 0.02, 12), color('#4a4f55'));
      fan.rotation.x = Math.PI / 2;
      fan.position.set(cx + 0.95, y0 + 0.5, front + 0.33);
      g.add(fan);
    }
  }
}

function rooftop(g: Group, u: RukoUnit, cx: number, top: number, d: number): void {
  if (!u.tank) return;
  const roof = top + 0.12;
  g.add(box(1.1, 0.7, 1.1, color(CONCRETE), cx, roof + 0.35, -d / 2 + 1.4));
  const tank = new Mesh(new CylinderGeometry(0.5, 0.5, 1.05, 14), color(u.accent === '#2f6f9a' ? '#e07a2e' : '#3f7fc4'));
  tank.position.set(cx, roof + 0.7 + 0.525, -d / 2 + 1.4);
  g.add(tank);
}

export function ruko(spec: RukoSpec): Group {
  const { unit: U, base, ground, upper, walk, pilaster: p, band, canopy, cornice, sign } = RUKO;
  const { w: W, floors } = rukoSize(spec.units, spec.floors);
  const count = W / U;
  const D = spec.d;
  const H = ground + (floors - 1) * upper;
  const top = base + H;
  const front = D / 2;
  const rand = seeded(spec.seed);
  const units = rukoUnits(rand, count);
  const g = new Group();
  g.name = 'ruko';
  g.add(
    box(
      W + p.w,
      base,
      D + walk,
      once(`selasar:${String(W)}:${String(D)}`, () =>
        textured(TEX.paving(), (W + p.w) / PAVING.surfaceMeters, (D + walk) / PAVING.surfaceMeters),
      ),
      0,
      base / 2,
      walk / 2,
    ),
  );
  const trim = color(TRIM);
  for (const [i, u] of units.entries()) {
    const cx = -W / 2 + U * (i + 0.5);
    const wall = once(`dinding-ruko:${u.wall}:${String(H)}`, () => textured(TEX.plasterWhite(), U * 0.9, H * 0.9, u.wall));
    const body = box(U, H, D, wall, cx, base + H / 2, 0);
    body.name = 'ruko-unit';
    g.add(body);
    g.add(box(U, 0.12, D - 0.2, color(CONCRETE), cx, top + 0.06, -0.1));
    g.add(box(U, u.parapet, 0.2, wall, cx, top + u.parapet / 2, front - 0.1));
    g.add(box(U - 0.02, cornice.h, cornice.d, trim, cx, top + u.parapet + cornice.h / 2, front - 0.22 + cornice.d / 2));
    g.add(box(U - 0.4, 0.16, 0.02, color(u.accent), cx, top + u.parapet * 0.45, front + 0.01));
    shutterFront(g, u, cx, front, rand);
    upperFloors(g, u, cx, front, floors);
    rooftop(g, u, cx, top, D);
    const text = spec.signs[i] ?? '';
    if (text !== '') {
      const board = shopSign(text, u.signStyle, u.accent, sign.width);
      const y = base + canopy.y + canopy.slab + 0.04 + SHOP_SIGNS.height / 2 + sign.lift - 0.25;
      board.position.set(cx, y, front + walk - 0.2);
      board.rotation.x = -0.08;
      g.add(board);
      for (const side of [-1, 1])
        g.add(box(0.04, 0.3, 0.04, color(IRON), cx + side * 1.1, base + canopy.y + canopy.slab + 0.15, front + walk - 0.26));
    }
  }
  for (let k = 0; k <= count; k++) {
    const left = units[k - 1]?.parapet ?? 0;
    const right = units[k]?.parapet ?? 0;
    const h = H + Math.max(left, right) + cornice.h + 0.06;
    g.add(box(p.w, h, p.d + p.sink, trim, -W / 2 + k * U, base + h / 2, front + (p.d - p.sink) / 2));
  }
  for (let f = 2; f < floors; f++)
    g.add(box(W - 0.02, band.h, band.d + 0.01, trim, 0, base + ground + (f - 1) * upper, front + (band.d - 0.01) / 2));
  for (const side of [-1, 1])
    for (let f = 1; f < floors; f++)
      for (const z of [-D / 4, D / 4]) {
        const win = windowUnit({ trim: TRIM, bars: false, shutters: '', window: 'nako' });
        win.position.set(side * (W / 2 + 0.05), base + ground + (f - 1) * upper + 1.45, z);
        win.rotation.y = side * (Math.PI / 2);
        g.add(win);
      }
  const cy = base + canopy.y;
  g.add(box(W + canopy.over * 2, canopy.slab, walk, color('#e9e5dc'), 0, cy + canopy.slab / 2, front + walk / 2));
  g.add(box(W + canopy.over * 2, 0.3, 0.08, trim, 0, cy + canopy.slab - 0.11, front + walk + 0.04));
  const apron = { width: W + p.w, run: RUKO.curb + APRON.bite, top: base, bottom: -APRON.sink, thick: APRON.thick };
  g.add(ramp(apron, color(APRON.color), front + walk));
  return g;
}

function shelves(g: Group, rand: () => number): void {
  const { w, d, base, aisles, colors } = MINIMARKET;
  const len = w * 0.55;
  for (let a = 0; a < aisles; a++) {
    const z = -d / 2 + 2 + a * 1.45;
    g.add(box(len, 1.6, 0.5, color(colors.shelf), -0.6, base + 0.8, z));
    for (const side of [-1, 1])
      for (let r = 0; r < 4; r++)
        for (let s = 0; s < 3; s++) {
          const hex = RUKO.looks.goods[Math.floor(rand() * RUKO.looks.goods.length)] ?? '#ffffff';
          const seg = len / 3 - 0.06;
          g.add(box(seg, 0.22 + s * 0.01, 0.04, color(hex), -0.6 - len / 3 + s * (len / 3), base + 0.32 + r * 0.36, z + side * 0.27));
        }
  }
  g.add(box(w - 1.4, 2.1, 0.6, color('#e8eef2'), 0, base + 1.05, -d / 2 + MINIMARKET.wall + 0.3));
  for (let k = 0; k < 6; k++)
    g.add(box(1.1, 1.75, 0.02, glass(), -(w - 1.4) / 2 + 0.75 + k * 1.4, base + 1.1, -d / 2 + MINIMARKET.wall + 0.61));
  g.add(box(2.2, 1, 0.7, color(colors.band), w / 2 - 1.8, base + 0.5, d / 2 - 1.4));
  g.add(box(0.45, 0.35, 0.3, color('#2f3a3f'), w / 2 - 1.5, base + 1.18, d / 2 - 1.45));
}

function storefront(g: Group): void {
  const { w, d, base, wall: t, glass: gl, door, h } = MINIMARKET;
  const z = d / 2 - t / 2;
  const alu = metal(ALU, 0.35, 0.7);
  const white = color(MINIMARKET.colors.wall);
  const side = w / 2 - t - door.w / 2;
  const sillTop = base + gl.sill;
  const glassTop = sillTop + gl.h;
  for (const sx of [-1, 1]) {
    const cx = sx * (door.w / 2 + side / 2);
    g.add(box(side, gl.sill, t, white, cx, base + gl.sill / 2, z));
    g.add(box(side - 0.02, gl.h - 0.02, 0.03, clearGlass(), cx, sillTop + gl.h / 2, z));
    for (const y of [sillTop + gl.frame / 2, glassTop - gl.frame / 2]) g.add(box(side, gl.frame, 0.1, alu, cx, y, z));
    const panes = Math.max(1, Math.round(side / gl.mullion));
    for (let k = 1; k < panes; k++)
      g.add(box(gl.frame, gl.h - gl.frame * 2, 0.1, alu, cx - side / 2 + (side * k) / panes, sillTop + gl.h / 2, z));
  }
  g.add(box(w - t * 2, base + h - glassTop, t, white, 0, glassTop + (base + h - glassTop) / 2, z));
  g.add(box(door.w - 0.02, glassTop - base - door.h - 0.02, 0.03, clearGlass(), 0, (base + door.h + glassTop) / 2, z));
  g.add(box(door.w, gl.frame, 0.1, alu, 0, base + door.h + gl.frame / 2, z));
  for (const sx of [-1, 1]) {
    const leaf = new Group();
    leaf.name = 'pintu-kaca';
    leaf.position.set((sx * door.w) / 4, base, z + 0.06);
    leaf.add(box(door.w / 2 - 0.08, door.h - 0.08, 0.02, clearGlass(), 0, door.h / 2, 0));
    leaf.add(box(door.w / 2 - 0.02, 0.06, 0.05, alu, 0, 0.03, 0), box(door.w / 2 - 0.02, 0.06, 0.05, alu, 0, door.h - 0.03, 0));
    for (const e of [-1, 1]) leaf.add(box(0.05, door.h - 0.12, 0.05, alu, (e * (door.w / 2 - 0.07)) / 2, door.h / 2, 0.001));
    leaf.add(box(0.03, 0.5, 0.04, metal('#d9dde0', 0.2, 0.9), -sx * (door.w / 4 - 0.12), 1.05, 0.05));
    g.add(leaf);
  }
}

export function minimarket(sign: string, seed: number): Group {
  const { w, d, h, base, wall: t, fascia, teras, parking, colors } = MINIMARKET;
  const g = new Group();
  g.name = 'minimarket';
  const front = d / 2;
  const top = base + h;
  const white = color(colors.wall);
  g.add(box(w, base, d, litFloor('lantai-toko', colors.floor, 0.6), 0, base / 2, 0));
  g.add(box(w, h, t, white, 0, base + h / 2, -d / 2 + t / 2));
  for (const sx of [-1, 1]) g.add(box(t, h, d - t, white, sx * (w / 2 - t / 2), base + h / 2, t / 2));
  storefront(g);
  shelves(g, seeded(seed));
  g.add(box(w, 0.2, d, color(CONCRETE), 0, top + 0.1, 0));
  for (let r = 0; r < 3; r++)
    for (const x of [-2.6, 0, 2.6]) g.add(box(1.2, 0.04, 0.3, ceilingLight(), x, top - 0.02, -d / 2 + 1.6 + r * 2.2));
  g.add(box(1.6, 0.8, 0.7, color('#ecebe6'), w / 2 - 1.4, top + 0.6, -d / 2 + 1));
  const outside = w + 0.4;
  const canopyY = top - 0.3;
  g.add(box(outside, teras.slab, teras.d, litFloor('teras-toko', '#cfc9bd', 0.22), 0, teras.slab / 2, front + teras.d / 2));
  g.add(box(outside, 0.15, teras.d, white, 0, canopyY + 0.075, front + teras.d / 2));
  for (const x of [-3.2, 0, 3.2]) g.add(box(0.6, 0.03, 0.2, ceilingLight(), x, canopyY - 0.015, front + teras.d / 2));
  const fz = front + teras.d + fascia.d / 2;
  g.add(box(outside, fascia.h, fascia.d, color(colors.band), 0, canopyY + 0.1, fz));
  g.add(box(outside, 0.14, 0.02, color(colors.stripe), 0, canopyY - fascia.h / 2 + 0.2, front + teras.d + fascia.d + 0.01));
  if (sign !== '') {
    const board = shopSign(sign, 'neon', colors.stripe, 4.2);
    board.position.set(0, canopyY + 0.22, front + teras.d + fascia.d + 0.02 + SHOP_SIGNS.neon.depth);
    board.rotation.x = -0.04;
    g.add(board);
  }
  const pz = front + teras.d + parking.d / 2;
  const tile = PAVING.surfaceMeters;
  g.add(box(outside, parking.slab, parking.d, textured(TEX.paving(), outside / tile, parking.d / tile), 0, parking.slab / 2, pz));
  const lip = { width: outside, run: parking.gap + APRON.bite, top: parking.slab, bottom: -APRON.sink, thick: APRON.thick };
  g.add(ramp(lip, textured(TEX.paving(), outside / tile, lip.run / tile), pz + parking.d / 2));
  for (let k = 0; k <= parking.slots; k++)
    g.add(
      box(
        parking.line,
        0.006,
        parking.d - 0.3,
        color('#f4f4f0'),
        -outside / 2 + 0.3 + ((outside - 0.6) * k) / parking.slots,
        parking.slab + 0.003,
        pz + 0.1,
      ),
    );
  return g;
}
