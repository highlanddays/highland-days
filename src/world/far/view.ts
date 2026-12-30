import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { FAR_VIEW } from '../../config/world';
import type { GroundTextures } from '../../render/ground';
import { farMeshes } from '../build';
import type { MapObject } from '../map/logic';
import { keyOf, parseKey, type ChunkGrid } from '../stream/logic';
import { coarsen, farTerrain, farWater, mergeFar, pickInto, openSea, regionsNear, type FarField, type Span } from './logic';
import { shapesMesh, type Shape } from './shapes';
import { silhouettes } from './silhouettes';

export interface FarLook {
  reach: number;
  fine: number;
  detailed: boolean;
}

export const FULL_LOOK: FarLook = { reach: FAR_VIEW.cameraFar, fine: FAR_VIEW.fineChunk, detailed: true };

interface Layer {
  mesh: Mesh;
  all: ArrayLike<number>;
  spans: Map<string, Span>;
}

export interface FarDetail {
  far: FarField;
  landmarks: readonly MapObject[];
}

export interface FarRegions {
  size: number;
  load: (rx: number, rz: number) => Promise<FarDetail | null>;
}

interface Pair {
  terrain: Layer;
  water: Layer | null;
}

type Part = Parameters<typeof mergeFar>[0][number];

interface Region {
  rx: number;
  rz: number;
  fine: FarDetail | null;
  pending: boolean;
  coarse: Part[] | null;
  near: Pair | null;
  shapes: Layer | null;
}

export class FarView {
  readonly root = new Group();
  private readonly coarse: FarField;
  private readonly grid: ChunkGrid;
  private readonly ground: GroundTextures;
  private readonly cell: number;
  private readonly regions: FarRegions;
  private readonly parts = new Map<string, Region>();
  private stride = 1;
  private version = 0;
  private shownKeys = '';
  private terrainKeys: string[] = [];
  private on = false;
  private readonly inflight = new Set<Promise<void>>();
  private view: FarLook = FULL_LOOK;
  private coarseKey: (key: string) => boolean = () => false;
  private hiddenKey: (key: string) => boolean = () => false;
  private at: { x: number; z: number } | null = null;
  private base: Pair | null = null;
  private baseKeys = '';
  private readonly sea = new Map<string, boolean>();

  constructor(coarse: FarField, grid: ChunkGrid, ground: GroundTextures, cell: number, regions: FarRegions) {
    this.root.name = 'far-view';
    this.coarse = coarse;
    this.grid = grid;
    this.ground = ground;
    this.cell = cell;
    this.regions = regions;
    const per = regions.size;
    for (let rz = 0; rz * per < grid.rows * grid.size; rz++)
      for (let rx = 0; rx * per < grid.cols * grid.size; rx++)
        this.parts.set(keyOf({ cx: rx, cz: rz }), { rx, rz, fine: null, pending: false, coarse: null, near: null, shapes: null });
  }

  get detail(): number {
    return this.stride;
  }

  get fineRegions(): string[] {
    return [...this.parts].filter(([, r]) => r.fine).map(([k]) => k);
  }

  async focus(x: number, z: number, view: FarLook = this.view): Promise<void> {
    this.at = { x, z };
    this.view = view;
    const per = this.regions.size;
    const span = {
      cols: Math.ceil((this.grid.cols * this.grid.size) / per),
      rows: Math.ceil((this.grid.rows * this.grid.size) / per),
      size: per,
    };
    const want = new Set(
      view.detailed
        ? regionsNear(span, x, z, FAR_VIEW.fineReach)
            .filter((c) => !this.isOpenSea(c.cx, c.cz))
            .map(keyOf)
        : [],
    );
    const keep = new Set(regionsNear(span, x, z, FAR_VIEW.keepReach).map(keyOf));
    const seen = new Set(regionsNear(span, x, z, view.reach + this.grid.size).map(keyOf));
    const loads: Promise<void>[] = [];
    const keys = [...seen].sort().join(' ');
    if (keys !== this.baseKeys) {
      this.baseKeys = keys;
      dropPair(this.base);
      const parts: Part[] = [];
      for (const [key, r] of this.parts) {
        if (!seen.has(key)) r.coarse = null;
        else parts.push(...(r.coarse ??= this.partsOf(r, this.coarse)));
      }
      this.base = parts.length > 0 ? this.layers(parts) : null;
      this.version++;
    }
    for (const [key, r] of this.parts) {
      if (r.fine && (r.near !== null) !== this.needsNear(r)) this.setNear(r);
      if (want.has(key) && !r.fine && !r.pending) loads.push(this.fetch(key, r));
      else if (view.detailed && !keep.has(key) && r.fine) {
        r.fine = null;
        this.setNear(r);
      }
    }
    this.show();
    await Promise.all(loads);
  }

