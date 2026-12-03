import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createdSnapshots, type JsonSuite } from './lib/ci.ts';
import { ROOT, isMain } from './lib/proc.ts';

const REPORT = join(ROOT, 'test-results', 'e2e-report.json');

function playwright(args: string[], env: Record<string, string> = {}): number {
  const r = spawnSync('npx', ['playwright', 'test', ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...env },
  });
  return r.status ?? 1;
}

const unique = (items: string[]) => [...new Set(items)];

export function runE2E(args: string[]): number {
  rmSync(REPORT, { force: true });
  const status = playwright([...args, '--update-snapshots=missing', '--reporter=list,html,json'], {
    PLAYWRIGHT_JSON_OUTPUT_FILE: REPORT,
    PLAYWRIGHT_HTML_OPEN: 'never',
  });
  const created = existsSync(REPORT) ? createdSnapshots(JSON.parse(readFileSync(REPORT, 'utf8')) as { suites?: JsonSuite[] }) : [];
  if (created.length === 0) return status;
  console.log(`\n📸 ${String(created.length)} baseline snapshot baru dibuat di perangkat ini (bukan kegagalan):`);
  for (const c of created) console.log(`   + ${relative(ROOT, c.path).replaceAll('\\', '/')}`);
  if (status !== 0) return status;
  console.log('🔁 Cek ulang: baseline baru dibandingkan dengan tangkapan berikutnya');
  return playwright([
    ...unique(created.map((c) => `--project=${c.project}`)),
    ...unique(created.map((c) => c.location)),
    '--update-snapshots=none',
  ]);
}

if (isMain(import.meta.url)) process.exit(runE2E(process.argv.slice(2)));
