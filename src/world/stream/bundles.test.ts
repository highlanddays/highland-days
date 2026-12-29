import { describe, expect, it } from 'vitest';
import { encodeBundle } from '../vector/pack';
import { bundleFile, bundleOf } from '../vector/stream';
import { ChunkBundles } from './bundles';

const packOf = (file: string): Uint8Array => {
  const [bx = 0, bz = 0] = (/pack-(\d+)-(\d+)\.bin$/.exec(file) ?? []).slice(1).map(Number);
  const entries = [];
  for (let cz = bz * 4; cz < bz * 4 + 4; cz++)
    for (let cx = bx * 4; cx < bx * 4 + 4; cx++) entries.push({ cx, cz, data: new Uint8Array([cx, cz]) });
  return encodeBundle(entries);
};

describe('paket chunk di browser (P1B-37b2b2a)', () => {
  it('satu paket diunduh sekali untuk 16 chunk di dalamnya', async () => {
    const asked: string[] = [];
    const bundles = new ChunkBundles((file) => {
      asked.push(file);
      return Promise.resolve(packOf(file));
    });
    const all = await Promise.all([0, 1, 2, 3].flatMap((cz) => [4, 5, 6, 7].map((cx) => bundles.chunk('kota', cx, cz))));
    expect(all.map((d) => [...d])).toContainEqual([6, 2]);
    expect(asked).toEqual([bundleFile('kota', 1, 0)]);
  });

  it('paket lama dilepas bila lebih dari batas, lalu diunduh lagi saat perlu', async () => {
    const asked: string[] = [];
    const bundles = new ChunkBundles((file) => {
      asked.push(file);
      return Promise.resolve(packOf(file));
    }, 2);
    for (const [cx, cz] of [
      [0, 0],
      [4, 0],
      [8, 0],
      [0, 1],
    ] as const)
      await bundles.chunk('kota', cx, cz);
    expect(bundles.files()).toEqual([bundleFile('kota', 2, 0), bundleFile('kota', 0, 0)]);
    expect(asked).toHaveLength(4);
    expect(bundleOf(8, 0)).toEqual({ bx: 2, bz: 0 });
  });

  it('unduhan gagal tidak disimpan: permintaan berikutnya mencoba lagi', async () => {
    let fail = true;
    const bundles = new ChunkBundles((file) => (fail ? Promise.reject(new Error('putus')) : Promise.resolve(packOf(file))));
    await expect(bundles.chunk('kota', 1, 1)).rejects.toThrow('putus');
    fail = false;
    expect([...(await bundles.chunk('kota', 1, 1))]).toEqual([1, 1]);
  });

  it('chunk yang tidak ada di paket ditolak dengan pesan jelas', async () => {
    const bundles = new ChunkBundles(() => Promise.resolve(encodeBundle([{ cx: 0, cz: 0, data: new Uint8Array([1]) }])));
    await expect(bundles.chunk('kota', 1, 0)).rejects.toThrow('tidak ada');
  });
});
