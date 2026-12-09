import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { assetFiles, assetManifest, assetVersion } from '../scripts/lib/assets.ts';

const dirs: string[] = [];

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function fixture(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'assets-'));
  dirs.push(dir);
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
}

describe('manifest aset', () => {
  it('berisi path bergaris miring, ukuran & hash; lisensi & .gitkeep tidak ikut', () => {
    const dir = fixture({ 'models/a.glb': 'abc', 'licenses/x.txt': 'l', 'sprites/.gitkeep': '', 'b.json': '{}' });
    expect(assetFiles(dir)).toEqual(['b.json', 'licenses/x.txt', 'models/a.glb', 'sprites/.gitkeep']);
    const manifest = assetManifest(dir);
    expect(manifest.map(([path, bytes]) => [path, bytes])).toEqual([
      ['b.json', 2],
      ['models/a.glb', 3],
    ]);
    expect(manifest.every(([, , hash]) => /^[0-9a-f]{10}$/.test(hash))).toBe(true);
  });

  it('versi berubah hanya kalau isi atau nama berubah', () => {
    const a = assetVersion(assetManifest(fixture({ 'a.png': '1', 'licenses/l.txt': 'x' })));
    expect(assetVersion(assetManifest(fixture({ 'a.png': '1', 'licenses/l.txt': 'y' })))).toBe(a);
    expect(assetVersion(assetManifest(fixture({ 'a.png': '2' })))).not.toBe(a);
    expect(assetVersion(assetManifest(fixture({ 'b.png': '1' })))).not.toBe(a);
  });
});
