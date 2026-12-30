import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeBundle, decodeChunk, streamChunk, type ChunkBytes } from '../src/world/vector/pack';
import { streamIndexSchema } from '../src/world/vector/schema';
import { bundleFile, bundleOf, joinBaked } from '../src/world/vector/stream';

export const WORLD_DIR = 'public/assets/world';

export const readWorld = (file: string): unknown => JSON.parse(readFileSync(`${WORLD_DIR}/${file}`, 'utf8'));

const bundles = new Map<string, Map<string, Uint8Array>>();

const bundleAt = (file: string): Map<string, Uint8Array> => {
  let found = bundles.get(file);
  if (!found) {
    found = decodeBundle(readFileSync(`${WORLD_DIR}/${file}`));
    bundles.set(file, found);
  }
  return found;
};

export const readChunk = (id: string, cx: number, cz: number): ChunkBytes => {
  const { bx, bz } = bundleOf(cx, cz);
  const file = bundleFile(id, bx, bz);
  const data = bundleAt(file).get(`${String(cx)}:${String(cz)}`);
  if (!data) throw new Error(`chunk ${String(cx)}-${String(cz)} tidak ada di ${file}`);
  return decodeChunk(gunzipSync(data));
};

export const worldIds = readdirSync(WORLD_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -'.json'.length))
  .sort();

export const loadWorld = (id: string): unknown => {
  const json = readWorld(`${id}.json`);
  const index = streamIndexSchema.safeParse(json);
  if (!index.success) return json;
  return joinBaked(
    index.data,
    index.data.chunks.map((c) => streamChunk(readChunk(id, c.cx, c.cz))),
  );
};

export const readAllChunks = (id: string): ChunkBytes[] =>
  readdirSync(`${WORLD_DIR}/${id}`)
    .filter((f) => /^pack-\d+-\d+\.bin$/.test(f))
    .flatMap((f) => [...bundleAt(`${id}/${f}`).values()].map((d) => decodeChunk(gunzipSync(d))));
