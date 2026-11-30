import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import type { bakeVector as BakeVector } from '../../src/world/vector/bake.ts';

const root = join(import.meta.dirname, '..', '..');
const out = join(root, 'public', 'assets', 'world');
const server = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
const failures: string[] = [];
try {
  const { bakeVector } = (await server.ssrLoadModule('/src/world/vector/bake.ts')) as { bakeVector: typeof BakeVector };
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
    const json = JSON.stringify(baked);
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
await import('../maps/manifest.ts');
