import { CylinderGeometry, DoubleSide, Group, Mesh, Shape, ShapeGeometry, Vector3, type Material } from 'three';
import { KOS } from '../../config/world';
import { darker, doorUnit, roofCap, windowUnit } from './buildings';
import { DEFAULT_KOS, kosFloors, kosRooms, kosSize, levelY, stairLayout, type Flight, type KosSpec } from './kos-plan';
import { box, color, metal, textured, texturedBox } from './kit';
import { kosLife } from './kos-life';
import { TEX } from './textures';
import { seeded } from './variety';

interface Kit {
  wall: Material;
  concrete: Material;
  trim: Material;
  iron: Material;
}

const kitOf = (spec: KosSpec, W: number, H: number): Kit => ({
  wall: textured(TEX.plasterWhite(), W / 2, H / 2, spec.wall),
  concrete: textured(TEX.plaster(), 1, 1, KOS.concrete),
  trim: color(KOS.trim),
  iron: metal(KOS.iron, 0.55, 0.6),
});

const CONCRETE_SPAN = 2;

const concreteFace = (a: number, b: number): Material => textured(TEX.plaster(), a / CONCRETE_SPAN, b / CONCRETE_SPAN, KOS.concrete);
const ceramicFace = (a: number, b: number): Material => textured(TEX.ceramic(), a / KOS.ceramic, b / KOS.ceramic, KOS.tileTint);

export function tiled(w: number, h: number, d: number, x: number, y: number, z: number, riser?: 1 | -1): Mesh {
  const faces = [concreteFace(d, h), concreteFace(d, h), ceramicFace(w, d), concreteFace(w, d), concreteFace(w, h), concreteFace(w, h)];
  if (riser !== undefined) faces[riser > 0 ? 4 : 5] = ceramicFace(w, h);
  return box(w, h, d, faces, x, y, z);
}

const ALONG = new Vector3(0, 0, 1);

function pipe(g: Group, m: Material, from: Vector3, to: Vector3, name = 'pagar-besi'): void {
  const dir = to.clone().sub(from);
  const p = box(KOS.rail.pipe, KOS.rail.pipe, dir.length(), m);
  p.quaternion.setFromUnitVectors(ALONG, dir.normalize());
  p.position.copy(from).add(to).multiplyScalar(0.5);
  p.name = name;
  g.add(p);
}

function rail(g: Group, k: Kit, a: Vector3, b: Vector3, ends: { start?: boolean; end?: boolean } = {}): void {
  const { h, rows, post, span } = KOS.rail;
  const holder = new Group();
  g.add(holder);
  for (let i = 1; i <= rows; i++) {
    const y = (h * i) / rows;
    pipe(holder, k.iron, a.clone().setY(a.y + y), b.clone().setY(b.y + y));
  }
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / span));
  for (let i = ends.start === false ? 1 : 0; i <= (ends.end === false ? n - 1 : n); i++) {
    const p = a.clone().lerp(b, i / n);
    const stand = box(post, h, post, k.iron, p.x, p.y + h / 2, p.z);
    stand.name = 'tiang-pagar';
    holder.add(stand);
  }
}

