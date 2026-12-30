import { Group } from 'three';
import { logger } from '../../core/logger';
import { freezeStatic } from '../../render/freeze';
import type { AreaData } from '../map/logic';
import { applyChunk, dropChunk, type StreamedArea } from '../vector/load';
import type { ChunkBytes } from '../vector/pack';
import { chunkAt, evict, gridOf, inside, keyOf, parseKey, ring, wanted, type ChunkGrid, type ChunkKey, type StreamRule } from './logic';

export interface StreamStats {
  data: number;
  dataDropped: number;
  meshes: number;
  pending: number;
  building: number;
  built: number;
  dropped: number;
}

export interface StreamDeps {
  fetchChunk: (cx: number, cz: number) => Promise<ChunkBytes>;
  build: (area: AreaData, cx: number, cz: number, size: number) => Group | Promise<Group>;
  dispose: (group: Group) => void;
  onData: (key: string) => void;
  onDrop?: (key: string) => void;
  rush?: (on: boolean) => void;
}

export class ChunkStreamer {
  readonly root = new Group();
  private readonly stream: StreamedArea;
  private readonly deps: StreamDeps;
  private readonly rule: StreamRule;
  private readonly grid: ChunkGrid;
  private readonly meshes = new Map<string, Group>();
  private readonly used = new Map<string, number>();
  private readonly dataUsed = new Map<string, number>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly building = new Map<string, Promise<void>>();
  private closed = false;
  private wantKeys = new Set<string>();
  private focus: string | null = null;
  private held: { data: Set<string>; meshes: Set<string> } | null = null;
  private clock = 0;
  private built = 0;
  private dropped = 0;
  private dataDropped = 0;

  constructor(stream: StreamedArea, deps: StreamDeps, rule: StreamRule) {
    this.stream = stream;
    this.deps = deps;
    this.rule = rule;
    this.grid = gridOf(stream.index.width, stream.index.height, stream.index.chunk);
    this.root.name = `stream:${stream.index.id}`;
    this.root.matrixAutoUpdate = false;
  }

  get chunkSize(): number {
    return this.grid.size;
  }

  get builtTotal(): number {
    return this.built;
  }

  async prime(x: number, z: number): Promise<void> {
    const needed = wanted(this.grid, x, z, 0, 0, { ...this.rule, radius: this.rule.radius + 1 });
    this.held = {
      data: new Set(needed.map(keyOf)),
      meshes: new Set(wanted(this.grid, x, z, 0, 0, this.rule).map(keyOf)),
    };
    await Promise.all(needed.map((c) => this.fetchData(c)));
    this.deps.rush?.(true);
    try {
      this.advance(x, z, 0, 0, Infinity);
      await this.settled();
    } finally {
      this.deps.rush?.(false);
    }
  }

  async settled(): Promise<void> {
    while (this.building.size > 0) await Promise.all(this.building.values());
  }

  update(x: number, z: number, vx: number, vz: number, budget = 1): void {
    const at = keyOf(chunkAt(this.grid, x, z));
    if (at !== this.focus) this.held = null;
    this.focus = at;
    this.advance(x, z, vx, vz, budget);
  }

  private advance(x: number, z: number, vx: number, vz: number, budget: number): void {
    this.clock++;
    const dataRule = { ...this.rule, radius: this.rule.radius + 1 };
    const needed = wanted(this.grid, x, z, vx, vz, dataRule);
    for (const c of needed)
      this.fetchData(c).catch((error: unknown) => {
        logger.warn(error);
      });
    this.trimData(new Set([...needed.map(keyOf), ...(this.held?.data ?? [])]));
    const want = wanted(this.grid, x, z, vx, vz, this.rule);
    const keys = new Set([...want.map(keyOf), ...(this.held?.meshes ?? [])]);
    this.wantKeys = keys;
    for (const k of keys) if (this.used.has(k)) this.used.set(k, this.clock);
    for (const k of evict(this.used, Math.max(this.rule.keep, keys.size), keys)) this.drop(k);
    let left = budget;
    const parallel = budget === Infinity ? Infinity : (this.rule.parallel ?? Infinity);
    for (const c of want) {
      if (left <= 0 || this.building.size >= parallel) break;
      const key = keyOf(c);
      if (this.meshes.has(key) || this.building.has(key) || !this.ready(c)) continue;
      this.build(c);
      left--;
    }
  }

  covered(x: number, z: number): boolean {
    return ring(this.grid, chunkAt(this.grid, x, z), this.rule.radius).every((c) => this.meshes.has(keyOf(c)) || !this.ready(c));
  }

  private ready(c: ChunkKey): boolean {
    return ring(this.grid, c, 1).every((n) => this.stream.loaded.has(keyOf(n)));
  }

  private build(c: ChunkKey): void {
    const key = keyOf(c);
    const made = this.deps.build(this.stream.area, c.cx, c.cz, this.stream.index.chunk);
    if (!(made instanceof Promise)) {
      this.attach(key, made);
      this.trim();
      return;
    }
    const job = made.then(
      (group) => {
        this.building.delete(key);
        if (this.closed) this.deps.dispose(group);
        else {
          this.attach(key, group);
          this.trim();
        }
      },
      (error: unknown) => {
        this.building.delete(key);
        logger.warn(error);
      },
    );
    this.building.set(key, job);
  }

  private trimData(protect: ReadonlySet<string>): void {
    for (const k of protect) this.dataUsed.set(k, this.clock);
    const limit = this.rule.data;
    if (limit === undefined) return;
    for (const k of evict(this.dataUsed, Math.max(limit, protect.size), protect)) {
      if (this.pending.has(k)) continue;
      const { cx, cz } = parseKey(k);
      this.dataUsed.delete(k);
      dropChunk(this.stream, cx, cz);
      this.dataDropped++;
      this.deps.onDrop?.(k);
    }
  }

  private trim(): void {
    for (const k of evict(this.used, Math.max(this.rule.keep, this.wantKeys.size), this.wantKeys)) this.drop(k);
  }

  private attach(key: string, group: Group): void {
    this.meshes.set(key, group);
    this.used.set(key, this.clock);
    this.root.add(group);
    freezeStatic(group);
    this.built++;
  }

  private drop(key: string): void {
    const group = this.meshes.get(key);
    if (group) this.deps.dispose(group);
    this.meshes.delete(key);
    this.used.delete(key);
    this.dropped++;
  }

  private fetchData(c: ChunkKey): Promise<void> {
    const key = keyOf(c);
    if (!inside(this.grid, c) || this.stream.loaded.has(key)) return Promise.resolve();
    const running = this.pending.get(key);
    if (running) return running;
    const job = this.deps
      .fetchChunk(c.cx, c.cz)
      .then((data) => {
        applyChunk(this.stream, data);
        this.deps.onData(key);
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, job);
    return job;
  }

  stats(): StreamStats {
    return {
      data: this.stream.loaded.size,
      dataDropped: this.dataDropped,
      meshes: this.meshes.size,
      pending: this.pending.size,
      building: this.building.size,
      built: this.built,
      dropped: this.dropped,
    };
  }

  loadedMeshes(): string[] {
    return [...this.meshes.keys()].sort();
  }

  dispose(): void {
    this.closed = true;
    for (const k of [...this.meshes.keys()]) this.drop(k);
    this.root.removeFromParent();
  }
}