  private isOpenSea(rx: number, rz: number): boolean {
    const key = keyOf({ cx: rx, cz: rz });
    let open = this.sea.get(key);
    if (open === undefined) {
      const per = this.regions.size;
      open = openSea(this.coarse, { x0: rx * per, z0: rz * per, x1: (rx + 1) * per, z1: (rz + 1) * per });
      this.sea.set(key, open);
    }
    return open;
  }

  private fetch(key: string, r: Region): Promise<void> {
    const job = this.load(key, r).finally(() => this.inflight.delete(job));
    this.inflight.add(job);
    return job;
  }

  private async load(key: string, r: Region): Promise<void> {
    r.pending = true;
    const detail = await this.regions.load(r.rx, r.rz).catch(() => null);
    r.pending = false;
    if (!detail || !this.parts.has(key)) return;
    r.fine = detail;
    this.setNear(r);
    this.show();
  }

  setStride(stride: number): void {
    if (stride === this.stride) return;
    this.stride = stride;
    for (const r of this.parts.values()) if (r.fine) this.setNear(r);
    this.show();
  }

  private setNear(r: Region): void {
    dropPair(r.near);
    if (r.shapes) drop(r.shapes.mesh);
    r.near = r.fine && this.needsNear(r) ? this.layers(this.partsOf(r, coarsen(r.fine.far, this.stride))) : null;
    r.shapes = r.fine ? shapeLayer(r.fine.far, r.fine.landmarks, this.cell) : null;
    if (r.shapes) this.place(r.shapes.mesh);
    this.version++;
  }

  private needsNear(r: Region): boolean {
    if (!this.at || !this.view.detailed) return false;
    const per = this.regions.size;
    const dx = Math.max(r.rx * per - this.at.x, 0, this.at.x - (r.rx + 1) * per);
    const dz = Math.max(r.rz * per - this.at.z, 0, this.at.z - (r.rz + 1) * per);
    return Math.hypot(dx, dz) <= this.view.fine + this.grid.size;
  }

  async idle(): Promise<void> {
    while (this.inflight.size > 0) await Promise.all([...this.inflight]);
  }

  private partsOf(r: Region, far: FarField): Part[] {
    const g = this.grid;
    const k = Math.round(this.regions.size / g.size);
    const parts: Part[] = [];
    for (let cz = r.rz * k; cz < Math.min(g.rows, (r.rz + 1) * k); cz++)
      for (let cx = r.rx * k; cx < Math.min(g.cols, (r.rx + 1) * k); cx++) {
        const region = { x0: cx * g.size, z0: cz * g.size, x1: (cx + 1) * g.size, z1: (cz + 1) * g.size };
        parts.push({ key: keyOf({ cx, cz }), terrain: farTerrain(far, region), water: farWater(far, region) });
      }
    return parts;
  }

  private layers(parts: readonly Part[]): Pair {
    const merged = mergeFar(parts);
    const meshes = farMeshes(merged.terrain, merged.water, this.ground);
    const spansOf = (pick: 'terrain' | 'water') => new Map([...merged.spans].map(([key, s]) => [key, s[pick]]));
    const pair: Pair = {
      terrain: { mesh: meshes.terrain, all: merged.terrain.indices, spans: spansOf('terrain') },
      water: meshes.water ? { mesh: meshes.water, all: merged.water.indices, spans: spansOf('water') } : null,
    };
    for (const layer of [pair.terrain, pair.water]) if (layer) this.place(layer.mesh);
    return pair;
  }

  private place(mesh: Object3D): void {
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.root.add(mesh);
    mesh.updateMatrixWorld(true);
  }