function body(g: Group, spec: KosSpec, k: Kit, rand: () => number): void {
  const { W, D, front } = kosSize(spec);
  const floors = kosFloors(spec.floors);
  const top = levelY(floors);
  g.add(tiled(W, KOS.base, D, 0, KOS.base / 2, 0));
  const shell = box(W, top - KOS.base, KOS.d, k.wall, 0, (top + KOS.base) / 2, (front - D / 2) / 2);
  shell.name = 'badan-kos';
  g.add(shell);
  const rooms = kosRooms(spec.rooms);
  for (let i = 1; i < rooms; i++)
    g.add(box(0.12, top - KOS.base - 0.02, 0.07, k.trim, -W / 2 + i * KOS.room, (top + KOS.base - 0.02) / 2, front + 0.015));
  for (let f = 0; f < floors; f++) {
    const y = f === 0 ? KOS.base : levelY(f);
    if (f > 0) {
      const slab = tiled(W, KOS.slab, KOS.selasar, 0, y - KOS.slab / 2, (front + D / 2) / 2);
      slab.name = 'selasar';
      g.add(slab, box(W + 0.04, 0.16, 0.05, k.trim, 0, y - 0.1, D / 2 + 0.025));
    }
    for (let r = 0; r < rooms; r++) {
      const cx = -W / 2 + KOS.room * (r + 0.5);
      const { h: ph, d: pd } = KOS.plint;
      for (const [x0, x1] of [
        [cx - KOS.room / 2 + 0.07, cx - 1.31],
        [cx - 0.19, cx + KOS.room / 2 - 0.07],
      ] as const) {
        const plint = box(x1 - x0, ph, pd, color(KOS.plint.color), (x0 + x1) / 2, y + ph / 2, front + pd / 2);
        plint.name = 'plint';
        g.add(plint);
      }
      const door = doorUnit(spec.door, KOS.trim);
      door.position.set(cx - 0.75, y, front);
      door.name = 'pintu-kamar';
      const win = windowUnit({ trim: KOS.trim, bars: f === 0, shutters: '', window: 'nako', doorColor: spec.door });
      win.position.set(cx + 0.7, y + 1.45, front + 0.05);
      g.add(door, win);
      const vent = box(0.7, 0.45, 0.04, k.trim, cx, y + 1.85, -D / 2 - 0.02);
      g.add(vent, box(0.56, 0.32, 0.03, color('#3b4146'), cx, y + 1.85, -D / 2 - 0.045));
      if (f > 0 && rand() < KOS.jemuran) {
        const pieces = 2 + Math.floor(rand() * 2);
        for (let c = 0; c < pieces; c++) {
          const w = 0.35 + rand() * 0.25;
          const h = 0.4 + rand() * 0.25;
          const cloth = box(
            w,
            h,
            0.02,
            color(KOS.cloth[Math.floor(rand() * KOS.cloth.length)] ?? KOS.cloth[0]),
            cx - 0.9 + c * 0.62,
            y + KOS.rail.h - h / 2 + 0.01,
            D / 2 - 0.08,
          );
          cloth.name = 'jemuran';
          g.add(cloth);
        }
      }
    }
    if (f > 0) {
      const z = D / 2 - 0.08;
      rail(g, k, new Vector3(-W / 2, y, z), new Vector3(W / 2, y, z));
      const end = -stairLayout(spec).side * (W / 2 - 0.08);
      rail(g, k, new Vector3(end, y, front + 0.1), new Vector3(end, y, z - KOS.rail.pipe / 2));
    }
    const side = stairLayout(spec).side;
    const sideWin = windowUnit({ trim: KOS.trim, bars: false, shutters: '', window: 'nako', doorColor: spec.door });
    sideWin.position.set(-side * (W / 2 + 0.05), y + 1.45, (front - D / 2) / 2);
    sideWin.rotation.y = -side * (Math.PI / 2);
    g.add(sideWin);
  }
  const c = KOS.column;
  const n = Math.max(1, Math.round(rooms / 2));
  for (let i = 0; i <= n; i++) {
    const x = -W / 2 + (W * i) / n;
    const inset = i === 0 ? c / 2 - 0.03 : i === n ? -c / 2 + 0.03 : 0;
    const col = box(c, top, c, k.trim, x + inset, top / 2, D / 2 - c / 2 + 0.03);
    col.name = 'kolom';
    g.add(col);
  }
}

function flight(g: Group, k: Kit, f: Flight, x: number, open: number): void {
  const s = KOS.stair;
  const length = Math.abs(f.z1 - f.z0);
  const dir = Math.sign(f.z1 - f.z0);
  const rise = f.y1 - f.y0;
  const tilt = Math.atan2(rise, length);
  const waist = box(s.w, s.waist, Math.hypot(length, rise), concreteFace(s.w, length), x, 0, (f.z0 + f.z1) / 2);
  waist.position.y = (f.y0 + f.y1) / 2 - s.waist / 2 / Math.cos(tilt);
  waist.rotation.x = -dir * tilt;
  waist.name = 'ibu-tangga';
  g.add(waist);
  const step = rise / f.steps;
  for (let i = 1; i < f.steps; i++) {
    const h = step + 0.02;
    const tread = tiled(s.w - s.inset * 2, h, s.run, x, f.y0 + i * step - h / 2, f.z0 + dir * (i * s.run - s.run / 2), dir > 0 ? -1 : 1);
    tread.name = 'anak-tangga';
    g.add(tread);
  }
  const rx = x + open * (s.w / 2 - 0.08);
  const holder = new Group();
  g.add(holder);
  pipe(holder, k.iron, new Vector3(rx, f.y0 + KOS.rail.h, f.z0), new Vector3(rx, f.y1 + KOS.rail.h, f.z1), 'pegangan-tangga');
  for (const [y, z] of [
    [f.y0, f.z0],
    [f.y1, f.z1],
  ] as const)
    holder.add(box(KOS.rail.post, KOS.rail.h, KOS.rail.post, k.iron, rx, y + KOS.rail.h / 2, z));
  const n = Math.max(1, Math.round(length / 0.9));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const baluster = box(0.02, KOS.rail.h, 0.02, k.iron, rx, f.y0 + rise * t + KOS.rail.h / 2, f.z0 + (f.z1 - f.z0) * t);
    baluster.name = 'jeruji-tangga';
    holder.add(baluster);
  }
}

