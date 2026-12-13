import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { glbInfo } from '../scripts/lib/glb';
import { gpuBytes, ktx2Info } from '../scripts/lib/ktx2info';
import { isPow2Square, modelSizes, outputName, textureKind } from '../scripts/models/plan';
import { SWAY_ATTRIBUTE } from '../scripts/models/trees/document';
import { treeJobs } from '../scripts/models/trees/species';
import { PROP_ASSETS } from '../src/config/world';
import { assetFile, assetNode } from '../src/world/props/logic';
import { GRAPHICS, TIERS } from '../src/config/graphics';
import { MODEL_PIPELINE, MODEL_SOURCES } from '../src/config/models';
import { TEXTURE_BUDGET } from '../src/config/textures';
import { forTextureSize } from '../src/systems/download/logic';

const ROOT = join(import.meta.dirname, '..');
const SOURCE = join(ROOT, MODEL_PIPELINE.source);
const OUTPUT = join(ROOT, MODEL_PIPELINE.output);
const TIER_SIZES = TIERS.map((t) => GRAPHICS.tiers[t].texture);
const MB = 1024 * 1024;

const models = (dir: string, pattern: RegExp): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => pattern.test(f))
    .map((f) => f.replaceAll('\\', '/'))
    .sort();

const SOURCE_FILE = /\.(glb|gltf)$/;
const sources = models(SOURCE, SOURCE_FILE);
const outputs = models(OUTPUT, /\.glb$/);
const generated = treeJobs(MODEL_PIPELINE.generated.dir, MODEL_PIPELINE.generated.kinds).map((j) => j.stem);
const stemOf = (out: string) => out.replace(/(-\d+)?\.glb$/, '');
const fetched = Object.keys(MODEL_SOURCES);
const local = sources.filter((s) => !fetched.includes(s.replace(SOURCE_FILE, '')));

describe('rencana pipeline model', () => {
  it('jenis tekstur dari slot glTF: normal → UASTC, warna sRGB → ETC1S sRGB, sisanya data linear', () => {
    expect(textureKind(['normalTexture'], null)).toBe('normal');
    expect(textureKind(['baseColorTexture'], 'srgb')).toBe('color');
    expect(textureKind(['metallicRoughnessTexture', 'occlusionTexture'], null)).toBe('data');
  });

  it('model bertekstur besar dipecah per ukuran tingkat; tekstur kecil/tanpa tekstur = satu file', () => {
    expect(modelSizes(0, TIER_SIZES)).toEqual([null]);
    expect(modelSizes(256, [512, 1024, 2048])).toEqual([null]);
    expect(modelSizes(1024, [512, 1024, 2048])).toEqual([512, 1024]);
    expect(outputName('nature/tree', null)).toBe('nature/tree.glb');
    expect(outputName('nature/tree', 512)).toBe('nature/tree-512.glb');
  });

  it('tekstur wajib persegi pangkat 2 (rantai mipmap & blok KTX2)', () => {
    expect(isPow2Square(512, 512)).toBe(true);
    expect(isPow2Square(512, 256)).toBe(false);
    expect(isPow2Square(300, 300)).toBe(false);
  });
});

describe('model hasil npm run assets', () => {
  it('setiap model sumber punya hasil, dan tidak ada hasil tanpa sumber', () => {
    expect(sources.length).toBeGreaterThan(0);
    expect([...new Set(outputs.map(stemOf))]).toEqual(
      [...new Set([...sources.map((s) => s.replace(SOURCE_FILE, '')), ...fetched, ...generated])].sort(),
    );
  });

  it.each(outputs)('%s: meshopt, tekstur hanya KTX2 tertanam', (out) => {
    const info = glbInfo(readFileSync(join(OUTPUT, out)));
    expect(info.extensionsRequired).toContain('EXT_meshopt_compression');
    for (const image of info.images) {
      expect(image.mimeType).toBe('image/ktx2');
      expect(image.uri).toBeUndefined();
      expect(image.bytes && ktx2Info(image.bytes).levels).toBeGreaterThan(1);
    }
    if (info.images.length > 0) expect(info.extensionsRequired).toContain('KHR_texture_basisu');
    if (out.startsWith('characters/')) expect(info.images).toHaveLength(0);
    if (out.startsWith('characters/')) expect(info.animations).toBeGreaterThan(0);
    if (out.startsWith('characters/')) expect(info.attributes).toEqual(expect.arrayContaining(['TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']));
    if (generated.includes(stemOf(out))) expect(info.attributes).toEqual(expect.arrayContaining(['COLOR_0', 'TEXCOORD_0', SWAY_ATTRIBUTE]));
  });

  it('setiap rujukan varian di PROP_ASSETS (file#bagian) ada di semua ukuran file-nya', () => {
    for (const ref of Object.values(PROP_ASSETS).flat()) {
      const part = assetNode(ref);
      if (part === undefined) continue;
      const files = outputs.filter((o) => stemOf(o) === assetFile(ref));
      expect(files.length, ref).toBeGreaterThan(0);
      for (const out of files) expect(glbInfo(readFileSync(join(OUTPUT, out))).nodes, out).toContain(part);
    }
  });

  it('pohon ber-LOD membawa node _lod1 & _lod2 untuk tiap varian, semak & pisang tidak', () => {
    for (const ref of [...PROP_ASSETS.tree, ...PROP_ASSETS.pine, ...PROP_ASSETS.bamboo]) {
      const part = assetNode(ref);
      if (part === undefined || !assetFile(ref).startsWith('trees/')) continue;
      for (const out of outputs.filter((o) => stemOf(o) === assetFile(ref)))
        expect(glbInfo(readFileSync(join(OUTPUT, out))).nodes, out).toEqual(expect.arrayContaining([`${part}_lod1`, `${part}_lod2`]));
    }
    for (const out of outputs.filter((o) => o.startsWith('trees/shrub') || o.startsWith('trees/banana')))
      expect(glbInfo(readFileSync(join(OUTPUT, out))).nodes.some((n) => n.includes('_lod'))).toBe(false);
  });

  it('total model lebih kecil dari sumbernya', () => {
    const size = (dir: string, files: string[]) => files.reduce((s, f) => s + statSync(join(dir, f)).size, 0);
    const converted = outputs.filter((o) => !generated.includes(stemOf(o)) && !fetched.includes(stemOf(o)));
    expect(size(OUTPUT, converted)).toBeLessThan(size(SOURCE, local) * 0.6);
  });

  it.each(TIERS)('tekstur model tingkat %s: satu ukuran per model & memori GPU muat anggaran', (tier) => {
    const chosen = forTextureSize(
      __ASSET_MANIFEST__.filter(([p]) => p.startsWith('models/') && p.endsWith('.glb')),
      GRAPHICS.tiers[tier].texture,
    );
    expect(new Set(chosen.map(([p]) => stemOf(p))).size).toBe(chosen.length);
    let gpu = 0;
    for (const [path] of chosen)
      for (const image of glbInfo(readFileSync(join(ROOT, 'public', 'assets', path))).images)
        if (image.bytes) gpu += gpuBytes(ktx2Info(image.bytes), TEXTURE_BUDGET.bytesPerPixel.uastc);
    expect(gpu / MB).toBeLessThanOrEqual(TEXTURE_BUDGET.gpuMb[tier]);
  });
});
