import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { SNAPSHOT_DIR, greenRuns, reuseVerdict, type Run } from '../lib/ci.ts';
import { ROOT, errorMessage, isMain, sh } from '../lib/proc.ts';

const ANCESTORS = 20;
const DOWNLOAD_MS = 600_000;

const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function output(key: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${key}=${value}\n`);
}

function summary(line: string): void {
  console.log(line);
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${line}\n`);
}

function git(args: string[]): string {
  const r = sh('git', args);
  if (!r.ok) throw new Error(`git ${args.join(' ')}: ${r.err}`);
  return r.out;
}

async function recentRuns(repo: string): Promise<Run[]> {
  const token = process.env.GH_TOKEN;
  if (!token) throw new Error('GH_TOKEN wajib diisi');
  const url = `https://api.github.com/repos/${repo}/actions/workflows/ci.yml/runs?per_page=100`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`daftar run → ${String(r.status)}`);
  return ((await r.json()) as { workflow_runs: Run[] }).workflow_runs;
}

function generatedBy(run: number): Map<string, string> {
  const dir = mkdtempSync(join(tmpdir(), 'snapshots-'));
  const r = sh('gh', ['run', 'download', String(run), '-p', 'snapshots-linux-*', '-D', dir], { timeout: DOWNLOAD_MS });
  const files = new Map<string, string>();
  if (!r.ok) return files;
  for (const artifact of readdirSync(dir))
    for (const path of walk(join(dir, artifact)))
      files.set(`${SNAPSHOT_DIR}/${relative(join(dir, artifact), path).replaceAll('\\', '/')}`, hash(path));
  return files;
}

async function main(): Promise<void> {
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  const sha = process.env.GITHUB_SHA ?? git(['rev-parse', 'HEAD']);
  const self = process.env.GITHUB_RUN_ID ?? '';
  const runs = await recentRuns(repo);
  const same = greenRuns(runs, sha, self);
  if (same[0]) {
    output('green', 'true');
    summary(`### ♻️ Commit ${sha.slice(0, 7)} sudah hijau penuh di ${same[0].html_url} → cek & E2E tidak diulang`);
    return;
  }
  const ancestors = sh('git', ['rev-list', `--max-count=${String(ANCESTORS)}`, `${sha}^`]);
  const base = (ancestors.ok ? ancestors.out.split('\n').filter(Boolean) : []).find((commit) => greenRuns(runs, commit, self).length > 0);
  if (base) {
    const changed = git(['diff', '--name-only', base, sha]).split('\n').filter(Boolean);
    const committed = new Map(changed.filter((path) => existsSync(join(ROOT, path))).map((path) => [path, hash(join(ROOT, path))]));
    for (const run of greenRuns(runs, base, self)) {
      const verdict = reuseVerdict(changed, committed, generatedBy(run.id));
      if (verdict.ok) {
        output(verdict.mode === 'skip' ? 'green' : 'light', 'true');
        summary(
          verdict.mode === 'skip'
            ? `### ♻️ Sejak ${base.slice(0, 7)} (hijau penuh di ${run.html_url}) hanya ada snapshot Linux hasil run itu (isi identik) → cek & E2E tidak diulang`
            : `### 🪶 Sejak ${base.slice(0, 7)} (hijau penuh di ${run.html_url}) hanya ada dokumen / snapshot hasil run itu → kode identik: cek dijalankan, E2E tidak diulang`,
        );
        return;
      }
      console.log(`run ${String(run.id)}: ${verdict.reason}`);
    }
  }
  output('green', 'false');
  summary('### 🔁 Belum ada CI hijau untuk commit ini → cek & E2E lengkap dijalankan');
}

if (isMain(import.meta.url))
  main().catch((error: unknown) => {
    console.error(errorMessage(error));
    output('green', 'false');
  });
