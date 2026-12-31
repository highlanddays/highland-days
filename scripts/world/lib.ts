import { buildingDoorX, yardWalls, type Footprint } from '../../src/world/props/variety.ts';
import { panggungDepth, stairFootprint, type PanggungSpec } from '../../src/world/props/panggung-plan.ts';
import { kosBlocks, kosSize, type KosSpec } from '../../src/world/props/kos-plan.ts';
import { rumahKosBlocks, type RumahKosSpec } from '../../src/world/props/kos-rumah-plan.ts';
import { kosMinimalisBlocks, kosMinimalisShape, type KosMinimalisSpec } from '../../src/world/props/kos-minimalis-plan.ts';
import { kosGangBlocks, kosGangShape, type KosGangSpec } from '../../src/world/props/kos-gang-plan.ts';
import { tendaBlocks, type TendaSpec } from '../../src/world/props/tenda-plan.ts';
import { fisherBlocks, turnPoint } from '../../src/world/props/fisher-plan.ts';
import { CART, FISHER_STALL, NATURE, TENDA } from '../../src/config/world.ts';
import { rockBlock } from '../../src/world/props/rock-plan.ts';
type Value = string | number | boolean;
type Props = Record<string, Value>;
export type Point = [number, number];
type Loose = Record<string, unknown> & { kind: string };
interface Placed {
  x: number;
  y: number;
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const wobble = (seed: number, i: number) => {
  const h = Math.imul((seed * 374761393 + i * 668265263) | 0, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296 - 0.5;
};

export function ellipse(cx: number, cz: number, rx: number, rz: number, rough = 0, seed = 1, count = 40): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const k = 1 + rough * wobble(seed, i);
    return [cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k];
  });
}

export function roundedRect(x: number, z: number, w: number, d: number, r: number, steps = 4): Point[] {
  const corners: [number, number, number][] = [
    [x + w - r, z + r, -Math.PI / 2],
    [x + w - r, z + d - r, 0],
    [x + r, z + d - r, Math.PI / 2],
    [x + r, z + r, Math.PI],
  ];
  return corners.flatMap(([cx, cz, start]) =>
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const a = start + (i / steps) * (Math.PI / 2);
      return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    }),
  );
}

export function shiftShape<T extends object>(shape: T, ox: number, oz: number, lift = 0): T {
  const move = (p: number[]) => [(p[0] ?? 0) + ox, (p[1] ?? 0) + oz, ...p.slice(2)];
  const s: Loose = { ...(shape as Loose) };
  if (Array.isArray(s.points)) s.points = (s.points as number[][]).map(move);
  if (Array.isArray(s.edges)) s.edges = (s.edges as { points: number[][] }[]).map((e) => ({ ...e, points: e.points.map(move) }));
  if (s.kind === 'hill') Object.assign(s, { x: Number(s.x) + ox, z: Number(s.z) + oz });
  if (s.kind === 'field') Object.assign(s, { x: Number(s.x) + ox, y: Number(s.y) + oz });
  if (s.kind === 'plateau') s.height = Number(s.height) + lift;
  if (s.kind === 'river') s.points = (s.points as number[][]).map((p) => (p[4] === undefined ? p : [...p.slice(0, 4), p[4] + lift]));
  return s as T;
}

interface Entry {
  kind: string;
  x: number;
  y: number;
  props: Props;
}

export class VectorBuilder {
  private readonly shapes: object[] = [];
  private readonly objects: object[] = [];
  private readonly collisions: { x: number; y: number; w: number; h: number }[] = [];
  private readonly rocks: { x: number; y: number; scale: number; shape?: number }[] = [];
  private nextId = 1;
  private base = 'grass';
  readonly id: string;
  readonly width: number;
  readonly height: number;
  private readonly settings: Props;

  constructor(id: string, width: number, height: number, settings: Props = {}) {
    this.id = id;
    this.width = width;
    this.height = height;
    this.settings = settings;
  }

  floor(material: string): this {
    this.base = material;
    return this;
  }

  patchRect(material: string, x: number, y: number, w: number, h: number, soft?: number): this {
    return this.shape({
      kind: 'patch',
      material,
      soft,
      points: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    });
  }

  shape(shape: object): this {
    this.shapes.push(shape);
    return this;
  }

  object(kind: string, x: number, y: number, props: Props = {}, w = 0, h = 0, name = ''): this {
    this.objects.push({ id: this.nextId++, kind, name, x, y, w, h, props });
    return this;
  }

  prop(model: string, x: number, y: number, props: Props = {}): this {
    return this.object('prop', x, y, { model, ...props });
  }

