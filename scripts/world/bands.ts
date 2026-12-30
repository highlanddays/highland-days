import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import type {
  Band,
  bakeBand as BakeBand,
  joinBands as JoinBands,
  prepare as Prepare,
  shapesIn as ShapesIn,
} from '../../src/world/vector/bake.ts';
import { bandKey } from './bandKey.ts';

interface Kernel {
  bakeBand: typeof BakeBand;
  joinBands: typeof JoinBands;
  prepare: typeof Prepare;
  shapesIn: typeof ShapesIn;
}
type Source = object & { id?: string; width: number; height: number };

const ROWS = 64;
const PARALLEL_FROM = 600;
const WORKERS = Math.max(1, Math.min(6, availableParallelism() - 2));
const ROOT = join(import.meta.dirname, '..', '..');
const CACHE = join(ROOT, '.cache', 'bake');

export const worldServer = () =>
  createServer({
    root: ROOT,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });

export async function bandsOf(source: Source, kernel: Kernel, rules: string): Promise<Band | undefined> {
  if (source.height < PARALLEL_FROM) return undefined;
  const area = kernel.prepare(source);
  mkdirSync(CACHE, { recursive: true });
  const parts: Band[] = [];
  const queue: number[] = [];
  const files = new Map<number, string>();
  for (let z0 = 0; z0 < source.height; z0 += ROWS) {
    const shapes = kernel.shapesIn(area, z0, Math.min(source.height, z0 + ROWS));
    const file = `${area.id}-${bandKey(rules, area, shapes, z0)}.bin`;
    files.set(z0, file);
    if (existsSync(join(CACHE, file))) parts.push(deserialize(gunzipSync(readFileSync(join(CACHE, file)))) as Band);
    else queue.push(z0);
  }
  console.log(`${area.id}: ${String(parts.length)} pita dari cache, ${String(queue.length)} dipanggang`);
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
        if (band !== 'siap') {
          parts.push(band);
          writeFileSync(join(CACHE, files.get(band.z0) ?? ''), gzipSync(serialize(band), { level: 1 }));
        }
        next();
      });
      worker.on('error', reject);
    });
  await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, run));
  const used = new Set(files.values());
  for (const file of readdirSync(CACHE)) if (file.startsWith(`${area.id}-`) && !used.has(file)) rmSync(join(CACHE, file));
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
