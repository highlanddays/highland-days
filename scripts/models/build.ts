import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { Logger, Material, NodeIO, type Document, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions';
import {
  dedup,
  metalRough,
  flatten,
  getTextureColorSpace,
  join as joinMeshes,
  listTextureSlots,
  prune,
  reorder,
  simplify,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GRAPHICS, TIERS } from '../../src/config/graphics.ts';
import { AVATAR_PIPELINE, MODEL_PIPELINE, MODEL_SOURCES, NPC_PIPELINE, textureCapOf } from '../../src/config/models.ts';
import { decodeImage, resize, type Rgba } from '../lib/image.ts';
import { encodeKtx2 } from '../lib/ktx.ts';
import { levelsFrom, mipChain } from '../textures/mips.ts';
import { bakeTiny, dropTransmission, paletteOf, pickNodes, repairMaterials, sloppy, squareSize, triangleCount } from './materials.ts';
import { MIP_KIND, isPow2Square, modelSizes, outputName, textureKind } from './plan.ts';
import { strawberryDocument } from './plants/strawberry.ts';
import { treeDocument } from './trees/document.ts';
import { treeJobs } from './trees/species.ts';
import { addExtras, addHumanoid } from './humanoid.ts';
import { regionMask } from './region-mask.ts';
import type { RegionSpec } from './regions.ts';

const root = join(import.meta.dirname, '..', '..');
const sourceDir = join(root, MODEL_PIPELINE.source);
const outputDir = join(root, MODEL_PIPELINE.output);
const tiers = TIERS.map((t) => GRAPHICS.tiers[t].texture);

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

function decode(texture: Texture): Rgba {
  const image = texture.getImage();
  if (!image) throw new Error(`tekstur ${texture.getName()} kosong`);
  const rgba = decodeImage(image, texture.getMimeType());
  return isPow2Square(rgba.width, rgba.height) ? rgba : resize(rgba, squareSize(rgba.width, rgba.height));
}

async function toKtx2(texture: Texture, limit: number | null, exact = false): Promise<void> {
  const { width, height, data } = decode(texture);
  if (!isPow2Square(width, height))
    throw new Error(`tekstur ${texture.getName() || texture.getURI()} harus persegi pangkat 2 (${String(width)}×${String(height)})`);
  const kind = textureKind(listTextureSlots(texture), getTextureColorSpace(texture));
  const size = Math.min(width, limit ?? width);
  const levels = levelsFrom(mipChain(data, width, MIP_KIND[kind]), width, size).map((level) => [level]);
  const bytes = await encodeKtx2({ size, levels, srgb: kind === 'color', mode: kind === 'normal' || exact ? 'uastc' : 'etc1s' });
  texture.setImage(bytes).setMimeType('image/ktx2').setURI('');
}

interface Job {
  stem: string;
  simplify: number | undefined;
  triangles: number | undefined;
  source: number;
  load: () => Promise<Document>;
}

async function build(job: Job, limit: number | null): Promise<Uint8Array> {
  const doc = await job.load();
  const keep = (MODEL_PIPELINE.nodes as Partial<Record<string, RegExp>>)[job.stem];
  if (keep) {
    await pickNodes(doc, keep);
    await doc.transform(prune({ keepAttributes: true }));
  }
  if (
    doc
      .getRoot()
      .listExtensionsUsed()
      .some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')
  ) {
    await doc.transform(metalRough());
    for (const e of doc.getRoot().listExtensionsUsed())
      if (['KHR_materials_specular', 'KHR_materials_ior'].includes(e.extensionName)) e.dispose();
  }
  repairMaterials(doc);
  dropTransmission(doc);
  const bare = MODEL_PIPELINE.bare[job.stem] ?? {};
  for (const m of doc.getRoot().listMaterials()) {
    const slots = bare[m.getName()] ?? [];
    if (slots.includes('color')) m.setBaseColorTexture(null);
    if (slots.includes('normal')) m.setNormalTexture(null);
    if (slots.includes('surface'))
      m.setMetallicRoughnessTexture(null)
        .setOcclusionTexture(null)
        .setRoughnessFactor(MODEL_PIPELINE.bareSurface.roughness)
        .setMetallicFactor(MODEL_PIPELINE.bareSurface.metalness);
  }
  if (MODEL_PIPELINE.join.some((p) => job.stem.startsWith(p)))
    await doc.transform(flatten(), joinMeshes({ keepNamed: false }), prune({ keepAttributes: true }));
  if (job.simplify !== undefined)
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: job.simplify, error: MODEL_PIPELINE.simplifyError }));
  if (job.triangles !== undefined) {
    await doc.transform(weld());
    const ratio = Math.min(1, job.triangles / triangleCount(doc));
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: MODEL_PIPELINE.triangleError }));
    const left = triangleCount(doc);
    if (left > job.triangles * MODEL_PIPELINE.sloppyAbove) sloppy(doc, job.triangles / left);
  }
  const original = new Set(doc.getRoot().listTextures());
  if (MODEL_PIPELINE.palette.prefixes.some((p) => job.stem.startsWith(p))) {
    bakeTiny(doc, MODEL_PIPELINE.tinyTriangles);
    await paletteOf(doc);
    await doc.transform(prune({ keepAttributes: true }));
  }
  const textures = doc.getRoot().listTextures();
  const caps = MODEL_PIPELINE.materialCap[job.stem] ?? {};
  for (const texture of textures) {
    const owners = texture
      .listParents()
      .filter((p): p is Material => p instanceof Material)
      .map((m) => caps[m.getName()] ?? Infinity);
    const cap = Math.min(limit ?? Infinity, ...owners);
    await toKtx2(texture, Number.isFinite(cap) ? cap : null, !original.has(texture));
  }
  if (textures.length > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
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
    simplify: (MODEL_PIPELINE.simplify as Partial<Record<string, number>>)[stem],
    triangles: (MODEL_PIPELINE.triangles as Partial<Record<string, number>>)[stem],
    source: statSync(join(sourceDir, rel)).size,
    load: () => io.read(join(sourceDir, rel)),
  };
});