  decor(type: 'flower' | 'rock' | 'reed' | 'lily', x: number, y: number, props: Props = {}): this {
    return this.object('decor', x, y, { type, ...props });
  }

  block(x: number, y: number, w: number, h: number): this {
    this.collisions.push({ x, y, w, h });
    return this;
  }

  bridge(x: number, y: number, w: number, h: number, style: 'wood' | 'concrete' = 'wood'): this {
    this.object('bridge', x, y, { style }, w, h);
    const t = 0.12;
    return w >= h ? this.block(x, y, w, t).block(x, y + h - t, w, t) : this.block(x, y, t, h).block(x + w - t, y, t, h);
  }

  pier(startX: number, startY: number, angle: number, length: number, width: number): this {
    const cx = startX + Math.cos(angle) * (length / 2);
    const cy = startY + Math.sin(angle) * (length / 2);
    const hx = (Math.abs(Math.cos(angle)) * length + Math.abs(Math.sin(angle)) * width) / 2;
    const hy = (Math.abs(Math.sin(angle)) * length + Math.abs(Math.cos(angle)) * width) / 2;
    return this.object('bridge', cx - hx, cy - hy, { style: 'pier', angle, length, width, rails: true }, hx * 2, hy * 2);
  }

  exit(cx: number, wallY: number, targetArea: string, targetSpawn: string, targetPlace?: string): this {
    const props: Props = targetPlace ? { targetArea, targetSpawn, targetPlace } : { targetArea, targetSpawn };
    return this.object('door', cx - 0.5, wallY - 0.5, props, 1, 0.5).prop('exit_door', cx, wallY);
  }

  building(
    x: number,
    y: number,
    w: number,
    d: number,
    props: Props,
    door?: { targetArea: string; targetSpawn: string; doorX?: number },
  ): this {
    this.prop('building', x, y, { w, d, ...props });
    this.block(x - w / 2, y - d / 2, w, d);
    if (typeof props.gate === 'string' && props.gate !== '')
      for (const r of yardWalls(w, d, buildingDoorX({ ...props, w, d }))) this.block(x + r.x, y + r.z, r.w, r.h);
    if (door)
      this.object('door', x - 0.5 + (door.doorX ?? 0), y + d / 2, { targetArea: door.targetArea, targetSpawn: door.targetSpawn }, 1, 0.5);
    return this;
  }

  clearNature(x: number, y: number, w: number, h: number): this {
    const within = (px: number, py: number) => px >= x && px <= x + w && py >= y && py <= y + h;
    const natural = (o: Entry) => (o.kind === 'prop' && (NATURE as readonly unknown[]).includes(o.props.model)) || o.kind === 'decor';
    const gone = (this.objects as Entry[]).filter((o) => natural(o) && within(o.x, o.y));
    for (const o of gone) {
      this.objects.splice(this.objects.indexOf(o), 1);
      const hit = this.collisions.findIndex(
        (c) => within(c.x + c.w / 2, c.y + c.h / 2) && Math.hypot(c.x + c.w / 2 - o.x, c.y + c.h / 2 - o.y) < 0.05,
      );
      if (hit >= 0) this.collisions.splice(hit, 1);
      const rock = this.rocks.findIndex((r) => r.x === o.x && r.y === o.y);
      if (rock >= 0) this.rocks.splice(rock, 1);
    }
    return this;
  }

