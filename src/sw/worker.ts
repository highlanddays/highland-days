import { byteRange, isAsset } from './range';

interface WaitEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface FetchEvent extends Event {
  request: Request;
  respondWith(response: Promise<Response>): void;
}

interface WorkerScope {
  location: Location;
  registration: { scope: string };
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate' | 'fetch', listener: (event: Event) => void): void;
}

const worker = self as unknown as WorkerScope;
const PARAMS = new URL(worker.location.href).searchParams;
const CACHE = PARAMS.get('cache') ?? 'bb-aset';
const PREFIXES = [new URL('assets/', worker.registration.scope).href, PARAMS.get('assets') ?? ''].filter((p) => p !== '');

async function fromCache(request: Request): Promise<Response> {
  const hit = await (await caches.open(CACHE)).match(request.url, { ignoreSearch: true });
  if (!hit) return fetch(request);
  const header = request.headers.get('Range');
  if (!header) return hit;
  const blob = await hit.blob();
  const range = byteRange(header, blob.size);
  const type = hit.headers.get('Content-Type') ?? 'application/octet-stream';
  if (range.kind === 'full') return new Response(blob, { headers: { 'Content-Type': type } });
  if (range.kind === 'none') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${String(blob.size)}` } });
  return new Response(blob.slice(range.start, range.end + 1), {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Range': `bytes ${String(range.start)}-${String(range.end)}/${String(blob.size)}`,
      'Content-Length': String(range.end - range.start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

worker.addEventListener('install', () => void worker.skipWaiting());
worker.addEventListener('activate', (event) => {
  (event as WaitEvent).waitUntil(worker.clients.claim());
});
worker.addEventListener('fetch', (event) => {
  const fetchEvent = event as FetchEvent;
  const { request } = fetchEvent;
  if (request.method !== 'GET' || !isAsset(new URL(request.url), PREFIXES)) return;
  fetchEvent.respondWith(fromCache(request).catch(() => fetch(request)));
});
