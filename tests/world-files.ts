import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeChunk, type ChunkBytes } from '../src/world/vector/pack';

export const WORLD_DIR = 'public/assets/world';

export const readWorld = (file: string): unknown => JSON.parse(readFileSync(`${WORLD_DIR}/${file}`, 'utf8'));

export const readChunk = (file: string): ChunkBytes => decodeChunk(gunzipSync(readFileSync(`${WORLD_DIR}/${file}`)));
