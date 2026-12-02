import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { refreshDevice } from './ci/snapshots.ts';
import { affectedSpecs, listedSpecs } from './lib/ci.ts';
import { ROOT, errorMessage, isMain, sh } from './lib/proc.ts';

const PROJECT = '--project=desktop';

function lines(command: string, args: string[]): string[] {
  const r = sh(command, args);
  if (!r.ok) throw new Error(`${command} ${args.join(' ')}: ${r.err}`);
  return r.out.split('\n').filter(Boolean);
}

function base(): string {
  for (const ref of ['main', 'origin/main']) {
    const r = sh('git', ['merge-base', ref, 'HEAD']);
    if (r.ok && r.out) return r.out;
  }
  throw new Error('merge-base dengan main tidak ditemukan');
}

function playwright(args: string[]): number {
  const r = spawnSync('npx', ['playwright', 'test', ...args], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  return r.status ?? 1;
}

function main(): void {
  const from = base();
  const refreshed = refreshDevice();
  const changed = [...refreshed, ...lines('git', ['diff', '--name-only', from]), ...lines('git', ['ls-files', '-o', '--exclude-standard'])];
  const specs = readdirSync(join(ROOT, 'e2e'))
    .filter((name) => name.endsWith('.spec.ts'))
    .map((name) => `e2e/${name}`);
  const listed = sh('npx', ['playwright', 'test', '--list', PROJECT, `--only-changed=${from}`], {
    shell: process.platform === 'win32',
    timeout: 300_000,
  });
  const affected = affectedSpecs(changed, specs, listed.ok ? listedSpecs(listed.out) : specs);
  if (affected.all) {
    console.log(`E2E desktop lengkap (perubahan infrastruktur tes: ${affected.reason})`);
    process.exit(playwright([PROJECT]));
  }
  console.log(`E2E desktop terdampak (${String(affected.specs.length)} spec): ${affected.specs.join(' ')}`);
  process.exit(playwright([PROJECT, ...affected.specs]));
}

if (isMain(import.meta.url))
  try {
    main();
  } catch (error) {
    console.error(errorMessage(error));
    process.exit(1);
  }