const generatedJobs: Job[] = treeJobs(MODEL_PIPELINE.generated.dir, MODEL_PIPELINE.generated.kinds).map(({ stem, name, kind }) => ({
  stem,
  simplify: undefined,
  triangles: undefined,
  source: 0,
  load: () => treeDocument(name, kind),
}));

const PLANTS: Readonly<Record<string, (name: string) => Promise<Document>>> = { strawberry: strawberryDocument };

const plantJobs: Job[] = MODEL_PIPELINE.plants.kinds.map((name) => {
  const make = PLANTS[name];
  if (!make) throw new Error(`tanaman ${name} belum punya pembangkit di PLANTS`);
  return { stem: `${MODEL_PIPELINE.plants.dir}/${name}`, simplify: undefined, triangles: undefined, source: 0, load: () => make(name) };
});

const only = process.argv[2];
const written = new Set<string>();
let before = 0;
let after = 0;
for (const job of [...sourceJobs, ...generatedJobs, ...plantJobs].filter((j) => !only || j.stem.includes(only))) {
  const largest = Math.max(
    0,
    ...(await job.load())
      .getRoot()
      .listTextures()
      .map((t) => decode(t).width),
  );
  const cap = textureCapOf(job.stem);
  for (const size of modelSizes(cap === null ? largest : Math.min(largest, cap), tiers)) {
    const bytes = await build(job, size ?? cap);
    const out = outputName(job.stem, size);
    mkdirSync(dirname(join(outputDir, out)), { recursive: true });
    writeFileSync(join(outputDir, out), bytes);
    written.add(out);
    before += job.source;
    after += bytes.length;
    console.log(`${out} ${(job.source / 1024).toFixed(0)} → ${(bytes.length / 1024).toFixed(0)} kB`);
  }
}
const avatarDir = join(root, AVATAR_PIPELINE.source);
const avatarSpec = (file: string): { regions?: RegionSpec; face?: Record<string, unknown> } =>
  JSON.parse(readFileSync(join(root, AVATAR_PIPELINE.specs, `${file.replace(MODEL_FILE, '').replace(/^base-/, '')}.json`), 'utf8')) as {
    regions?: RegionSpec;
    face?: Record<string, unknown>;
  };
const avatars = existsSync(avatarDir) ? readdirSync(avatarDir).filter((f) => MODEL_FILE.test(f)) : [];
for (const file of avatars.filter((f) => !only || f.includes(only))) {
  const stem = `${AVATAR_PIPELINE.output}/${file.replace(MODEL_FILE, '')}`;
  const spec = avatarSpec(file);
  const mask = spec.regions ? regionMask(await io.read(join(avatarDir, file)), spec.regions) : null;
  if (mask) {
    const maskOut = `${stem}-regions.png`;
    writeFileSync(join(outputDir, maskOut), mask.png);
    written.add(maskOut);
    console.log(`${maskOut} ${(mask.png.length / 1024).toFixed(0)} kB`);
  }
  const cap = file.startsWith(NPC_PIPELINE.prefix) ? NPC_PIPELINE.cap : AVATAR_PIPELINE.cap;
  for (const size of modelSizes(cap, tiers)) {
    const job: Job = {
      stem,
      simplify: undefined,
      triangles: AVATAR_PIPELINE.triangles[size ?? cap],
      source: statSync(join(avatarDir, file)).size,
      load: () => io.read(join(avatarDir, file)),
    };
    const bytes = addExtras(addHumanoid(await build(job, size ?? cap), AVATAR_PIPELINE.meta, AVATAR_PIPELINE.bones), {
      ...(mask ? { regions: { regions: mask.regions, luma: mask.luma } } : {}),
      ...(spec.face ? { face: spec.face } : {}),
    });
    const out = outputName(stem, size);
    mkdirSync(dirname(join(outputDir, out)), { recursive: true });
    writeFileSync(join(outputDir, out), bytes);
    written.add(out);
    before += job.source;
    after += bytes.length;
    console.log(`${out} ${(job.source / 1024).toFixed(0)} → ${(bytes.length / 1024).toFixed(0)} kB`);
  }
}
const fetchedElsewhere = (out: string): boolean => {
  if (out.startsWith(`${AVATAR_PIPELINE.output}/`)) return avatars.length === 0;
  const stem = out.replace(/(-\d+)?\.glb$/, '');
  return stem in MODEL_SOURCES && !existsSync(join(sourceDir, `${stem}.glb`));
};
if (!only)
  for (const old of listModels(outputDir).filter((f) => !written.has(f) && !fetchedElsewhere(f))) {
    rmSync(join(outputDir, old));
    console.log(`dibuang: ${relative(root, join(outputDir, old))}`);
  }
console.log(`total ${(before / 1024).toFixed(0)} → ${(after / 1024).toFixed(0)} kB`);
