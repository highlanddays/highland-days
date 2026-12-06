import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { Logger, NodeIO, type Document, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, getTextureColorSpace, listTextureSlots, prune, reorder, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GRAPHICS, TIERS } from '../../src/config/graphics.ts';
import { MODEL_PIPELINE } from '../../src/config/models.ts';
import { decodeImage } from '../lib/image.ts';
import { encodeKtx2 } from '../lib/ktx.ts';
import { levelsFrom, mipChain } from '../textures/mips.ts';
import { MIP_KIND, isPow2Square, modelSizes, outputName, textureKind } from './plan.ts';
import { treeDocument } from './trees/document.ts';
import { treeJobs } from './trees/species.ts';

const root = join(import.meta.dirname, '..', '..');
const sourceDir = join(root, MODEL_PIPELINE.source);
const outputDir = join(root, MODEL_PIPELINE.output);
const tiers = TIERS.map((t) => GRAPHICS.tiers[t].texture);

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

function decode(texture: Texture) {
  const image = texture.getImage();
  if (!image) throw new Error(`tekstur ${texture.getName()} kosong`);
  return decodeImage(image, texture.getMimeType());
}

async function toKtx2(texture: Texture, limit: number | null): Promise<void> {
  const { width, height, data } = decode(texture);
  if (!isPow2Square(width, height))
    throw new Error(`tekstur ${texture.getName() || texture.getURI()} harus persegi pangkat 2 (${String(width)}×${String(height)})`);
  const kind = textureKind(listTextureSlots(texture), getTextureColorSpace(texture));
  const size = Math.min(width, limit ?? width);
  const levels = levelsFrom(mipChain(data, width, MIP_KIND[kind]), width, size).map((level) => [level]);
  const bytes = await encodeKtx2({ size, levels, srgb: kind === 'color', mode: kind === 'normal' ? 'uastc' : 'etc1s' });
  texture.setImage(bytes).setMimeType('image/ktx2').setURI('');
}

interface Job {
  stem: string;
  drop: boolean;
  simplify: number | undefined;
  source: number;
  load: () => Promise<Document>;
}

async function build(job: Job, limit: number | null): Promise<Uint8Array> {
  const doc = await job.load();
  const textures = doc.getRoot().listTextures();
  for (const texture of textures) {
    if (job.drop) texture.dispose();
    else await toKtx2(texture, limit);
  }
  if (!job.drop && textures.length > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
  if (job.simplify !== undefined)
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: job.simplify, error: MODEL_PIPELINE.simplifyError }));
  await doc.transform(dedup(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}

const MODEL_FILE = /\.(glb|gltf)$/;

function listModels(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => MODEL_FILE.test(f))
    .sort();
}

const sourceJobs: Job[] = listModels(sourceDir).map((rel) => {
  const stem = rel.replace(MODEL_FILE, '');
  return {
    stem,
    drop: (MODEL_PIPELINE.dropTextures as readonly string[]).includes(rel.split('/')[0] ?? ''),
    simplify: (MODEL_PIPELINE.simplify as Partial<Record<string, number>>)[stem],
    source: statSync(join(sourceDir, rel)).size,
    load: () => io.read(join(sourceDir, rel)),
  };
});

const generatedJobs: Job[] = treeJobs(MODEL_PIPELINE.generated.dir, MODEL_PIPELINE.generated.kinds).map(
  ({ stem, name, kind, variant }) => ({
    stem,
    drop: false,
    simplify: undefined,
    source: 0,
    load: () => treeDocument(name, kind, variant),
  }),
);

const only = process.argv[2];
const written = new Set<string>();
let before = 0;
let after = 0;
for (const job of [...sourceJobs, ...generatedJobs].filter((j) => !only || j.stem.includes(only))) {
  const largest = job.drop
    ? 0
    : Math.max(
        0,
        ...(await job.load())
          .getRoot()
          .listTextures()
          .map((t) => decode(t).width),
      );
  for (const size of modelSizes(largest, tiers)) {
    const bytes = await build(job, size);
    const out = outputName(job.stem, size);
    mkdirSync(dirname(join(outputDir, out)), { recursive: true });
    writeFileSync(join(outputDir, out), bytes);
    written.add(out);
    before += job.source;
    after += bytes.length;
    console.log(`${out} ${(job.source / 1024).toFixed(0)} → ${(bytes.length / 1024).toFixed(0)} kB`);
  }
}
if (!only)
  for (const old of listModels(outputDir).filter((f) => !written.has(f))) {
    rmSync(join(outputDir, old));
    console.log(`dibuang: ${relative(root, join(outputDir, old))}`);
  }
console.log(`total ${(before / 1024).toFixed(0)} → ${(after / 1024).toFixed(0)} kB`);
