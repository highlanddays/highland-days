import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { FAR_VIEW } from '../../config/world';
import type { GroundTextures } from '../../render/ground';
import { farMeshes } from '../build';
import type { MapObject } from '../map/logic';
import { keyOf, type ChunkGrid } from '../stream/logic';
import { coarsen, farTerrain, farWater, mergeFar, pickInto, regionsNear, type FarField, type Span } from './logic';
import { shapesMesh, type Shape } from './shapes';
import { silhouettes } from './silhouettes';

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

interface Region {
  rx: number;
  rz: number;
  fine: FarDetail | null;
  pending: boolean;
  terrain: Layer | null;
  water: Layer | null;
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
  private stride = 0;
  private version = 0;
  private shownKeys = '';
  private terrainKeys: string[] = [];
  private on = false;
  private coarseKey: (key: string) => boolean = () => false;
  private hiddenKey: (key: string) => boolean = () => false;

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
        this.parts.set(keyOf({ cx: rx, cz: rz }), { rx, rz, fine: null, pending: false, terrain: null, water: null, shapes: null });
    this.setStride(1);
  }

  get detail(): number {
    return this.stride;
  }

  get fineRegions(): string[] {
    return [...this.parts].filter(([, r]) => r.fine).map(([k]) => k);
  }

  async focus(x: number, z: number): Promise<void> {
    const per = this.regions.size;
    const span = {
      cols: Math.ceil((this.grid.cols * this.grid.size) / per),
      rows: Math.ceil((this.grid.rows * this.grid.size) / per),
      size: per,
    };
    const want = new Set(regionsNear(span, x, z, FAR_VIEW.fineReach).map(keyOf));
    const keep = new Set(regionsNear(span, x, z, FAR_VIEW.keepReach).map(keyOf));
    const loads: Promise<void>[] = [];
    for (const [key, r] of this.parts) {
      if (want.has(key) && !r.fine && !r.pending) loads.push(this.fetch(key, r));
      else if (!keep.has(key) && r.fine) {
        r.fine = null;
        this.rebuild(r);
      }
    }
    await Promise.all(loads);
  }

  private async fetch(key: string, r: Region): Promise<void> {
    r.pending = true;
    const detail = await this.regions.load(r.rx, r.rz).catch(() => null);
    r.pending = false;
    if (!detail || !this.parts.has(key)) return;
    r.fine = detail;
    this.rebuild(r);
  }

  setStride(stride: number): void {
    if (stride === this.stride) return;
    this.stride = stride;
    for (const r of this.parts.values()) this.rebuild(r);
  }

  private rebuild(r: Region): void {
    for (const layer of [r.terrain, r.water, r.shapes]) if (layer) drop(layer.mesh);
    r.terrain = r.water = r.shapes = null;
    const far = r.fine ? coarsen(r.fine.far, this.stride) : this.coarse;
    const g = this.grid;
    const k = Math.round(this.regions.size / g.size);
    const parts = [];
    for (let cz = r.rz * k; cz < Math.min(g.rows, (r.rz + 1) * k); cz++)
      for (let cx = r.rx * k; cx < Math.min(g.cols, (r.rx + 1) * k); cx++) {
        const region = { x0: cx * g.size, z0: cz * g.size, x1: (cx + 1) * g.size, z1: (cz + 1) * g.size };
        parts.push({ key: keyOf({ cx, cz }), terrain: farTerrain(far, region), water: farWater(far, region) });
      }
    const merged = mergeFar(parts);
    const meshes = farMeshes(merged.terrain, merged.water, this.ground);
    const spansOf = (pick: 'terrain' | 'water') => new Map([...merged.spans].map(([key, s]) => [key, s[pick]]));
    r.terrain = { mesh: meshes.terrain, all: merged.terrain.indices, spans: spansOf('terrain') };
    r.water = meshes.water ? { mesh: meshes.water, all: merged.water.indices, spans: spansOf('water') } : null;
    r.shapes = r.fine ? shapeLayer(r.fine.far, r.fine.landmarks, this.cell) : null;
    for (const layer of [r.terrain, r.water, r.shapes])
      if (layer) {
        layer.mesh.frustumCulled = false;
        this.root.add(layer.mesh);
      }
    this.version++;
    this.show();
  }

  sync(on: boolean, coarse: (key: string) => boolean, hidden: (key: string) => boolean): void {
    this.on = on;
    this.coarseKey = coarse;
    this.hiddenKey = hidden;
    this.show();
  }

  private show(): void {
    this.root.visible = this.on;
    const terrain: string[] = [];
    const shapes: string[] = [];
    for (const r of this.parts.values()) {
      if (this.on && r.terrain) terrain.push(...[...r.terrain.spans.keys()].filter(this.coarseKey));
      if (this.on && r.shapes) shapes.push(...[...r.shapes.spans.keys()].filter(this.hiddenKey));
    }
    const id = `${String(this.version)}|${terrain.join(',')}|${shapes.join(',')}`;
    if (id === this.shownKeys) return;
    this.shownKeys = id;
    this.terrainKeys = terrain;
    for (const r of this.parts.values()) {
      for (const layer of [r.terrain, r.water]) if (layer) apply(layer, terrain);
      if (r.shapes) apply(r.shapes, shapes);
    }
  }

  shown(): string[] {
    return this.root.visible ? [...this.terrainKeys] : [];
  }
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
