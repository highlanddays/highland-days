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

const SIZED = /^(.*)-(\d+)\.(ktx2|glb)$/;

function sized(path: string): { key: string; size: number } | null {
  const m = SIZED.exec(path);
  return m?.[1] && m[2] && m[3] ? { key: `${m[1]}.${m[3]}`, size: Number(m[2]) } : null;
}

export function sizedChoice(paths: readonly string[], limit: number): Map<string, number> {
  const sizes = new Map<string, number[]>();
  for (const path of paths) {
    const s = sized(path);
    if (s) sizes.set(s.key, [...(sizes.get(s.key) ?? []), s.size]);
  }
  const out = new Map<string, number>();
  for (const [base, list] of sizes) {
    const fit = list.filter((s) => s <= limit);
    out.set(base, fit.length > 0 ? Math.max(...fit) : Math.min(...list));
  }
  return out;
}

export function forTextureSize(manifest: readonly Asset[], limit: number): Asset[] {
  const chosen = sizedChoice(
    manifest.map(([path]) => path),
    limit,
  );
  return manifest.filter(([path]) => {
    const s = sized(path);
    return !s || chosen.get(s.key) === s.size;
  });
}

export function planDownload(
  manifest: readonly Asset[],
  format: string,
  formats: readonly string[],
  later: readonly RegExp[],
  textureLimit = Infinity,
): DownloadPlan {
  const used = forTextureSize(manifest, textureLimit).filter(
    ([path]) => !path.startsWith('audio/') || !formats.includes(extension(path)) || extension(path) === format,
  );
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
