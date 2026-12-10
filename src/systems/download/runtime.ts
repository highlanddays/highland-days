import { DOWNLOAD } from '../../config/download';
import { assetUrl } from '../../core/assetUrl';
import { logger } from '../../core/logger';
import { missing, retryDelay, stale, totalBytes, type Asset, type Progress } from './logic';

export interface DownloadStats {
  fetched: number;
  cached: number;
}

export const downloadStats: DownloadStats = { fetched: 0, cached: 0 };

const urlOf = ([path, , hash]: Asset) => new URL(assetUrl(path, hash), location.href).href;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const openCache = () => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(DOWNLOAD.cache));
const cachedUrls = async (cache: Cache) => (await cache.keys()).map((request) => request.url);

export async function pruneAssets(wanted: readonly Asset[]): Promise<void> {
  const cache = await openCache();
  if (!cache) return;
  const keep = new Set(wanted.map(urlOf));
  await Promise.all(stale(await cachedUrls(cache), keep).map((url) => cache.delete(url)));
}

async function fetchOne(cache: Cache, asset: Asset, add: (bytes: number) => void): Promise<void> {
  const url = urlOf(asset);
  for (let attempt = 0; ; attempt++) {
    let got = 0;
    try {
      const response = await fetch(url);
      if (!response.ok || !response.body) throw new Error(`${asset[0]} → ${String(response.status)}`);
      const reader = response.body.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        chunks.push(part.value);
        got += part.value.byteLength;
        add(part.value.byteLength);
      }
      const type = response.headers.get('Content-Type') ?? 'application/octet-stream';
      await cache.put(url, new Response(new Blob(chunks), { headers: { 'Content-Type': type } }));
      add(asset[1] - got);
      return;
    } catch (error) {
      add(-got);
      if (attempt >= DOWNLOAD.retries) throw error;
      await wait(retryDelay(attempt, DOWNLOAD.backoffMs));
    }
  }
}

export async function downloadAssets(
  assets: readonly Asset[],
  onProgress: (progress: Progress) => void = () => undefined,
): Promise<DownloadStats> {
  const total = totalBytes(assets);
  const cache = await openCache();
  if (!cache) {
    onProgress({ loaded: total, total });
    return { fetched: 0, cached: 0 };
  }
  const queue = missing(assets, new Set(await cachedUrls(cache)), urlOf);
  const fetched = queue.length;
  let loaded = total - totalBytes(queue);
  let failed = false;
  onProgress({ loaded, total });
  const add = (bytes: number) => {
    if (failed) return;
    loaded += bytes;
    onProgress({ loaded, total });
  };
  const worker = async () => {
    for (let next = queue.shift(); next && !failed; next = queue.shift()) await fetchOne(cache, next, add);
  };
  await Promise.all(Array.from({ length: DOWNLOAD.concurrency }, worker)).catch((error: unknown) => {
    failed = true;
    throw error;
  });
  return { fetched, cached: assets.length - fetched };
}

const controlled = (container: ServiceWorkerContainer, timeoutMs: number): Promise<boolean> =>
  new Promise((resolve) => {
    if (container.controller) {
      resolve(true);
      return;
    }
    const done = (ok: boolean) => {
      clearTimeout(timer);
      container.removeEventListener('controllerchange', changed);
      resolve(ok);
    };
    const changed = () => {
      done(true);
    };
    const timer = setTimeout(() => {
      done(container.controller !== null);
    }, timeoutMs);
    container.addEventListener('controllerchange', changed);
  });

export async function registerWorker(timeoutMs: number = DOWNLOAD.workerWaitMs): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false;
  const base = import.meta.env.BASE_URL;
  const container = navigator.serviceWorker;
  try {
    await container.register(`${base}sw.js?cache=${DOWNLOAD.cache}`, { scope: base });
  } catch (error) {
    logger.info('service worker tidak aktif', error);
    return false;
  }
  return controlled(container, timeoutMs);
}