  clearAlong(points: readonly Point[], r: number): this {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1] ?? [0, 0];
      const [bx, bz] = points[i] ?? [0, 0];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / r);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        if (x > -r && z > -r && x < this.width + r && z < this.height + r) this.clearNature(x - r, z - r, r * 2, r * 2);
      }
    }
    return this;
  }

  cut(into: VectorBuilder, inside: (x: number, z: number) => boolean): this {
    const taken = <T>(list: T[], hit: (t: T) => boolean): T[] => {
      const out = list.filter(hit);
      list.splice(0, list.length, ...list.filter((t) => !hit(t)));
      return out;
    };
    for (const c of this.collisions) {
      const corners = [c.x, c.x + c.w].flatMap((x) => [c.y, c.y + c.h].map((z) => inside(x, z)));
      if (Math.max(c.w, c.h) > 1 && new Set(corners).size > 1)
        throw new Error(`bangunan terpotong batas blok di ${String(c.x)},${String(c.y)}`);
    }
    for (const { id: _, ...o } of taken(this.objects as (Entry & { id: number })[], (e) => inside(e.x, e.y)))
      into.objects.push({ id: into.nextId++, ...o });
    into.collisions.push(...taken(this.collisions, (c) => inside(c.x + c.w / 2, c.y + c.h / 2)));
    into.rocks.push(...taken(this.rocks, (r) => inside(r.x, r.y)));
    return this;
  }

  panggung(x: number, y: number, spec: Pick<PanggungSpec, 'w' | 'd' | 'stair' | 'mirror'> & Props): this {
    const D = panggungDepth(spec.d);
    const st = stairFootprint(spec);
    this.clearNature(x - spec.w / 2 - 3.5, y - D / 2 - 1.5, spec.w + 7, D + 5);
    this.prop('rumah_panggung', x, y, spec);
    this.block(x - spec.w / 2, y - D / 2, spec.w, D);
    return this.block(x + st.x - st.w / 2, y + st.z - st.d / 2, st.w, st.d);
  }

  kos(x: number, y: number, spec: Pick<KosSpec, 'rooms' | 'floors' | 'mirror'> & Props, facing: 'selatan' | 'utara' = 'selatan'): this {
    const turn = facing === 'utara' ? -1 : 1;
    const blocks = kosBlocks(spec).map((b) => ({ ...b, x: b.x * turn, z: b.z * turn }));
    const { D } = kosSize(spec);
    const x0 = Math.min(...blocks.map((b) => b.x - b.w / 2));
    const x1 = Math.max(...blocks.map((b) => b.x + b.w / 2));
    this.clearNature(x + x0 - 1.5, y - D / 2 - 1.5, x1 - x0 + 3, D + 3);
    this.prop('kos', x, y, turn < 0 ? { ...spec, rotation: 180 } : spec);
    for (const b of blocks) this.block(x + b.x - b.w / 2, y + b.z - b.d / 2, b.w, b.d);
    return this;
  }

  rumahKos(
    x: number,
    y: number,
    spec: Pick<RumahKosSpec, 'w' | 'd' | 'floors' | 'mirror'> & Props,
    facing: 'selatan' | 'utara' = 'selatan',
  ): this {
    return this.lot('kos_rumah', x, y, rumahKosBlocks(spec), spec, facing);
  }

  kosMinimalis(
    x: number,
    y: number,
    spec: Pick<KosMinimalisSpec, 'w' | 'd' | 'floors' | 'mirror'> & Props,
    facing: 'selatan' | 'utara' = 'selatan',
  ): this {
    const s = kosMinimalisShape(spec);
    const turn = facing === 'utara' ? -1 : 1;
    const [za, zb] = [y + turn * s.front, y + turn * s.line];
    this.shape({ kind: 'patch', points: roundedRect(x - s.w / 2, Math.min(za, zb), s.w, Math.abs(zb - za), 0.05), material: 'paving' });
    return this.lot('kos_minimalis', x, y, kosMinimalisBlocks(spec), spec, facing);
  }

  kosGang(x: number, y: number, spec: Pick<KosGangSpec, 'd' | 'rooms' | 'mirror'> & Props, facing: 'selatan' | 'utara' = 'selatan'): this {
    const s = kosGangShape(spec);
    const turn = facing === 'utara' ? -1 : 1;
    const [za, zb] = [y + turn * s.rear, y + turn * s.line];
    this.clearNature(x - s.w / 2 - 2, Math.min(za, zb) - 2, s.w + 4, Math.abs(zb - za) + 4);
    this.shape({ kind: 'patch', points: roundedRect(x - s.w / 2, Math.min(za, zb), s.w, Math.abs(zb - za), 0.05), material: 'paving' });
    return this.lot('kos_gang', x, y, kosGangBlocks(spec), spec, facing);
  }

  lot(model: string, x: number, y: number, local: readonly Footprint[], spec: Props, facing: 'selatan' | 'utara'): this {
    const turn = facing === 'utara' ? -1 : 1;
    const blocks = local.map((b) => ({ ...b, x: b.x * turn, z: b.z * turn }));
    const x0 = Math.min(...blocks.map((b) => b.x - b.w / 2));
    const x1 = Math.max(...blocks.map((b) => b.x + b.w / 2));
    const z0 = Math.min(...blocks.map((b) => b.z - b.d / 2));
    const z1 = Math.max(...blocks.map((b) => b.z + b.d / 2));
    this.clearNature(x + x0 - 1, y + z0 - 1, x1 - x0 + 2, z1 - z0 + 2);
    this.prop(model, x, y, turn < 0 ? { ...spec, rotation: 180 } : spec);
    for (const b of blocks) this.block(x + b.x - b.w / 2, y + b.z - b.d / 2, b.w, b.d);
    return this;
  }

  tenda(x: number, y: number, deg: number, spec: Pick<TendaSpec, 'mirror'> & Props): this {
    const r = Math.hypot(TENDA.w, TENDA.d) / 2 + 1;
    this.clearNature(x - r, y - r, r * 2, r * 2);
    return this.turned('warung_tenda', x, y, deg, tendaBlocks(spec), spec);
  }

  fisherStall(x: number, y: number, deg: number, anchor: string, props: Props = {}): this {
    const r = FISHER_STALL.width / 2 + 1;
    this.clearNature(x - r, y - r, r * 2, r * 2);
    const [ax, ay] = turnPoint(x, y, deg, FISHER_STALL.anchor);
    return this.turned('fisher_stall', x, y, deg, fisherBlocks(), props).object('npc_anchor', ax, ay, { id: anchor });
  }

  turned(model: string, x: number, y: number, deg: number, rects: readonly Footprint[], props: Props = {}): this {
    this.prop(model, x, y, { ...props, rotation: deg });
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    for (const r of rects) {
      const xs: number[] = [];
      const zs: number[] = [];
      for (const sx of [-1, 1] as const)
        for (const sz of [-1, 1] as const) {
          const px = r.x + (sx * r.w) / 2;
          const pz = r.z + (sz * r.d) / 2;
          xs.push(x + px * c - pz * s);
          zs.push(y + px * s + pz * c);
        }
      const x0 = Math.min(...xs);
      const z0 = Math.min(...zs);
      this.block(x0, z0, Math.max(...xs) - x0, Math.max(...zs) - z0);
    }
    return this;
  }

  item(model: string, x: number, y: number, w: number, d: number, props: Props = {}): this {
    this.prop(model, x, y, props);
    return this.block(x - w / 2, y - d / 2, w, d);
  }

  bed(x: number, y: number, w: number, d: number, props: Props = {}): this {
    this.item('bed', x, y, w, d, props);
    return this.object('interact', x - w / 2, y - d / 2, { action: 'bed' }, w, d);
  }

  cart(x: number, y: number, props: Props = {}): this {
    const { w, d } = CART.block;
    this.prop('food_cart', x, y, props);
    return this.block(x - w / 2, y - d / 2, w, d);
  }

  solid(model: string, x: number, y: number, size: number, props: Props = {}): this {
    this.prop(model, x, y, props);
    return this.block(x - size / 2, y - size / 2, size, size);
  }

  rock(x: number, y: number, scale = 1, shape?: number): this {
    this.rocks.push({ x, y, scale, ...(shape === undefined ? {} : { shape }) });
    return this.prop('rock', x, y, { ...(scale === 1 ? {} : { scale }), ...(shape === undefined ? {} : { shape }) });
  }

  tree(model: 'tree' | 'pine' | 'bamboo' | 'banana', x: number, y: number, scale = 1): this {
    this.prop(model, x, y, { scale });
    return this.block(x - 0.3, y - 0.3, 0.6, 0.6);
  }

  fence(x0: number, y0: number, x1: number, y1: number, style = 'wood'): this {
    const vertical = x0 === x1;
    const length = vertical ? y1 - y0 : x1 - x0;
    this.prop('fence', (x0 + x1) / 2, (y0 + y1) / 2, { length, style, rotation: vertical ? 90 : 0 });
    return vertical ? this.block(x0 - 0.15, y0, 0.3, length) : this.block(x0, y0 - 0.15, length, 0.3);
  }

  include(src: VectorBuilder, ox: number, oz: number, lift = 0): this {
    for (const shape of src.shapes as Loose[]) {
      if (shape.kind === 'flowers' && !shape.points) continue;
      this.shapes.push(shiftShape(shape, ox, oz, lift));
    }
    for (const o of src.objects as Placed[]) this.objects.push({ ...o, id: this.nextId++, x: o.x + ox, y: o.y + oz });
    for (const c of src.collisions as Box[]) this.collisions.push({ ...c, x: c.x + ox, y: c.y + oz });
    for (const r of src.rocks) this.rocks.push({ ...r, x: r.x + ox, y: r.y + oz });
    return this;
  }

  toJSON(): object {
    return {
      id: this.id,
      width: this.width,
      height: this.height,
      base: this.base,
      settings: this.settings,
      shapes: this.shapes,
      collisions: [...this.collisions, ...this.rocks.map((r) => rockBlock(r.x, r.y, r.scale, r.shape))],
      objects: this.objects,
    };
  }
}
