export const ASSET_VERSION = __ASSET_VERSION__;

const HASHES = new Map<string, string>(__ASSET_MANIFEST__.map(([path, , hash]) => [path, hash]));

export const assetHash = (path: string): string => HASHES.get(path) ?? ASSET_VERSION;

export const assetUrl = (path: string, version = assetHash(path)): string => `${import.meta.env.BASE_URL}assets/${path}?v=${version}`;

export function versioned(url: URL, version = ASSET_VERSION): URL {
  const out = new URL(url);
  out.searchParams.set('v', version);
  return out;
}
