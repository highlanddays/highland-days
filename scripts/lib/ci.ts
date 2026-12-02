export const SNAPSHOT_DIR = 'e2e/__screenshots__';
export const PROJECTS = ['desktop', 'android-landscape', 'iphone-landscape', 'android-portrait'] as const;
export const E2E_INFRA = [
  /^playwright\.config\.ts$/,
  /^e2e\/(fixtures|clock|chromium-args)\.ts$/,
  /^src\/testing\//,
  /^vite\.config\.ts$/,
  /^package(-lock)?\.json$/,
];
export const SMOKE_SPEC = 'e2e/smoke.spec.ts';

export interface Snapshot {
  spec: string;
  name: string;
  project: string;
  platform: string;
}

const SNAPSHOT_RE = new RegExp(`^${SNAPSHOT_DIR}/([^/]+)/(.+)-(${PROJECTS.join('|')})-(linux|darwin|win32(?:-[a-z0-9-]+)?)\\.png$`);

export const deviceSlug = (host: string): string =>
  host
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'pc';

export const snapshotOs = (platform: string, host: string): string => (platform === 'win32' ? `win32-${deviceSlug(host)}` : platform);

export function parseSnapshot(path: string): Snapshot | null {
  const m = SNAPSHOT_RE.exec(path.replaceAll('\\', '/'));
  if (!m) return null;
  const [, spec = '', name = '', project = '', platform = ''] = m;
  return { spec, name, project, platform };
}

export const isLinuxSnapshot = (path: string): boolean => parseSnapshot(path)?.platform === 'linux';

export function staleLinux(changed: readonly string[], linux: readonly string[]): string[] {
  const keep = new Set(changed.filter(isLinuxSnapshot));
  const looks = new Set(
    changed
      .map(parseSnapshot)
      .filter((s): s is Snapshot => s !== null && s.platform !== 'linux')
      .map((s) => `${s.spec}/${s.name}`),
  );
  return linux.filter((path) => {
    const s = parseSnapshot(path);
    return s !== null && s.platform === 'linux' && looks.has(`${s.spec}/${s.name}`) && !keep.has(path);
  });
}

export function staleDevice(times: ReadonlyMap<string, number>, os: string): string[] {
  const linux = new Map<string, number>();
  for (const [path, time] of times) {
    const s = parseSnapshot(path);
    if (s?.platform === 'linux') linux.set(`${s.spec}/${s.name}/${s.project}`, time);
  }
  return [...times]
    .filter(([path, time]) => {
      const s = parseSnapshot(path);
      if (s?.platform !== os) return false;
      const accepted = linux.get(`${s.spec}/${s.name}/${s.project}`);
      return accepted !== undefined && accepted > time;
    })
    .map(([path]) => path)
    .sort();
}

export function lastChanged(log: string): Map<string, number> {
  const times = new Map<string, number>();
  let time = 0;
  for (const line of log.split(/\r?\n/)) {
    if (/^\d+$/.test(line)) time = Number(line);
    else if (line && !times.has(line)) times.set(line, time);
  }
  return times;
}

export interface RecheckPlan {
  specs: string[];
  projects: string[];
}

export function recheckPlan(generated: readonly string[]): RecheckPlan {
  const shots = generated.map(parseSnapshot).filter((s): s is Snapshot => s !== null && s.platform === 'linux');
  return {
    specs: [...new Set(shots.map((s) => `e2e/${s.spec}`))].sort(),
    projects: [...new Set(shots.map((s) => s.project))].sort(),
  };
}

export type Reuse = { ok: true } | { ok: false; reason: string };

export function snapshotOnlyReuse(
  changed: readonly string[],
  committed: ReadonlyMap<string, string>,
  generated: ReadonlyMap<string, string>,
): Reuse {
  if (changed.length === 0) return { ok: false, reason: 'tidak ada perubahan' };
  const other = changed.find((path) => !isLinuxSnapshot(path));
  if (other) return { ok: false, reason: `bukan snapshot Linux: ${other}` };
  for (const path of changed) {
    const mine = committed.get(path);
    if (mine === undefined) return { ok: false, reason: `snapshot dihapus: ${path}` };
    if (generated.get(path) !== mine) return { ok: false, reason: `beda dengan hasil CI: ${path}` };
  }
  const missing = [...generated.keys()].find((path) => !changed.includes(path));
  if (missing) return { ok: false, reason: `hasil CI belum di-commit: ${missing}` };
  return { ok: true };
}

export type Affected = { all: true; reason: string } | { all: false; specs: string[] };

export function affectedSpecs(changed: readonly string[], specs: readonly string[], imported: readonly string[]): Affected {
  const files = changed.map((path) => path.replaceAll('\\', '/'));
  const infra = files.find((path) => E2E_INFRA.some((re) => re.test(path)));
  if (infra) return { all: true, reason: infra };
  const known = new Set(specs);
  const picked = new Set<string>([SMOKE_SPEC, ...imported]);
  for (const path of files) {
    if (known.has(path)) picked.add(path);
    const shot = parseSnapshot(path);
    if (shot) picked.add(`e2e/${shot.spec}`);
  }
  return { all: false, specs: [...picked].filter((spec) => known.has(spec)).sort() };
}

export function listedSpecs(list: string): string[] {
  const out = new Set<string>();
  for (const line of list.split(/\r?\n/)) {
    const m = /›\s+([^\s:]+\.spec\.ts):\d+/.exec(line);
    if (m?.[1]) out.add(`e2e/${m[1].replaceAll('\\', '/').replace(/^e2e\//, '')}`);
  }
  return [...out].sort();
}

export interface Run {
  id: number;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
}

export const greenRuns = (runs: readonly Run[], sha: string, self: string): Run[] =>
  runs.filter((run) => run.head_sha === sha && String(run.id) !== self && run.status === 'completed' && run.conclusion === 'success');
