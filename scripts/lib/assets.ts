import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export type AssetEntry = readonly [path: string, bytes: number, hash: string];

export const UNSHIPPED = [/^licenses\//, /(^|\/)\.gitkeep$/];

const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex').slice(0, 10);

export const assetFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();

export function assetManifest(dir: string, files = assetFiles(dir)): AssetEntry[] {
  return files
    .filter((path) => !UNSHIPPED.some((re) => re.test(path)))
    .map((path) => {
      const data = readFileSync(join(dir, path));
      return [path, data.byteLength, digest(data)] as const;
    });
}

export const assetVersion = (manifest: readonly AssetEntry[]): string =>
  digest(manifest.map(([path, , hash]) => `${path}:${hash}`).join('\n'));