  sync(on: boolean, coarse: (key: string) => boolean, hidden: (key: string) => boolean, view: FarLook = FULL_LOOK): void {
    this.on = on;
    this.view = view;
    this.coarseKey = coarse;
    this.hiddenKey = hidden;
    this.show();
  }

  private show(): void {
    this.root.visible = this.on;
    const base: string[] = [];
    const near: string[] = [];
    const shapes: string[] = [];
    if (this.on && this.base)
      for (const k of this.base.terrain.spans.keys()) {
        const d = this.distance(k);
        if (!this.coarseKey(k) || d > this.view.reach + this.grid.size) continue;
        (this.view.detailed && this.fineAt(k) && d <= this.view.fine ? near : base).push(k);
      }
    for (const r of this.parts.values())
      if (this.on && this.view.detailed && r.shapes) shapes.push(...[...r.shapes.spans.keys()].filter(this.hiddenKey));
    const id = `${String(this.version)}|${base.join(',')}|${near.join(',')}|${shapes.join(',')}`;
    if (id === this.shownKeys) return;
    this.shownKeys = id;
    this.terrainKeys = [...near, ...base];
    for (const layer of [this.base?.terrain, this.base?.water]) if (layer) apply(layer, base);
    for (const r of this.parts.values()) {
      for (const layer of [r.near?.terrain, r.near?.water]) if (layer) apply(layer, near);
      if (r.shapes) apply(r.shapes, shapes);
    }
  }

  private fineAt(key: string): boolean {
    const { cx, cz } = parseKey(key);
    const per = this.regions.size / this.grid.size;
    return (this.parts.get(keyOf({ cx: Math.floor(cx / per), cz: Math.floor(cz / per) }))?.near ?? null) !== null;
  }

  private distance(key: string): number {
    if (!this.at) return 0;
    const { cx, cz } = parseKey(key);
    const s = this.grid.size;
    const dx = Math.max(cx * s - this.at.x, 0, this.at.x - (cx + 1) * s);
    const dz = Math.max(cz * s - this.at.z, 0, this.at.z - (cz + 1) * s);
    return Math.hypot(dx, dz);
  }

  shown(): string[] {
    return this.root.visible ? [...this.terrainKeys] : [];
  }
}

function dropPair(pair: Pair | null): void {
  if (!pair) return;
  drop(pair.terrain.mesh);
  if (pair.water) drop(pair.water.mesh);
}

function drop(mesh: Mesh): void {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of list) if (m.userData.shared !== true) m.dispose();
}

function apply(layer: Layer, keys: readonly string[]): void {
  const spans = keys.map((k) => layer.spans.get(k)).filter((s) => s !== undefined);
  const geometry = layer.mesh.geometry;
  let index = geometry.getIndex();
  if (index?.array.length !== layer.all.length || !(index.array instanceof Uint32Array)) {
    index = new BufferAttribute(new Uint32Array(layer.all.length), 1);
    geometry.setIndex(index);
  }
  const count = pickInto(layer.all, spans, index.array as Uint32Array);
  index.clearUpdateRanges();
  index.addUpdateRange(0, count);
  index.needsUpdate = true;
  geometry.setDrawRange(0, count);
  layer.mesh.visible = count > 0;
}

function shapeLayer(far: FarField, objects: readonly MapObject[], cell: number): Layer | null {
  const byKey = new Map<string, Shape[]>();
  for (const { at, shape } of silhouettes(objects, far)) {
    const key = keyOf({ cx: Math.floor(at.x / cell), cz: Math.floor(at.z / cell) });
    const list = byKey.get(key) ?? [];
    list.push(shape);
    byKey.set(key, list);
  }
  if (byKey.size === 0) return null;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const spans = new Map<string, Span>();
  for (const [key, shapes] of byKey) {
    const m = shapesMesh(shapes);
    const start = positions.length / 3;
    positions.push(...m.positions);
    normals.push(...m.normals);
    colors.push(...m.colors);
    spans.set(key, { start, end: positions.length / 3 });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normals), 3));
  geometry.setAttribute('color', new BufferAttribute(Float32Array.from(colors), 3));
  const all = Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  geometry.setIndex(new BufferAttribute(new Uint32Array(all.length), 1));
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide }));
  mesh.name = 'far-shapes';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, all, spans };
}
