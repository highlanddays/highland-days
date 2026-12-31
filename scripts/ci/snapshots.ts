import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import {
  SNAPSHOT_DIR,
  isLinuxSnapshot,
  lastChanged,
  parseSnapshot,
  recheckPlan,
  snapshotOs,
  staleDevice,
  staleLinux,
  type Snapshot,
} from '../lib/ci.ts';
import { deviceName } from '../lib/device.ts';
import { ROOT, errorMessage, isMain, sh } from '../lib/proc.ts';

const OUT = 'snapshots-linux';
const PULL_TIMEOUT = 20 * 60_000;

function git(args: string[]): string[] {
  const r = sh('git', args);
  if (!r.ok) throw new Error(`git ${args.join(' ')}: ${r.err}`);
  return r.out.split('\n').filter(Boolean);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function summary(line: string): void {
  console.log(line);
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${line}\n`);
}

function stale(): void {
  const base = git(['merge-base', 'origin/main', 'HEAD'])[0];
  if (!base) throw new Error('merge-base dengan origin/main tidak ditemukan');
  const changed = git(['diff', '--name-only', '-M', '--diff-filter=AM', base, 'HEAD']);
  const linux = git(['ls-files', SNAPSHOT_DIR]).filter(isLinuxSnapshot);
  const old = staleLinux(changed, linux);
  for (const path of old) rmSync(join(ROOT, path));
  summary(`### 📸 ${String(old.length)} snapshot Linux dibuat ulang karena tampilannya sengaja diubah di branch ini`);
}

function collect(): void {
  const fresh = [...git(['ls-files', '-m', SNAPSHOT_DIR]), ...git(['ls-files', '-o', '--exclude-standard', SNAPSHOT_DIR])]
    .filter(isLinuxSnapshot)
    .filter((path) => existsSync(join(ROOT, path)));
  for (const path of fresh) {
    const dest = join(ROOT, OUT, relative(SNAPSHOT_DIR, path));
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(ROOT, path), dest);
  }
  summary(`### 📸 ${String(fresh.length)} snapshot Linux baru di bagian ini`);
}

function plan(dir: string): void {
  const generated = existsSync(dir) ? walk(dir).map((path) => `${SNAPSHOT_DIR}/${relative(dir, path).replaceAll('\\', '/')}`) : [];
  const { specs, projects } = recheckPlan(generated);
  const file = process.env.GITHUB_OUTPUT;
  const args = [...specs, ...projects.map((p) => `--project=${p}`)].join(' ');
  if (file) appendFileSync(file, `any=${String(specs.length > 0)}\nargs=${args}\n`);
  summary(`### 🔍 Cek ulang ${String(generated.length)} snapshot Linux baru di mesin lain: ${args || '-'}`);
}

function pull(run: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'snapshots-'));
  const r = sh('node', ['scripts/platform.ts', 'gh', 'run', 'download', run, '-p', 'snapshots-linux-*', '-D', dir], {
    stdio: 'inherit',
    timeout: PULL_TIMEOUT,
  });
  if (!r.ok) throw new Error(`unduh artifact run ${run} gagal`);
  const files = readdirSync(dir).flatMap((artifact) =>
    walk(join(dir, artifact)).map((path) => ({ from: path, rel: relative(join(dir, artifact), path) })),
  );
  for (const { from, rel } of files) {
    const dest = join(ROOT, SNAPSHOT_DIR, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(from, dest);
    console.log(`${SNAPSHOT_DIR}/${rel.replaceAll('\\', '/')}`);
  }
  rmSync(dir, { recursive: true, force: true });
  console.log(`${String(files.length)} snapshot Linux disalin; nilai gambarnya, lalu commit tanpa perubahan lain`);
}

export function refreshDevice(keep: (s: Snapshot) => boolean = () => true): string[] {
  const times = lastChanged(sh('git', ['log', '--format=%ct', '--name-only', '--', SNAPSHOT_DIR]).out);
  const edited = new Set(git(['ls-files', '-m', SNAPSHOT_DIR]));
  const old = staleDevice(times, snapshotOs(process.platform, deviceName())).filter((path) => {
    const s = parseSnapshot(path);
    return s !== null && keep(s) && !edited.has(path) && existsSync(join(ROOT, path));
  });
  for (const path of old) rmSync(join(ROOT, path));
  if (old.length > 0)
    console.log(`📸 ${String(old.length)} baseline snapshot perangkat ini dibuat ulang (tampilannya sudah diubah di perangkat lain)`);
  return old;
}

function main(): void {
  const [command, arg] = process.argv.slice(2);
  if (command === 'stale') stale();
  else if (command === 'collect') collect();
  else if (command === 'plan') plan(arg ?? OUT);
  else if (command === 'pull' && arg) pull(arg);
  else if (command === 'device') refreshDevice((s) => !arg || s.project === arg);
  else throw new Error('pakai: snapshots.ts stale | collect | plan [dir] | pull <run-id> | device [proyek]');
}

if (isMain(import.meta.url))
  try {
    main();
  } catch (error) {
    console.error(errorMessage(error));
    process.exit(1);
  }
