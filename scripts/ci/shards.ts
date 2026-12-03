import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergeDurations, planShards, timedTests, type TimedTest } from '../lib/ci.ts';
import { ROOT, errorMessage, isMain, sh } from '../lib/proc.ts';

export const DURATIONS = 'e2e/durations.json';
const LIST = 'e2e-shard.txt';
const PULL_TIMEOUT = 10 * 60_000;

const durations = (): Record<string, number> =>
  existsSync(join(ROOT, DURATIONS)) ? (JSON.parse(readFileSync(join(ROOT, DURATIONS), 'utf8')) as Record<string, number>) : {};

function output(key: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${key}=${value}\n`);
  else console.log(`${key}=${value}`);
}

function plan(shard: number, total: number): void {
  const known = durations();
  if (Object.keys(known).length === 0) {
    output('args', `--shard=${String(shard)}/${String(total)}`);
    return;
  }
  const listed = sh('npx', ['playwright', 'test', '--list', '--reporter=json'], {
    shell: process.platform === 'win32',
    timeout: 300_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (!listed.ok) throw new Error(`daftar tes gagal: ${listed.err}`);
  const keys = timedTests(JSON.parse(listed.out) as Parameters<typeof timedTests>[0]).map((t) => t.key);
  const mine = planShards(keys, known, total)[shard - 1] ?? [];
  const load = mine.reduce((sum, key) => sum + (known[key] ?? 0), 0);
  console.log(`Bagian ${String(shard)}/${String(total)}: ${String(mine.length)} tes, perkiraan ${(load / 60_000).toFixed(1)} menit`);
  writeFileSync(join(ROOT, LIST), `${mine.join('\n')}\n`);
  output('args', `--test-list=${LIST} --pass-with-no-tests`);
}

function pull(run: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'durasi-'));
  const r = sh('node', ['scripts/platform.ts', 'gh', 'run', 'download', run, '-p', 'e2e-timing-*', '-D', dir], {
    stdio: 'inherit',
    timeout: PULL_TIMEOUT,
  });
  if (!r.ok) throw new Error(`unduh durasi run ${run} gagal`);
  const tests: TimedTest[] = readdirSync(dir).flatMap((artifact) =>
    readdirSync(join(dir, artifact))
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => timedTests(JSON.parse(readFileSync(join(dir, artifact, f), 'utf8')) as Parameters<typeof timedTests>[0])),
  );
  rmSync(dir, { recursive: true, force: true });
  const merged = mergeDurations(durations(), tests);
  writeFileSync(join(ROOT, DURATIONS), `${JSON.stringify(merged, null, 2)}\n`);
  const total = Object.values(merged).reduce((a, b) => a + b, 0);
  console.log(`${String(Object.keys(merged).length)} durasi tes disimpan ke ${DURATIONS} (total ${(total / 60_000).toFixed(1)} menit)`);
}

function main(): void {
  const [command, a, b] = process.argv.slice(2);
  if (command === 'plan' && a && b) plan(Number(a), Number(b));
  else if (command === 'pull' && a) pull(a);
  else throw new Error('pakai: shards.ts plan <bagian> <total> | pull <run-id>');
}

if (isMain(import.meta.url))
  try {
    main();
  } catch (error) {
    console.error(errorMessage(error));
    process.exit(1);
  }
