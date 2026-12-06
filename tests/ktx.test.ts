import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gpuBytes, ktx2Info } from '../scripts/lib/ktx2info';
import { downsample, levelsFrom, mipChain, packOrm, renormalize, sizesFor } from '../scripts/textures/mips';
import { GRAPHICS, TIERS } from '../src/config/graphics';
import { GROUND, GROUND_LAYERS } from '../src/config/ground';
import { SURFACES, SURFACE_NAMES } from '../src/config/surfaces';
import { TEXTURE_BUDGET, TEXTURE_MAPS, textureFile, type TextureMap } from '../src/config/textures';
import { sizedChoice } from '../src/systems/download/logic';

const ASSETS = join(import.meta.dirname, '..', 'public', 'assets');
const MB = 1024 * 1024;
const paths = __ASSET_MANIFEST__.map(([path]) => path);
const STRIPS = [
  { files: GROUND.files, layers: GROUND_LAYERS.length, source: GROUND.size },
  { files: SURFACES.files, layers: SURFACE_NAMES.length, source: SURFACES.size },
];
const MODEL: Record<TextureMap, 'etc1s' | 'uastc'> = { albedo: 'etc1s', orm: 'etc1s', normal: 'uastc' };
const COLOR_CHANNELS: Record<'etc1s' | 'uastc' | 'other', number[]> = { etc1s: [0], uastc: [0, 3], other: [] };

describe('mipmap & ORM (pipeline tekstur)', () => {
  it('downsample = rata-rata kotak 2×2 per kanal', () => {
    const src = new Uint8Array([0, 0, 0, 255, 100, 0, 0, 255, 0, 200, 0, 255, 100, 200, 40, 255]);
    expect([...downsample(src, 2)]).toEqual([50, 100, 10, 255]);
  });

  it('rantai mipmap sampai 1×1; normal map dinormalkan ulang tiap level', () => {
    const size = 8;
    const src = new Uint8Array(size * size * 4).map((_, i) => (i % 4 === 0 ? (i % 8 ? 255 : 0) : 128));
    const chain = mipChain(src, size, 'normal');
    expect(chain.map((c) => c.length / 4)).toEqual([64, 16, 4, 1]);
    const [x = 0, y = 0, z = 0] = renormalize(new Uint8Array([128, 128, 128, 255]));
    expect(Math.hypot(x / 127.5 - 1, y / 127.5 - 1, z / 127.5 - 1)).toBeCloseTo(1, 1);
  });

  it('ORM: AO di R, kekasaran di G, logam di B', () => {
    expect([...packOrm(new Float32Array([0, 1]), 1, 0)]).toEqual([255, 0, 0, 255, 255, 255, 0, 255]);
  });

  it('ukuran per tingkat dibatasi ukuran sumber; level diambil dari rantai sumber', () => {
    expect(sizesFor(1024, [512, 1024, 2048])).toEqual([512, 1024]);
    expect(
      levelsFrom(
        ['a', 'b', 'c'].map((s) => new Uint8Array([s.length])),
        4,
        2,
      ),
    ).toHaveLength(2);
  });
});

describe('header KTX2', () => {
  it('menolak file bukan KTX2', () => {
    expect(() => ktx2Info(new Uint8Array(100))).toThrow();
  });

  it('memori GPU: blok 4×4, semua level & lapis', () => {
    const info = {
      width: 8,
      height: 8,
      layers: 2,
      faces: 1,
      levels: 4,
      supercompression: 0,
      model: 'etc1s' as const,
      srgb: true,
      channel: 0,
    };
    expect(gpuBytes(info, 1)).toBe((64 + 16 + 16 + 16) * 2);
  });
});

describe('tekstur KTX2 terpasang', () => {
  for (const { files, layers, source } of STRIPS)
    for (const kind of TEXTURE_MAPS)
      for (const size of sizesFor(
        source,
        TIERS.map((t) => GRAPHICS.tiers[t].texture),
      ))
        it(`${textureFile(files[kind], size)}: ${String(layers)} lapis, mipmap lengkap, format benar`, () => {
          const info = ktx2Info(readFileSync(join(ASSETS, textureFile(files[kind], size))));
          expect(info).toMatchObject({ width: size, height: size, layers, faces: 1, levels: Math.log2(size) + 1, model: MODEL[kind] });
          expect(info.srgb).toBe(kind === 'albedo');
          expect(info.supercompression).toBe(kind === 'normal' ? 2 : 1);
          expect(COLOR_CHANNELS[info.model]).toContain(info.channel);
        });

  it.each(TIERS)('memori tekstur GPU tingkat %s di bawah anggaran ADR-039 (terkompresi, BC7/ASTC terburuk 1 B/px)', (tier) => {
    const chosen = sizedChoice(paths, GRAPHICS.tiers[tier].texture);
    let compressed = 0;
    for (const { files } of STRIPS)
      for (const kind of TEXTURE_MAPS) {
        const size = chosen.get(`${files[kind]}.ktx2`);
        expect(size).toBeDefined();
        const info = ktx2Info(readFileSync(join(ASSETS, textureFile(files[kind], size ?? 0))));
        compressed += gpuBytes(info, TEXTURE_BUDGET.bytesPerPixel[MODEL[kind]]);
      }
    expect(compressed / MB).toBeLessThanOrEqual(TEXTURE_BUDGET.gpuMb[tier]);
  });

  it('transcoder Basis sama persis dengan bawaan three (tidak basi setelah upgrade)', () => {
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm'])
      expect(
        readFileSync(join(ASSETS, 'libs', 'basis', file)).equals(readFileSync(join('node_modules/three/examples/jsm/libs/basis', file))),
      ).toBe(true);
  });
});
