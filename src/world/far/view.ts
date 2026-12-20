import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import type { GroundTextures } from '../../render/ground';
import { farMeshes } from '../build';
import type { MapObject } from '../map/logic';
import { keyOf, type ChunkGrid } from '../stream/logic';
import { coarsen, farTerrain, farWater, mergeFar, pickInto, type FarField, type Span } from './logic';
import { shapesMesh, type Shape } from './shapes';
import { silhouettes } from './silhouettes';

interface Layer {
  mesh: Mesh;
  all: ArrayLike<number>;
  spans: Map<string, Span>;
}

export class FarView {
  readonly root = new Group();
  private readonly far: FarField;
  private readonly grid: ChunkGrid;
  private readonly ground: GroundTextures;
  private readonly shapes: Layer | null;
  private terrain: Layer | null = null;
  private water: Layer | null = null;
  private stride = 0;
  private shownKeys = '';
  private terrainKeys: string[] = [];

  constructor(far: FarField, grid: ChunkGrid, ground: GroundTextures, objects: readonly MapObject[], cell: number) {
    this.root.name = 'far-view';
    this.far = far;
    this.grid = grid;
    this.ground = ground;
    this.shapes = shapeLayer(far, objects, cell);
    if (this.shapes) this.root.add(this.shapes.mesh);
    this.setStride(1);
    this.sync(
      false,
      () => false,
      () => false,
    );
  }

  get detail(): number {
    return this.stride;
  }

  setStride(stride: number): void {
    if (stride === this.stride) return;
    this.stride = stride;
    for (const layer of [this.terrain, this.water]) if (layer) drop(layer.mesh);
    const far = coarsen(this.far, stride);
    const g = this.grid;
    const parts = [];
    for (let cz = 0; cz < g.rows; cz++)
      for (let cx = 0; cx < g.cols; cx++) {
        const region = { x0: cx * g.size, z0: cz * g.size, x1: (cx + 1) * g.size, z1: (cz + 1) * g.size };
        parts.push({ key: keyOf({ cx, cz }), terrain: farTerrain(far, region), water: farWater(far, region) });
      }
    const merged = mergeFar(parts);
    const meshes = farMeshes(merged.terrain, merged.water, this.ground);
    const spansOf = (pick: 'terrain' | 'water') => new Map([...merged.spans].map(([k, s]) => [k, s[pick]]));
    this.terrain = { mesh: meshes.terrain, all: merged.terrain.indices, spans: spansOf('terrain') };
    this.water = meshes.water ? { mesh: meshes.water, all: merged.water.indices, spans: spansOf('water') } : null;
    for (const layer of [this.terrain, this.water])
      if (layer) {
        layer.mesh.frustumCulled = false;
        this.root.add(layer.mesh);
        apply(layer, this.terrainKeys);
      }
  }

  sync(on: boolean, coarse: (key: string) => boolean, hidden: (key: string) => boolean): void {
    this.root.visible = on;
    const terrain = on && this.terrain ? [...this.terrain.spans.keys()].filter(coarse) : [];
    const shapes = on && this.shapes ? [...this.shapes.spans.keys()].filter(hidden) : [];
    const id = `${terrain.join(',')}|${shapes.join(',')}`;
    if (id === this.shownKeys) return;
    this.shownKeys = id;
    this.terrainKeys = terrain;
    for (const layer of [this.terrain, this.water]) if (layer) apply(layer, terrain);
    if (this.shapes) apply(this.shapes, shapes);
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
