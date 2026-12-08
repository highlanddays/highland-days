import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { GRAPHICS, TIERS } from '../../src/config/graphics.ts';
import { GROUND, GROUND_LAYERS } from '../../src/config/ground.ts';
import { SURFACES, SURFACE_NAMES } from '../../src/config/surfaces.ts';
import { FLOWERS } from '../../src/config/world.ts';
import { ambientCg, polyHavenTexture } from '../models/sources.ts';
import { isPhoto, photoLayer, type PhotoSpec } from './photo.ts';
import { FLOWER_ENTRIES } from './flower-entries.ts';
import { flowerAtlas } from './flowers.ts';
import { TEXTURE_MAPS, textureFile, type TextureSet } from '../../src/config/textures.ts';
import { writePng } from '../lib/image.ts';
import { encodeKtx2 } from '../lib/ktx.ts';
import { levelsFrom, mipChain, packOrm, sizesFor, type MapKind } from './mips.ts';
import { GROUND_PAINTERS, normalFromHeight, paintWith, type PainterSpec } from './paint.ts';
import { GROUND_PHOTOS, SURFACE_PAINTERS, SURFACE_PHOTOS } from './surfaces.ts';

const root = join(import.meta.dirname, '..', '..', 'public', 'assets');
const NORMAL_REFERENCE = 512;

interface Strip {
  files: TextureSet;
  size: number;
  specs: [string, PainterSpec | PhotoSpec][];
}

const MODES: Record<MapKind, { srgb: boolean; mode: 'etc1s' | 'uastc' }> = {
  albedo: { srgb: true, mode: 'etc1s' },
  orm: { srgb: false, mode: 'etc1s' },
  normal: { srgb: false, mode: 'uastc' },
};

async function writeStrip({ files, size, specs }: Strip, kinds: readonly MapKind[]): Promise<void> {
  const chains: Record<MapKind, Uint8Array[][]> = { albedo: [], normal: [], orm: [] };
  for (const [name, spec] of specs) {
    if (isPhoto(spec)) {
      const maps = await ambientCg(spec.id);
      const layer = photoLayer(
        (map) => {
          try {
            return maps(map);
          } catch {
            return null;
          }
        },
        spec,
        size,
      );
      chains.albedo.push(mipChain(layer.albedo, size, 'albedo'));
      chains.normal.push(mipChain(layer.normal, size, 'normal'));
      chains.orm.push(mipChain(layer.orm, size, 'orm'));
      console.log(`foto: ${name} (${spec.id})`);
      continue;
    }
    const painted = paintWith(spec, size);
    const normal = normalFromHeight(painted.height, size, (painted.normalStrength * size) / NORMAL_REFERENCE);
    chains.albedo.push(mipChain(new Uint8Array(painted.albedo.buffer), size, 'albedo'));
    chains.normal.push(mipChain(new Uint8Array(normal.buffer), size, 'normal'));
    chains.orm.push(mipChain(packOrm(painted.rough), size, 'orm'));
    console.log(`dilukis: ${name}`);
  }
  const sizes = sizesFor(
    size,
    TIERS.map((t) => GRAPHICS.tiers[t].texture),
  );
  for (const kind of kinds) {
    const base = files[kind];
    const dir = join(root, dirname(base));
    mkdirSync(dir, { recursive: true });
    const stem = base.slice(base.lastIndexOf('/') + 1);
    for (const old of readdirSync(dir)) if (old.startsWith(`${stem}.`) || old.startsWith(`${stem}-`)) rmSync(join(dir, old));
    for (const out of sizes) {
      const perLayer = chains[kind].map((chain) => levelsFrom(chain, size, out));
      const levels = (perLayer[0] ?? []).map((_, level) => perLayer.map((layer) => layer[level] ?? new Uint8Array()));
      const bytes = await encodeKtx2({ size: out, levels, ...MODES[kind] });
      writeFileSync(join(root, textureFile(base, out)), bytes);
      console.log(`${textureFile(base, out)} ${String(specs.length)} lapis · ${(bytes.length / 1024).toFixed(0)} kB`);
    }
  }
}

const only = process.argv[2];
const kinds = TEXTURE_MAPS.filter((k) => !process.argv[3] || k === process.argv[3]);
if (!only || only === 'all' || only === 'ground')
  await writeStrip(
    { files: GROUND.files, size: GROUND.size, specs: GROUND_LAYERS.map((l) => [l, GROUND_PHOTOS[l] ?? GROUND_PAINTERS[l]]) },
    kinds,
  );
if (!only || only === 'all' || only === 'surfaces')
  await writeStrip(
    { files: SURFACES.files, size: SURFACES.size, specs: SURFACE_NAMES.map((n) => [n, SURFACE_PHOTOS[n] ?? SURFACE_PAINTERS[n]]) },
    kinds,
  );

async function writeFlowers(): Promise<void> {
  const ids = [...new Set(FLOWER_ENTRIES.map((e) => e.source))];
  const sources = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await polyHavenTexture(id)] as const)));
  const { file, size } = FLOWERS.atlas;
  const atlas = flowerAtlas(sources, FLOWER_ENTRIES, FLOWERS.atlas);
  const chain = mipChain(atlas.data, size, 'albedo');
  const dir = join(root, dirname(file));
  mkdirSync(dir, { recursive: true });
  for (const out of sizesFor(
    size,
    TIERS.map((t) => GRAPHICS.tiers[t].texture),
  )) {
    const levels = levelsFrom(chain, size, out).map((level) => [level]);
    const bytes = await encodeKtx2({ size: out, levels, srgb: true, mode: 'etc1s' });
    writeFileSync(join(root, textureFile(file, out)), bytes);
    console.log(`${textureFile(file, out)} · ${(bytes.length / 1024).toFixed(0)} kB`);
  }
  if (process.env.BB_ATLAS_PNG) writePng(process.env.BB_ATLAS_PNG, atlas);
}

if (!only || only === 'all' || only === 'flowers') await writeFlowers();
