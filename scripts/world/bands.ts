import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';
import type { Band, bakeBand as BakeBand, joinBands as JoinBands, prepare as Prepare } from '../../src/world/vector/bake.ts';

interface Kernel {
  bakeBand: typeof BakeBand;
  joinBands: typeof JoinBands;
  prepare: typeof Prepare;
}
type Source = object & { width: number; height: number };

const ROWS = 64;
const PARALLEL_FROM = 600;
const WORKERS = Math.max(1, Math.min(6, availableParallelism() - 2));

export const worldServer = () =>
  createServer({
    root: join(import.meta.dirname, '..', '..'),
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });

export async function bandsOf(source: Source, kernel: Kernel): Promise<Band | undefined> {
  if (source.height < PARALLEL_FROM) return undefined;
  const queue = Array.from({ length: Math.ceil(source.height / ROWS) }, (_, i) => i * ROWS);
  const parts: Band[] = [];
  const run = () =>
    new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: source });
      const next = () => {
        const z0 = queue.shift();
        if (z0 === undefined)
          void worker.terminate().then(() => {
            resolve();
          });
        else worker.postMessage([z0, Math.min(source.height, z0 + ROWS)]);
      };
      worker.on('message', (band: Band | 'siap') => {
        if (band !== 'siap') parts.push(band);
        next();
      });
      worker.on('error', reject);
    });
  await Promise.all(Array.from({ length: WORKERS }, run));
  return kernel.joinBands(source, parts);
}

if (!isMainThread && parentPort) {
  const port = parentPort;
  const server = await worldServer();
  const { bakeBand, prepare } = (await server.ssrLoadModule('/src/world/vector/bake.ts')) as Kernel;
  const area = prepare(workerData);
  port.on('message', ([z0, z1]: [number, number]) => {
    port.postMessage(bakeBand(area, z0, z1));
  });
  port.postMessage('siap');
}
