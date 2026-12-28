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
import { AVATAR_PIPELINE, MODEL_PIPELINE, MODEL_SOURCES, NPC_PIPELINE, npcModelOf } from '../src/config/models';
import { readFaceMarks } from '../src/entities/player/face';
import { npcDefs } from '../src/systems/npc/content';
import { REQUIRED_BONES, extrasOf, humanBones } from '../scripts/models/humanoid';
import { readRegionInfo } from '../src/entities/player/regions';
import { AVATAR_REGIONS } from '../src/entities/player/appearance';
import { PNG } from 'pngjs';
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
const allOutputs = models(OUTPUT, /\.glb$/);
const isAvatar = (out: string) => out.startsWith(`${AVATAR_PIPELINE.output}/`);
const outputs = allOutputs.filter((o) => !isAvatar(o));
const avatars = allOutputs.filter((o) => isAvatar(o) && !o.startsWith(`${AVATAR_PIPELINE.output}/${NPC_PIPELINE.prefix}`));
const npcModels = allOutputs.filter((o) => o.startsWith(`${AVATAR_PIPELINE.output}/${NPC_PIPELINE.prefix}`));
const generated = [
  ...treeJobs(MODEL_PIPELINE.generated.dir, MODEL_PIPELINE.generated.kinds).map((j) => j.stem),
  ...MODEL_PIPELINE.plants.kinds.map((kind) => `${MODEL_PIPELINE.plants.dir}/${kind}`),
];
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
    if (generated.includes(stemOf(out))) expect(info.attributes).toEqual(expect.arrayContaining(['COLOR_0', 'TEXCOORD_0', SWAY_ATTRIBUTE]));
  });

  it('karakter maskot: cowok & cewek per ukuran tingkat (P1B-08a1)', () => {
    expect(avatars).toEqual([
      'avatars/base-female-1024.glb',
      'avatars/base-female-512.glb',
      'avatars/base-male-1024.glb',
      'avatars/base-male-512.glb',
    ]);
  });

  it.each(avatars)('%s: VRM 1.0 bertulang lengkap, kredit CC BY, tekstur KTX2, ≤ 2,5 MB', (out) => {
    const bytes = readFileSync(join(OUTPUT, out));
    expect(bytes.length).toBeLessThan(2.5 * MB);
    const info = glbInfo(bytes);
    expect(info.extensionsUsed).toContain('VRMC_vrm');
    expect(info.extensionsRequired).toEqual(expect.arrayContaining(['EXT_meshopt_compression', 'KHR_texture_basisu']));
    expect(info.images.every((i) => i.mimeType === 'image/ktx2')).toBe(true);
    expect(info.attributes).toEqual(expect.arrayContaining(['TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']));
    const bones = humanBones(bytes);
    expect(Object.keys(bones).sort()).toEqual([...AVATAR_PIPELINE.bones].sort());
    for (const bone of REQUIRED_BONES) expect(info.nodes[bones[bone] ?? -1], bone).toBe(bone);
    const regions = readRegionInfo(extrasOf(bytes));
    expect([...(regions?.regions ?? [])].sort()).toEqual([...AVATAR_REGIONS].sort());
    expect(regions?.luma.every((l) => l > 0)).toBe(true);
  });

  it.each(['female', 'male'])('peta bagian base-%s: PNG kecil, id bagian kelipatan 16, semua bagian terpakai (P1B-08b4)', (body) => {
    const file = join(OUTPUT, AVATAR_PIPELINE.output, `base-${body}-regions.png`);
    expect(statSync(file).size).toBeLessThan(120 * 1024);
    const png = PNG.sync.read(readFileSync(file));
    const ids = new Set<number>();
    for (let i = 0; i < png.data.length; i += 4) ids.add(png.data[i] ?? 0);
    expect([...ids].every((v) => v % 16 === 0 && v / 16 <= AVATAR_REGIONS.length)).toBe(true);
    expect(ids.size).toBe(AVATAR_REGIONS.length + 1);
  });

  it('warga bermodel sendiri: model sesuai id, file ada, tinggi diisi (P1B-08d3c1)', () => {
    const placed = npcDefs().filter((d) => d.model);
    expect(placed.length).toBeGreaterThan(0);
    for (const def of placed) {
      expect(def.model, def.id).toBe(npcModelOf(def.id));
      expect(def.height, def.id).toBeDefined();
      expect(npcModels, def.id).toContain(`${AVATAR_PIPELINE.output}/${def.model ?? ''}.glb`);
    }
  });

  it.each(npcModels)('%s: VRM bertulang lengkap, tanda wajah, tanpa peta bagian, ≤ 1 MB (P1B-08d3c1)', (out) => {
    const bytes = readFileSync(join(OUTPUT, out));
    expect(bytes.length).toBeLessThan(MB);
    const info = glbInfo(bytes);
    expect(info.extensionsUsed).toContain('VRMC_vrm');
    expect(info.images.every((i) => i.mimeType === 'image/ktx2')).toBe(true);
    expect(Object.keys(humanBones(bytes)).sort()).toEqual([...AVATAR_PIPELINE.bones].sort());
    const marks = readFaceMarks(extrasOf(bytes));
    expect(marks).not.toBeNull();
    if (!marks) return;
    expect(marks.eyes[0]).toBeLessThan(0);
    expect(marks.eyes[2]).toBeGreaterThan(0);
    expect(marks.mouth[1]).toBeLessThan(marks.eyes[1]);
    expect(readRegionInfo(extrasOf(bytes))).toBeNull();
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
    expect(size(OUTPUT, converted)).toBeLessThan(size(SOURCE, local) * 0.8);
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
