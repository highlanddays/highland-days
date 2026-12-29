import type { ChunkBytes } from '../vector/pack';
import type { BuildJob, PartData, WorkerReply, WorkerRequest } from './chunkData';

export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerReply>) => void): void;
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
}

interface Pending {
  resolve: (data: PartData) => void;
  reject: (error: Error) => void;
}

export class ChunkWorkerClient {
  private readonly worker: WorkerLike;
  private readonly pending = new Map<number, Pending>();
  private next = 1;
  private broken: Error | null = null;

  constructor(worker: WorkerLike) {
    this.worker = worker;
    worker.addEventListener('message', (event) => {
      this.settle(event.data);
    });
    worker.addEventListener('error', (event) => {
      this.fail(new Error(`worker potongan area gagal: ${event.message}`));
    });
  }

  get waiting(): number {
    return this.pending.size;
  }

  open(id: string, index: unknown): void {
    this.worker.postMessage({ type: 'open', id, index });
  }

  chunk(id: string, data: ChunkBytes): void {
    this.worker.postMessage({ type: 'chunk', id, data });
  }

  drop(id: string, cx: number, cz: number): void {
    this.worker.postMessage({ type: 'drop', id, cx, cz });
  }

  build(build: BuildJob): Promise<PartData> {
    if (this.broken) return Promise.reject(this.broken);
    const job = this.next++;
    return new Promise<PartData>((resolve, reject) => {
      this.pending.set(job, { resolve, reject });
      this.worker.postMessage({ type: 'build', job, build });
    });
  }

  private settle(reply: WorkerReply): void {
    const entry = this.pending.get(reply.job);
    if (!entry) return;
    this.pending.delete(reply.job);
    if (reply.type === 'built') entry.resolve(reply.data);
    else entry.reject(new Error(reply.message));
  }

  private fail(error: Error): void {
    this.broken = error;
    for (const entry of this.pending.values()) entry.reject(error);
    this.pending.clear();
  }
}

export function startChunkWorker(): ChunkWorkerClient | null {
  if (typeof Worker === 'undefined') return null;
  try {
    return new ChunkWorkerClient(new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module', name: 'potongan-area' }));
  } catch {
    return null;
  }
}
