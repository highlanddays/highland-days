import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { Logger, NodeIO, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, getTextureColorSpace, listTextureSlots, prune, reorder } from '@gltf-transform/functions';
import jpeg from 'jpeg-js';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { PNG } from 'pngjs';
import { GRAPHICS, TIERS } from '../../src/config/graphics.ts';
import { MODEL_PIPELINE } from '../../src/config/models.ts';
import { encodeKtx2 } from '../lib/ktx.ts';
import { levelsFrom, mipChain } from '../textures/mips.ts';
import { MIP_KIND, isPow2Square, modelSizes, outputName, textureKind } from './plan.ts';

const root = join(import.meta.dirname, '..', '..');
const sourceDir = join(root, MODEL_PIPELINE.source);
const outputDir = join(root, MODEL_PIPELINE.output);
const tiers = TIERS.map((t) => GRAPHICS.tiers[t].texture);

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

function decode(texture: Texture): Pixels {
  const image = texture.getImage();
  const mime = texture.getMimeType();
  if (!image) throw new Error(`tekstur ${texture.getName()} kosong`);
  if (mime === 'image/png') {
    const png = PNG.sync.read(Buffer.from(image));
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  if (mime === 'image/jpeg') return jpeg.decode(image, { useTArray: true, formatAsRGBA: true });
  throw new Error(`format tekstur ${mime} belum didukung`);
}

async function toKtx2(texture: Texture, limit: number | null): Promise<void> {
  const { width, height, data } = decode(texture);
  if (!isPow2Square(width, height))
    throw new Error(`tekstur ${texture.getURI()} harus persegi pangkat 2 (${String(width)}×${String(height)})`);
  const kind = textureKind(listTextureSlots(texture), getTextureColorSpace(texture));
  const size = Math.min(width, limit ?? width);
  const levels = levelsFrom(mipChain(data, width, MIP_KIND[kind]), width, size).map((level) => [level]);
  const bytes = await encodeKtx2({ size, levels, srgb: kind === 'color', mode: kind === 'normal' ? 'uastc' : 'etc1s' });
  texture.setImage(bytes).setMimeType('image/ktx2').setURI('');
}

async function largestTexture(file: string, drop: boolean): Promise<number> {
  if (drop) return 0;
  const doc = await io.read(file);
  return Math.max(
    0,
    ...doc
      .getRoot()
      .listTextures()
      .map((t) => decode(t).width),
  );
}

async function build(file: string, drop: boolean, limit: number | null): Promise<Uint8Array> {
  const doc = await io.read(file);
  const textures = doc.getRoot().listTextures();
  for (const texture of textures) {
    if (drop) texture.dispose();
    else await toKtx2(texture, limit);
  }
  if (!drop && textures.length > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dedup(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}

function listModels(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.replaceAll('\\', '/'))
    .sort();
}

const only = process.argv[2];
const written = new Set<string>();
let before = 0;
let after = 0;
for (const rel of listModels(sourceDir).filter((f) => !only || f.includes(only))) {
  const file = join(sourceDir, rel);
  const drop = (MODEL_PIPELINE.dropTextures as readonly string[]).includes(rel.split('/')[0] ?? '');
  const stem = rel.slice(0, -'.glb'.length);
  const sizes = modelSizes(await largestTexture(file, drop), tiers);
  const source = statSync(file).size;
  for (const size of sizes) {
    const bytes = await build(file, drop, size);
    const out = outputName(stem, size);
    mkdirSync(dirname(join(outputDir, out)), { recursive: true });
    writeFileSync(join(outputDir, out), bytes);
    written.add(out);
    before += source;
    after += bytes.length;
    console.log(`${out} ${(source / 1024).toFixed(0)} → ${(bytes.length / 1024).toFixed(0)} kB`);
  }
}
if (!only)
  for (const old of listModels(outputDir).filter((f) => !written.has(f))) {
    rmSync(join(outputDir, old));
    console.log(`dibuang: ${relative(root, join(outputDir, old))}`);
  }
console.log(`total ${(before / 1024).toFixed(0)} → ${(after / 1024).toFixed(0)} kB`);
