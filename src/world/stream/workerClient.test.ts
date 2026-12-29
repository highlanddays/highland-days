import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import type { PartData, WorkerReply, WorkerRequest } from './chunkData';
import { ChunkWorkerClient, type WorkerLike } from './workerClient';

class FakeWorker implements WorkerLike {
  sent: WorkerRequest[] = [];
  private onMessage: ((event: MessageEvent<WorkerReply>) => void) | null = null;
  private onError: ((event: ErrorEvent) => void) | null = null;
  postMessage(message: WorkerRequest): void {
    this.sent.push(message);
  }
  addEventListener(type: 'message' | 'error', listener: never): void {
    if (type === 'message') this.onMessage = listener;
    else this.onError = listener;
  }
  reply(r: WorkerReply): void {
    this.onMessage?.({ data: r } as MessageEvent<WorkerReply>);
  }
  crash(message: string): void {
    this.onError?.({ message } as ErrorEvent);
  }
}

const empty: PartData = { pieces: [], beds: null, water: null, decor: null };
const job = { id: 'bandung', cx: 1, cz: 2, size: 64, rock: 3 };

describe('ChunkWorkerClient (P1B-22b1)', () => {
  it('urutan pesan dijaga: buka area, data potongan, lalu permintaan bangun', () => {
    const w = new FakeWorker();
    const c = new ChunkWorkerClient(w);
    c.open('bandung', { a: 1 });
    c.chunk('bandung', readChunk('bandung/0-0.bin'));
    void c.build(job);
    expect(w.sent.map((m) => m.type)).toEqual(['open', 'chunk', 'build']);
    expect(c.waiting).toBe(1);
  });

  it('balasan diteruskan ke janji yang tepat sesuai nomor tugas', async () => {
    const w = new FakeWorker();
    const c = new ChunkWorkerClient(w);
    const a = c.build(job);
    const b = c.build({ ...job, cx: 9 });
    w.reply({ type: 'failed', job: 2, message: 'rusak' });
    w.reply({ type: 'built', job: 1, data: empty });
    await expect(a).resolves.toBe(empty);
    await expect(b).rejects.toThrow('rusak');
    expect(c.waiting).toBe(0);
  });

  it('worker mati: semua tugas menunggu ditolak dan tugas baru langsung ditolak (jatuh ke jalur lama)', async () => {
    const w = new FakeWorker();
    const c = new ChunkWorkerClient(w);
    const a = c.build(job);
    w.crash('boom');
    await expect(a).rejects.toThrow('boom');
    await expect(c.build(job)).rejects.toThrow('boom');
  });
});
