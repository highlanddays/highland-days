import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { bakeBand, bakeVector as BakeVector, joinBands, prepare, shapesIn } from '../../src/world/vector/bake.ts';
import type {
  bundleFile as BundleFile,
  bundleOf as BundleOf,
  farFile as FarFile,
  indexFile as IndexFile,
  isLandmark as IsLandmark,
  splitBaked as SplitBaked,
} from '../../src/world/vector/stream.ts';
import type { FAR_VIEW as FarRules } from '../../src/config/world.ts';
import type { bakeFar as BakeFar } from '../../src/world/far/logic.ts';
import type { readBaked as ReadBaked } from '../../src/world/vector/load.ts';
import type { chunkBytes as ChunkBytesOf, encodeBundle as EncodeBundle, encodeChunk as EncodeChunk } from '../../src/world/vector/pack.ts';
import type { heightfieldOf as HeightfieldOf } from '../../src/world/map/logic.ts';
import type { nearSea as NearSea, shoreField as ShoreFieldOf } from '../../src/world/water/swash.ts';
import { rulesOf } from './bandKey.ts';
import { bandsOf, worldServer } from './bands.ts';
import type { cropShore as CropShore, encodeShore as EncodeShore, shoreFile as ShoreFile } from '../../src/world/water/shoreFile.ts';

const root = join(import.meta.dirname, '..', '..');
const out = join(root, 'public', 'assets', 'world');
const server = await worldServer();
const failures: string[] = [];
try {
  const kernel = (await server.ssrLoadModule('/src/world/vector/bake.ts')) as {
    bakeVector: typeof BakeVector;
    bakeBand: typeof bakeBand;
    joinBands: typeof joinBands;
    prepare: typeof prepare;
    shapesIn: typeof shapesIn;
  };
  const rules = await rulesOf((file) => server.ssrLoadModule(file));
  const { bundleFile, bundleOf, farFile, indexFile, isLandmark, splitBaked } = (await server.ssrLoadModule(
    '/src/world/vector/stream.ts',
  )) as {
    bundleFile: typeof BundleFile;
    bundleOf: typeof BundleOf;
    indexFile: typeof IndexFile;
    farFile: typeof FarFile;
    isLandmark: typeof IsLandmark;
    splitBaked: typeof SplitBaked;
  };
  const { FAR_VIEW } = (await server.ssrLoadModule('/src/config/world.ts')) as { FAR_VIEW: typeof FarRules };
  const { bakeFar } = (await server.ssrLoadModule('/src/world/far/logic.ts')) as { bakeFar: typeof BakeFar };
  const { readBaked } = (await server.ssrLoadModule('/src/world/vector/load.ts')) as { readBaked: typeof ReadBaked };
  const { chunkBytes, encodeBundle, encodeChunk } = (await server.ssrLoadModule('/src/world/vector/pack.ts')) as {
    chunkBytes: typeof ChunkBytesOf;
    encodeBundle: typeof EncodeBundle;
    encodeChunk: typeof EncodeChunk;
  };
  const { heightfieldOf } = (await server.ssrLoadModule('/src/world/map/logic.ts')) as { heightfieldOf: typeof HeightfieldOf };
  const { nearSea, shoreField } = (await server.ssrLoadModule('/src/world/water/swash.ts')) as {
    nearSea: typeof NearSea;
    shoreField: typeof ShoreFieldOf;
  };
  const { cropShore, encodeShore, shoreFile } = (await server.ssrLoadModule('/src/world/water/shoreFile.ts')) as {
    cropShore: typeof CropShore;
    encodeShore: typeof EncodeShore;
    shoreFile: typeof ShoreFile;
  };
  mkdirSync(out, { recursive: true });
  const dir = join(import.meta.dirname, 'areas');
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .sort()) {
    const source = (
      (await import(pathToFileURL(join(dir, file)).href)) as {
        default: { toJSON(): object & { width: number; height: number } };
      }
    ).default.toJSON();
    const { baked, issues } = kernel.bakeVector(source, await bandsOf(source, kernel, rules));
    if (!baked) {
      failures.push(`${file}: ${issues.join('; ')}`);
      continue;
    }
    rmSync(join(out, baked.id), { recursive: true, force: true });
    let json = JSON.stringify(baked);
    if (baked.settings.stream === true) {
      const { index, chunks } = splitBaked(baked);
      mkdirSync(join(out, baked.id), { recursive: true });
      let bytes = 0;
      const packs = new Map<string, { cx: number; cz: number; data: Uint8Array }[]>();
      for (const c of chunks) {
        const packed = gzipSync(encodeChunk(chunkBytes(c)), { level: 9 });
        bytes += packed.length;
        const { bx, bz } = bundleOf(c.cx, c.cz);
        const file = bundleFile(baked.id, bx, bz);
        packs.set(file, [...(packs.get(file) ?? []), { cx: c.cx, cz: c.cz, data: packed }]);
      }
      for (const [file, entries] of packs) writeFileSync(join(out, file), encodeBundle(entries));
      console.log(
        `${baked.id}/ ${String(chunks.length)} chunk biner dalam ${String(packs.size)} paket, rata-rata ${(bytes / chunks.length / 1024).toFixed(1)} KB`,
      );
      const { area } = readBaked(baked);
      const source = area?.field && area.splat ? { ...area, field: area.field, splat: area.splat } : null;
      const far = source ? bakeFar(source, FAR_VIEW.coarse) : undefined;
      if (source) {
        const size = FAR_VIEW.region;
        let farBytes = 0;
        let regions = 0;
        for (let rz = 0; rz * size < baked.height; rz++)
          for (let rx = 0; rx * size < baked.width; rx++) {
            const rect = {
              x0: rx * size,
              z0: rz * size,
              x1: Math.min(baked.width, (rx + 1) * size),
              z1: Math.min(baked.height, (rz + 1) * size),
            };
            const landmarks = baked.objects.filter((o) => {
              const x = o.x + o.w / 2;
              const z = o.y + o.h / 2;
              return isLandmark(o) && x >= rect.x0 && x < rect.x1 && z >= rect.z0 && z < rect.z1;
            });
            const packed = gzipSync(JSON.stringify({ far: bakeFar(source, FAR_VIEW.cell, rect), landmarks }), { level: 9 });
            farBytes += packed.length;
            regions++;
            writeFileSync(join(out, farFile(baked.id, rx, rz)), packed);
          }
        console.log(`${baked.id}/ ${String(regions)} wilayah medan jauh, rata-rata ${(farBytes / regions / 1024).toFixed(1)} KB`);
      }
      const shore = area ? shoreField(heightfieldOf(area), nearSea(area)) : null;
      if (shore) {
        const packed = gzipSync(encodeShore(cropShore(shore)), { level: 9 });
        writeFileSync(join(out, shoreFile(baked.id)), packed);
        console.log(`${baked.id}/ pantai ${String(shore.cols)}×${String(shore.rows)} sel, ${(packed.length / 1024).toFixed(1)} KB`);
      }
      json = JSON.stringify({ ...indexFile(index), ...(far ? { far, farRegion: FAR_VIEW.region } : {}), shore: shore !== null });
    }
    writeFileSync(join(out, `${baked.id}.json`), json + '\n');
    console.log(
      `${baked.id}.json ${String(baked.width)}×${String(baked.height)} m, ${String(baked.chunks.length)} chunk, ${(json.length / 1024).toFixed(0)} KB`,
    );
  }
} finally {
  await server.close();
}
if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
await import('./manifest.ts');
