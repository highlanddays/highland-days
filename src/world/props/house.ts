import { CylinderGeometry, Group, Mesh } from 'three';
import { HOUSE, PAVING } from '../../config/world';
import { box, color, metal, texturedBox } from './kit';
import { TEX } from './textures';
import { yardWalls, type Gate } from './variety';

export const IRON = '#2c2f33';
const ALU = '#3a3d41';
const TILE = '#cfc6b6';

interface Pane {
  w: number;
  h: number;
}

export function casement(g: Group, p: Pane, trim: string, glassPane: Mesh): void {
  const { w, h } = p;
  const wood = color(trim);
  const transom = 0.3;
  const ty = h / 2 - transom;
  g.add(glassPane);
  g.add(box(w - 0.01, 0.05, 0.07, wood, 0, ty, 0.035));
  g.add(box(0.05, h - transom - 0.03, 0.05, wood, 0, (ty - h / 2) / 2, 0.04));
  for (const x of [-w / 3, 0, w / 3]) g.add(box(0.03, transom - 0.05, 0.05, wood, x, ty + transom / 2, 0.03));
  const low = h - transom;
  for (const side of [-1, 1])
    for (const k of [1, 2]) g.add(box(w / 2 - 0.06, 0.03, 0.05, wood, (side * w) / 4, -h / 2 + (low * k) / 3, 0.03));
}

export function wideFrame(g: Group, p: Pane, glassPane: Mesh): void {
  const { w, h } = p;
  const alu = metal(ALU, 0.4, 0.6);
  g.add(glassPane);
  for (const x of [-w / 6, w / 6]) g.add(box(0.045, h - 0.01, 0.06, alu, x, 0, 0.03));
  g.add(box(w - 0.01, 0.04, 0.05, alu, 0, h / 2 - 0.32, 0.03));
}

export function louvres(g: Group, p: Pane, wood: string): void {
  const { w, h } = p;
  const mat = color(wood);
  const leaf = w / 2 - 0.02;
  const rows = 9;
  const pitch = (h - 0.12) / rows;
  for (const side of [-1, 1]) {
    const x = (side * w) / 4;
    for (const y of [-h / 2 + 0.035, h / 2 - 0.035]) g.add(box(leaf - 0.01, 0.06, 0.06, mat, x, y, 0.03));
    for (const edge of [-1, 1]) g.add(box(0.05, h - 0.12, 0.05, mat, x + (edge * (leaf - 0.05)) / 2, 0, 0.03));
    for (let i = 0; i < rows; i++) {
      const slat = box(leaf - 0.1, pitch + 0.01, 0.012, mat, x, -h / 2 + 0.06 + pitch * (i + 0.5), 0.03);
      slat.rotation.x = -0.6;
      slat.name = 'krepyak';
      g.add(slat);
    }
  }
}

export function canopy(width: number, top: number, tone: string): Mesh {
  const { d, slab, lift } = HOUSE.canopy;
  const mesh = box(width, slab, d, color(tone), 0, top + lift, d / 2 + 0.09);
  mesh.rotation.x = 0.12;
  mesh.name = 'kanopi';
  return mesh;
}

export function terrace(doorX: number, front: number, wallColor: string, trim: string): Group {
  const { w, d, column, slab, h } = HOUSE.teras;
  const g = new Group();
  g.name = 'teras';
  g.add(box(w, 0.2, d, color(TILE), doorX, 0.1, front + d / 2));
  g.add(box(w + 0.3, slab, d + 0.15, color(wallColor), doorX, h + slab / 2, front + (d + 0.15) / 2));
  g.add(box(w + 0.34, 0.06, 0.05, color(trim), doorX, h + slab / 2, front + d + 0.15 + 0.025));
  for (const side of [-1, 1])
    g.add(
      box(
        column,
        h - 0.2,
        column,
        color(trim),
        doorX + side * (w / 2 - column / 2 - 0.05),
        0.2 + (h - 0.2) / 2,
        front + d - column / 2 - 0.05,
      ),
    );
  return g;
}

