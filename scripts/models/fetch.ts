import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MODEL_SOURCES } from '../../src/config/models.ts';
import { download, extract } from '../tools.ts';

const root = join(import.meta.dirname, '..', '..');
const cache = join(root, '.cache', 'models');
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS);

interface PolyHavenFile {
  url: string;
  include?: Record<string, { url: string }>;
}

async function json<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': 'highland-days-build', ...headers } });
  if (!res.ok) throw new Error(`${url}: HTTP ${String(res.status)}`);
  return (await res.json()) as T;
}

async function polyHaven(id: string): Promise<string> {
  const dir = join(cache, 'polyhaven', id);
  const main = join(dir, `${id}.gltf`);
  if (existsSync(main)) return main;
  const files = await json<{ gltf: Record<string, { gltf: PolyHavenFile }> }>(`https://api.polyhaven.com/files/${id}`);
  const entry = files.gltf['1k']?.gltf;
  if (!entry) throw new Error(`${id}: tidak ada glTF 1k`);
  for (const [rel, file] of Object.entries(entry.include ?? {})) {
    const out = join(dir, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, await download(file.url));
  }
  writeFileSync(main, await download(entry.url));
  return main;
}

function token(): string {
  const env = process.env.SKETCHFAB_API_TOKEN ?? /^SKETCHFAB_API_TOKEN=(.+)$/m.exec(readFileSync(join(root, '.env.local'), 'utf8'))?.[1];
  if (!env) throw new Error('SKETCHFAB_API_TOKEN belum diisi di .env.local (https://sketchfab.com/settings/password)');
  return env.trim();
}

function findGltf(dir: string): string {
  const hit = readdirSync(dir, { recursive: true, encoding: 'utf8' }).find((f) => f.endsWith('.gltf') || f.endsWith('.glb'));
  if (!hit) throw new Error(`glTF tidak ditemukan di ${dir}`);
  return join(dir, hit);
}

async function sketchfab(uid: string): Promise<string> {
  const dir = join(cache, 'sketchfab', uid);
  if (existsSync(join(dir, 'ok'))) return findGltf(dir);
  const links = await json<{ gltf?: { url: string } }>(`https://api.sketchfab.com/v3/models/${uid}/download`, {
    Authorization: `Token ${token()}`,
  });
  if (!links.gltf) throw new Error(`${uid}: tidak bisa diunduh sebagai glTF`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, 'model.zip');
  writeFileSync(zip, await download(links.gltf.url));
  extract(zip, dir);
  rmSync(zip);
  writeFileSync(join(dir, 'ok'), uid);
  return findGltf(dir);
}

const only = process.argv[2];
for (const [name, source] of Object.entries(MODEL_SOURCES)) {
  if (only && !name.includes(only)) continue;
  const file = source.from === 'polyhaven' ? await polyHaven(source.id) : await sketchfab(source.id);
  const doc = await io.read(file);
  const out = join(root, 'assets-src', 'models', `${name}.glb`);
  mkdirSync(dirname(out), { recursive: true });
  await io.write(out, doc);
  console.log(`${name}.glb ← ${source.from}:${source.id}`);
}
