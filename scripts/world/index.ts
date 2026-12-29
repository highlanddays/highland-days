import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import type { bakeVector as BakeVector } from '../../src/world/vector/bake.ts';
import type { chunkFile as ChunkFile, splitBaked as SplitBaked } from '../../src/world/vector/stream.ts';
import type { bakeFar as BakeFar } from '../../src/world/far/logic.ts';
import type { readBaked as ReadBaked } from '../../src/world/vector/load.ts';
import type { chunkBytes as ChunkBytesOf, encodeChunk as EncodeChunk } from '../../src/world/vector/pack.ts';
import type { heightfieldOf as HeightfieldOf } from '../../src/world/map/logic.ts';
import type { nearSea as NearSea, shoreField as ShoreFieldOf } from '../../src/world/water/swash.ts';
import type { cropShore as CropShore, encodeShore as EncodeShore, shoreFile as ShoreFile } from '../../src/world/water/shoreFile.ts';

const root = join(import.meta.dirname, '..', '..');
const out = join(root, 'public', 'assets', 'world');
const server = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
const failures: string[] = [];
try {
  const { bakeVector } = (await server.ssrLoadModule('/src/world/vector/bake.ts')) as { bakeVector: typeof BakeVector };
  const { chunkFile, splitBaked } = (await server.ssrLoadModule('/src/world/vector/stream.ts')) as {
    chunkFile: typeof ChunkFile;
    splitBaked: typeof SplitBaked;
  };
  const { bakeFar } = (await server.ssrLoadModule('/src/world/far/logic.ts')) as { bakeFar: typeof BakeFar };
  const { readBaked } = (await server.ssrLoadModule('/src/world/vector/load.ts')) as { readBaked: typeof ReadBaked };
  const { chunkBytes, encodeChunk } = (await server.ssrLoadModule('/src/world/vector/pack.ts')) as {
    chunkBytes: typeof ChunkBytesOf;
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
    const source = ((await import(pathToFileURL(join(dir, file)).href)) as { default: { toJSON(): object } }).default.toJSON();
    const { baked, issues } = bakeVector(source);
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
      for (const c of chunks) {
        const packed = gzipSync(encodeChunk(chunkBytes(c)), { level: 9 });
        bytes += packed.length;
        writeFileSync(join(out, chunkFile(baked.id, c.cx, c.cz)), packed);
      }
      console.log(`${baked.id}/ ${String(chunks.length)} chunk biner, rata-rata ${(bytes / chunks.length / 1024).toFixed(1)} KB`);
      const { area } = readBaked(baked);
      const far = area?.field && area.splat ? bakeFar({ ...area, field: area.field, splat: area.splat }) : undefined;
      const shore = area ? shoreField(heightfieldOf(area), nearSea(area)) : null;
      if (shore) {
        const packed = gzipSync(encodeShore(cropShore(shore)), { level: 9 });
        writeFileSync(join(out, shoreFile(baked.id)), packed);
        console.log(`${baked.id}/ pantai ${String(shore.cols)}×${String(shore.rows)} sel, ${(packed.length / 1024).toFixed(1)} KB`);
      }
      json = JSON.stringify({ ...index, ...(far ? { far } : {}), shore: shore !== null });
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
