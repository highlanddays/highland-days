import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, isMain, sh } from './lib/proc.ts';

const OUT = 'dist-test';
const STAMP = join(ROOT, OUT, '.build-hash');
export const BUILD_INPUTS = [
  'src',
  'public',
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'package-lock.json',
  '.env',
  '.env.local',
  '.env.test',
  '.env.test.local',
];

export function buildHash(files: readonly string[], read: (path: string) => Buffer | null): string {
  const h = createHash('sha256');
  for (const file of [...files].sort()) {
    const data = read(file);
    if (data === null) continue;
    h.update(file).update('\0').update(data).update('\0');
  }
  return h.digest('hex');
}

function inputs(): string[] {
  const r = sh('git', ['ls-files', '-co', '--exclude-standard', '--', ...BUILD_INPUTS]);
  const listed = r.ok ? r.out.split('\n').filter(Boolean) : [];
  return [...new Set([...listed, ...BUILD_INPUTS.filter((f) => f.startsWith('.env'))])];
}

function main(): number {
  const read = (path: string) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path)) : null);
  const hash = buildHash(inputs(), read);
  if (existsSync(STAMP) && readFileSync(STAMP, 'utf8') === hash) {
    console.log(`♻️  Build tes dipakai ulang (sumber tidak berubah, ${hash.slice(0, 8)})`);
    return 0;
  }
  const r = spawnSync('npx', ['vite', 'build', '--mode', 'test', '--outDir', OUT], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) return r.status ?? 1;
  writeFileSync(STAMP, hash);
  return 0;
}

if (isMain(import.meta.url)) process.exit(main());
