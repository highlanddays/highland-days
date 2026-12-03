import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { refreshDevice } from './ci/snapshots.ts';
import { runE2E } from './e2e.ts';
import { SNAPSHOT_DIR, affectedSpecs, listedSpecs, visualPlan } from './lib/ci.ts';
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

const snapshots = (): string[] =>
  readdirSync(join(ROOT, SNAPSHOT_DIR), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(ROOT, SNAPSHOT_DIR, d.name)).map((f) => `${SNAPSHOT_DIR}/${d.name}/${f}`));

function main(): void {
  const from = base();
  const edits = [...lines('git', ['diff', '--name-only', from]), ...lines('git', ['ls-files', '-o', '--exclude-standard'])];
  const visual = visualPlan(edits, snapshots(), 'linux');
  const mobile = new Set((visual?.mobile?.specs ?? []).flatMap((spec) => (visual?.mobile?.projects ?? []).map((p) => `${spec}|${p}`)));
  const refreshed = refreshDevice((s) => s.project === 'desktop' || mobile.has(`e2e/${s.spec}|${s.project}`));
  const changed = [...refreshed, ...edits];
  const specs = readdirSync(join(ROOT, 'e2e'))
    .filter((name) => name.endsWith('.spec.ts'))
    .map((name) => `e2e/${name}`);
  const listed = sh('npx', ['playwright', 'test', '--list', PROJECT, `--only-changed=${from}`], {
    shell: process.platform === 'win32',
    timeout: 300_000,
  });
  const affected = affectedSpecs(changed, specs, listed.ok ? listedSpecs(listed.out) : specs);
  let code: number;
  if (affected.all) {
    console.log(`E2E desktop lengkap (perubahan infrastruktur tes: ${affected.reason})`);
    code = runE2E([PROJECT]);
  } else {
    const desktop = [...new Set([...affected.specs, ...(visual?.desktop ?? [])])].sort();
    console.log(
      `E2E desktop terdampak (${String(desktop.length)} spec${visual ? ', termasuk semua spec ber-snapshot karena tampilan berubah' : ''}): ${desktop.join(' ')}`,
    );
    code = runE2E([PROJECT, ...desktop]);
  }
  if (visual?.mobile) {
    console.log(`Snapshot khusus HP (${visual.mobile.projects.join(', ')}): ${visual.mobile.specs.join(' ')}`);
    code = Math.max(code, runE2E([...visual.mobile.projects.map((p) => `--project=${p}`), ...visual.mobile.specs]));
  }
  process.exit(code);
}

if (isMain(import.meta.url))
  try {
    main();
  } catch (error) {
    console.error(errorMessage(error));
    process.exit(1);
  }