function stairs(g: Group, spec: KosSpec, k: Kit): void {
  const { W, D, front } = kosSize(spec);
  const lay = stairLayout(spec);
  const s = KOS.stair;
  const cx = lay.side * (W / 2 + lay.zone / 2);
  for (const f of lay.flights) flight(g, k, f, f.lane === 'dalam' ? lay.inner : lay.outer, lay.side);
  const outerEdge = lay.side * (W / 2 + lay.zone - 0.08);
  const zf = D / 2 - 0.08;
  for (const f of lay.flights) {
    const y = f.y1;
    if (f.lane === 'dalam') {
      const landing = tiled(lay.zone, KOS.slab, s.landing, cx, y - KOS.slab / 2, (lay.back.z0 + lay.back.z1) / 2);
      landing.name = 'bordes';
      g.add(landing);
      const zb = lay.back.z0 + 0.08;
      rail(g, k, new Vector3(lay.side * (W / 2 + 0.04), y, zb), new Vector3(outerEdge, y, zb));
      rail(g, k, new Vector3(outerEdge, y, zb + KOS.rail.pipe / 2), new Vector3(outerEdge, y, f.z1), { start: false, end: false });
    } else {
      const landing = tiled(lay.zone, KOS.slab, KOS.selasar, cx, y - KOS.slab / 2, (front + D / 2) / 2);
      landing.name = 'bordes';
      g.add(landing);
      rail(g, k, new Vector3(outerEdge, y, f.z1), new Vector3(outerEdge, y, zf - KOS.rail.pipe / 2), { start: false });
      rail(g, k, new Vector3(lay.side * (W / 2), y, zf), new Vector3(outerEdge, y, zf), { start: false, end: false });
    }
  }
  const c = KOS.column;
  const top = levelY(kosFloors(spec.floors));
  for (const z of [D / 2 - c / 2 + 0.03, lay.back.z0 + c / 2 - 0.03]) {
    const col = box(c, top, c, k.trim, lay.side * (W / 2 + lay.zone - c / 2 + 0.03), top / 2, z);
    col.name = 'kolom';
    g.add(col);
  }
}

function gableEnd(span: number, rise: number, material: Material, x: number, y: number): Mesh {
  const s = new Shape();
  s.moveTo(-span / 2, 0);
  s.lineTo(span / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  const end = new Mesh(new ShapeGeometry(s), material);
  end.position.set(x, y, 0);
  end.rotation.y = Math.PI / 2;
  end.name = 'tutup-atap';
  return end;
}

function roof(g: Group, spec: KosSpec, k: Kit, rand: () => number): void {
  const { W, D } = kosSize(spec);
  const lay = stairLayout(spec);
  const top = levelY(kosFloors(spec.floors));
  const full = W + lay.zone;
  const cx = (lay.side * lay.zone) / 2;
  const deck = box(full, KOS.slab, D, k.concrete, cx, top + KOS.slab / 2, 0);
  deck.name = 'dak';
  g.add(deck);
  const y = top + KOS.slab;
  if (spec.roof === 'datar') {
    const p = KOS.parapet;
    const t = 0.15;
    for (const z of [D / 2 - t / 2, -D / 2 + t / 2]) g.add(box(full, p, t, k.wall, cx, y + p / 2, z));
    for (const x of [cx - full / 2 + t / 2, cx + full / 2 - t / 2]) g.add(box(t, p, D - t * 2 - 0.02, k.wall, x, y + p / 2, 0));
    for (const z of [D / 2 - t / 2, -D / 2 + t / 2]) g.add(box(full + 0.06, 0.06, t + 0.06, k.trim, cx, y + p + 0.03, z));
    const tx = cx + (rand() - 0.5) * (full - 3);
    g.add(box(1.1, 0.6, 1.1, k.concrete, tx, y + 0.3, -D / 2 + 1.2));
    const tank = new Mesh(new CylinderGeometry(0.5, 0.5, 1.05, 14), color(rand() < 0.5 ? '#3f7fc4' : '#e07a2e'));
    tank.position.set(tx, y + 0.6 + 0.525, -D / 2 + 1.2);
    tank.name = 'toren';
    g.add(tank);
    return;
  }
  const over = KOS.over;
  const half = D / 2 + over;
  const rise = half * KOS.pitch;
  const slope = Math.hypot(half, rise);
  const angle = Math.atan2(rise, half);
  for (const sign of [1, -1]) {
    const slab = texturedBox(full + over * 2, 0.14, slope, TEX.roofTiles(), 0.6, cx, y + rise / 2 + 0.07, (sign * half) / 2, KOS.tile);
    slab.rotation.x = sign * angle;
    slab.name = 'genteng';
    g.add(slab);
  }
  const peak = y + rise + 0.16;
  g.add(
    roofCap(new Vector3(cx - full / 2 - over - 0.03, peak, 0), new Vector3(cx + full / 2 + over + 0.03, peak, 0), darker(KOS.tile, 0.85)),
  );
  const endMat = textured(TEX.plasterWhite(), D / 2, rise / 2, spec.wall, DoubleSide);
  for (const x of [cx - full / 2, cx + full / 2]) g.add(gableEnd(D, rise * (D / 2 / half), endMat, x, y));
}

export function kos(input: Partial<KosSpec> = {}): Group {
  const spec = { ...DEFAULT_KOS, ...input };
  const { W } = kosSize(spec);
  const rand = seeded(spec.seed);
  const k = kitOf(spec, W, levelY(kosFloors(spec.floors)));
  const g = new Group();
  g.name = 'kos';
  body(g, spec, k, rand);
  stairs(g, spec, k);
  roof(g, spec, k, rand);
  kosLife(g, spec);
  return g;
}