export function balcony(x: number, front: number, y: number, wallColor: string, trim: string): Group {
  const { w, d, rail, slab } = HOUSE.balcony;
  const g = new Group();
  g.name = 'balkon';
  const z0 = front + 0.04;
  g.add(box(w, slab, d, color(wallColor), x, y - 0.01, z0 + d / 2));
  g.add(box(w, 0.2, d - 0.04, color(TILE), x, 0.1, z0 + (d - 0.04) / 2));
  const iron = metal(IRON, 0.5, 0.6);
  const ry = y - 0.01 + slab / 2;
  g.add(box(w, 0.05, 0.05, iron, x, ry + rail, z0 + d - 0.05));
  for (const side of [-1, 1]) g.add(box(0.05, 0.05, d - 0.1, iron, x + side * (w / 2 - 0.05), ry + rail, z0 + (d - 0.1) / 2));
  for (let i = 0; i <= 14; i++) {
    const bx = x - w / 2 + 0.05 + ((w - 0.1) * i) / 14;
    g.add(box(0.025, rail - 0.025, 0.025, iron, bx, ry + (rail - 0.025) / 2, z0 + d - 0.05));
  }
  for (const side of [-1, 1]) g.add(box(0.025, rail - 0.025, 0.025, iron, x + side * (w / 2 - 0.05), ry + (rail - 0.025) / 2, z0 + d / 2));
  for (const side of [-1, 1])
    g.add(
      box(
        0.2,
        y - 0.2 - slab / 2 - 0.01,
        0.2,
        color(trim),
        x + side * (w / 2 - 0.15),
        0.2 + (y - 0.2 - slab / 2 - 0.01) / 2,
        z0 + d - 0.15,
      ),
    );
  return g;
}

export function carport(x: number, front: number, depth: number): Group {
  const { w, h } = HOUSE.carport;
  const g = new Group();
  g.name = 'carport';
  const steel = metal(IRON, 0.5, 0.6);
  const reach = depth - 0.25;
  for (const side of [-1, 1]) {
    const post = new Mesh(new CylinderGeometry(0.05, 0.05, h, 8), steel);
    post.position.set(x + side * (w / 2 - 0.1), h / 2, front + reach);
    g.add(post);
  }
  g.add(box(w, 0.08, 0.08, steel, x, h - 0.04, front + reach));
  const run = Math.hypot(reach + 0.3, 0.3);
  const sheet = texturedBox(w + 0.2, 0.05, run, TEX.zinc(), 0.8, x, h + 0.15, front + (reach + 0.3) / 2);
  sheet.rotation.x = Math.atan2(0.3, reach + 0.3);
  sheet.name = 'atap-carport';
  g.add(sheet);
  g.add(texturedBox(w - 0.2, 0.04, reach - 0.1, TEX.paving(), 1 / PAVING.surfaceMeters, x, 0.02, front + 0.05 + (reach - 0.1) / 2));
  return g;
}

export function yard(
  gate: Exclude<Gate, ''>,
  w: number,
  d: number,
  doorX: number,
  wallColor: string,
  trim: string,
  depth: number = HOUSE.yard.d,
): Group {
  const g = new Group();
  g.name = `pagar-${gate}`;
  const { post } = HOUSE.yard;
  const height = HOUSE.yard[gate];
  const iron = metal(IRON, 0.5, 0.6);
  const plaster = color(wallColor);
  const cap = color(trim);
  const pillars = new Set<string>();
  for (const r of yardWalls(w, d, doorX, 0.3, depth)) {
    const along = r.w >= r.h;
    const thick = 0.16;
    const length = along ? r.w : r.h - thick / 2;
    const cx = r.x + r.w / 2;
    const cz = along ? r.z + r.h / 2 : r.z + length / 2;
    const [bw, bd] = along ? [length, thick] : [thick, length];
    if (gate === 'tembok') g.add(box(bw, height, bd, plaster, cx, height / 2, cz));
    else {
      g.add(box(bw, 0.45, bd, plaster, cx, 0.225, cz));
      g.add(box(along ? length : 0.05, 0.05, along ? 0.05 : length, iron, cx, height - 0.05, cz));
      const count = Math.max(2, Math.round(length / 0.15));
      for (let i = 1; i < count; i++) {
        const t = -length / 2 + (length * i) / count;
        g.add(box(0.025, height - 0.5, 0.025, iron, along ? cx + t : cx, 0.45 + (height - 0.5) / 2, along ? cz : cz + t));
      }
    }
    for (const end of along ? [-1, 1] : []) {
      const px = along ? cx + (end * length) / 2 : cx;
      const pz = along ? cz : cz + (end * length) / 2;
      const key = `${px.toFixed(2)}:${pz.toFixed(2)}`;
      if (pillars.has(key)) continue;
      pillars.add(key);
      g.add(box(post, height + 0.15, post, plaster, px, (height + 0.15) / 2, pz));
      g.add(box(post + 0.08, 0.07, post + 0.08, cap, px, height + 0.185, pz));
    }
  }
  return g;
}
