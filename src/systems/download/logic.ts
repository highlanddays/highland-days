export type Asset = readonly [path: string, bytes: number, hash: string];

export interface DownloadPlan {
  core: Asset[];
  later: Asset[];
}

export interface Progress {
  loaded: number;
  total: number;
}

const MB = 1024 * 1024;

const extension = (path: string) => path.slice(path.lastIndexOf('.') + 1);

export function planDownload(
  manifest: readonly Asset[],
  format: string,
  formats: readonly string[],
  later: readonly RegExp[],
): DownloadPlan {
  const used = manifest.filter(([path]) => !path.startsWith('audio/') || !formats.includes(extension(path)) || extension(path) === format);
  const deferred = (path: string) => later.some((re) => re.test(path));
  return { core: used.filter(([path]) => !deferred(path)), later: used.filter(([path]) => deferred(path)) };
}

export const totalBytes = (assets: readonly Asset[]): number => assets.reduce((sum, [, bytes]) => sum + bytes, 0);

export const progressOf = ({ loaded, total }: Progress): number => (total <= 0 ? 1 : Math.min(1, Math.max(0, loaded / total)));

export const formatMb = (bytes: number): string => (Math.max(0, bytes) / MB).toFixed(1).replace('.', ',');

export const retryDelay = (attempt: number, base: number): number => base * 2 ** attempt;

export const missing = (assets: readonly Asset[], cached: ReadonlySet<string>, key: (asset: Asset) => string): Asset[] =>
  assets.filter((asset) => !cached.has(key(asset)));

export const stale = (cached: readonly string[], wanted: ReadonlySet<string>): string[] => cached.filter((url) => !wanted.has(url));
