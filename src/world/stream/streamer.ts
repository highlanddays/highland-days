import { Group } from 'three';
import { logger } from '../../core/logger';
import type { AreaData } from '../map/logic';
import { applyChunk, type StreamedArea } from '../vector/load';
import { chunkFile } from '../vector/stream';
import { evict, gridOf, inside, keyOf, ring, wanted, type ChunkGrid, type ChunkKey, type StreamRule } from './logic';

export interface StreamStats {
  data: number;
  meshes: number;
  pending: number;
  built: number;
  dropped: number;
}

export interface StreamDeps {
  fetchJson: (file: string) => Promise<unknown>;
  build: (area: AreaData, cx: number, cz: number, size: number) => Group;
  dispose: (group: Group) => void;
  onData: (key: string) => void;
}

export class ChunkStreamer {
  readonly root = new Group();
  private readonly stream: StreamedArea;
  private readonly deps: StreamDeps;
  private readonly rule: StreamRule;
  private readonly grid: ChunkGrid;
  private readonly meshes = new Map<string, Group>();
  private readonly used = new Map<string, number>();
  private readonly pending = new Map<string, Promise<void>>();
  private clock = 0;
  private built = 0;
  private dropped = 0;

  constructor(stream: StreamedArea, deps: StreamDeps, rule: StreamRule) {
    this.stream = stream;
    this.deps = deps;
    this.rule = rule;
    this.grid = gridOf(stream.index.width, stream.index.height, stream.index.chunk);
    this.root.name = `stream:${stream.index.id}`;
  }

  get builtTotal(): number {
    return this.built;
  }

  async prime(x: number, z: number): Promise<void> {
    const dataRule = { ...this.rule, radius: this.rule.radius + 1 };
    await Promise.all(wanted(this.grid, x, z, 0, 0, dataRule).map((c) => this.fetchData(c)));
    this.update(x, z, 0, 0, Infinity);
  }

  update(x: number, z: number, vx: number, vz: number, budget = 1): void {
    this.clock++;
    const dataRule = { ...this.rule, radius: this.rule.radius + 1 };
    for (const c of wanted(this.grid, x, z, vx, vz, dataRule))
      this.fetchData(c).catch((error: unknown) => {
        logger.warn(error);
      });
    const want = wanted(this.grid, x, z, vx, vz, this.rule);
    const keys = new Set(want.map(keyOf));
    for (const k of keys) if (this.used.has(k)) this.used.set(k, this.clock);
    for (const k of evict(this.used, Math.max(this.rule.keep, keys.size), keys)) this.drop(k);
    let left = budget;
    for (const c of want) {
      if (left <= 0) break;
      if (this.meshes.has(keyOf(c)) || !this.ready(c)) continue;
      this.build(c);
      left--;
    }
  }

  private ready(c: ChunkKey): boolean {
    return ring(this.grid, c, 1).every((n) => this.stream.loaded.has(keyOf(n)));
  }

  private build(c: ChunkKey): void {
    const key = keyOf(c);
    const group = this.deps.build(this.stream.area, c.cx, c.cz, this.stream.index.chunk);
    group.updateMatrixWorld(true);
    this.meshes.set(key, group);
    this.used.set(key, this.clock);
    this.root.add(group);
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
      .fetchJson(chunkFile(this.stream.index.id, c.cx, c.cz))
      .then((json) => {
        applyChunk(this.stream, json);
        this.deps.onData(key);
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, job);
    return job;
  }

  stats(): StreamStats {
    return {
      data: this.stream.loaded.size,
      meshes: this.meshes.size,
      pending: this.pending.size,
      built: this.built,
      dropped: this.dropped,
    };
  }

  loadedMeshes(): string[] {
    return [...this.meshes.keys()].sort();
  }

  dispose(): void {
    for (const k of [...this.meshes.keys()]) this.drop(k);
    this.root.removeFromParent();
  }
}
