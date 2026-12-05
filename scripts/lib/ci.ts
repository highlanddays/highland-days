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
  const others = new Map<string, number>();
  for (const [path, time] of times) {
    const s = parseSnapshot(path);
    if (!s || s.platform === os || !s.platform.startsWith('win32')) continue;
    const key = `${s.spec}/${s.name}`;
    others.set(key, Math.max(time, others.get(key) ?? 0));
  }
  return [...times]
    .filter(([path, time]) => {
      const s = parseSnapshot(path);
      return s?.platform === os && (others.get(`${s.spec}/${s.name}`) ?? 0) > time;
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

export const isInert = (path: string): boolean => {
  const file = path.replaceAll('\\', '/');
  const shot = parseSnapshot(file);
  if (shot) return shot.platform !== 'linux';
  return file.endsWith('.md') && !/^(src|public|e2e)\//.test(file);
};

export type Reuse = { ok: true; mode: 'skip' | 'light' } | { ok: false; reason: string };

export function reuseVerdict(
  changed: readonly string[],
  committed: ReadonlyMap<string, string>,
  generated: ReadonlyMap<string, string>,
): Reuse {
  if (changed.length === 0) return { ok: false, reason: 'tidak ada perubahan' };
  const other = changed.find((path) => !isLinuxSnapshot(path) && !isInert(path));
  if (other) return { ok: false, reason: `bukan snapshot Linux atau dokumen: ${other}` };
  for (const path of changed.filter(isLinuxSnapshot)) {
    const mine = committed.get(path);
    if (mine === undefined) return { ok: false, reason: `snapshot dihapus: ${path}` };
    if (generated.get(path) !== mine) return { ok: false, reason: `beda dengan hasil CI: ${path}` };
  }
  const missing = [...generated.keys()].find((path) => !changed.includes(path));
  if (missing) return { ok: false, reason: `hasil CI belum di-commit: ${missing}` };
  return { ok: true, mode: changed.every(isLinuxSnapshot) ? 'skip' : 'light' };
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

export const VISUAL = [/^src\/(render|world|scenes|ui|engine|entities|content|config)\//, /^public\//, /^index\.html$/, /\.css$/];

export interface ProjectRun {
  projects: string[];
  specs: string[];
}

export interface VisualPlan {
  desktop: string[];
  mobile: ProjectRun | null;
}

export function visualPlan(changed: readonly string[], snapshots: readonly string[], os: string): VisualPlan | null {
  if (!changed.some((path) => VISUAL.some((re) => re.test(path.replaceAll('\\', '/'))))) return null;
  const shots = snapshots.map(parseSnapshot).filter((s): s is Snapshot => s !== null && s.platform === os);
  const onDesktop = new Set(shots.filter((s) => s.project === 'desktop').map((s) => `${s.spec}/${s.name}`));
  const mobile = shots.filter((s) => s.project !== 'desktop' && !onDesktop.has(`${s.spec}/${s.name}`));
  const sorted = (items: Iterable<string>) => [...new Set(items)].sort();
  return {
    desktop: sorted(shots.filter((s) => s.project === 'desktop').map((s) => `e2e/${s.spec}`)),
    mobile:
      mobile.length === 0 ? null : { projects: sorted(mobile.map((s) => s.project)), specs: sorted(mobile.map((s) => `e2e/${s.spec}`)) },
  };
}

interface JsonResult {
  stdout?: { text?: string }[];
}

interface JsonSpec {
  file: string;
  line: number;
  tests: { projectName: string; results: JsonResult[] }[];
}

export interface JsonSuite {
  specs?: JsonSpec[];
  suites?: JsonSuite[];
}

export interface Created {
  path: string;
  location: string;
  project: string;
}

const CREATED_RE = /A snapshot doesn't exist at (.+?), writing actual\./g;

export function createdSnapshots(report: { suites?: JsonSuite[] }): Created[] {
  const out = new Map<string, Created>();
  const walk = (suite: JsonSuite) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests)
        for (const result of test.results)
          for (const chunk of result.stdout ?? [])
            for (const m of (chunk.text ?? '').matchAll(CREATED_RE)) {
              const path = (m[1] ?? '').replaceAll('\\', '/');
              const file = spec.file.replaceAll('\\', '/').replace(/^e2e\//, '');
              out.set(path, { path, location: `e2e/${file}:${String(spec.line)}`, project: test.projectName });
            }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return [...out.values()];
}

interface TimedSuite {
  title?: string;
  specs?: { title: string; tests: { projectName: string; results?: { duration?: number; status?: string }[] }[] }[];
  suites?: TimedSuite[];
}

export interface TimedTest {
  key: string;
  duration: number | null;
}

export function timedTests(report: { suites?: TimedSuite[] }): TimedTest[] {
  const out: TimedTest[] = [];
  const walk = (suite: TimedSuite, path: string[]) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests) {
        const passed = (test.results ?? []).filter((r) => r.status === 'passed' || r.status === 'skipped');
        const last = passed.at(-1);
        out.push({
          key: [`[${test.projectName}]`, ...path, spec.title].join(' › '),
          duration: last?.duration ?? null,
        });
      }
    for (const child of suite.suites ?? []) walk(child, [...path, child.title ?? '']);
  };
  for (const file of report.suites ?? []) walk(file, [(file.title ?? '').replaceAll('\\', '/')]);
  return out;
}

export function mergeDurations(old: Readonly<Record<string, number>>, runs: readonly TimedTest[]): Record<string, number> {
  const out: Record<string, number> = { ...old };
  for (const t of runs) if (t.duration !== null) out[t.key] = Math.max(100, Math.round(t.duration / 100) * 100);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

export function planShards(keys: readonly string[], durations: Readonly<Record<string, number>>, total: number): string[][] {
  const known = Object.values(durations).sort((a, b) => a - b);
  const fallback = known[Math.floor(known.length / 2)] ?? 1000;
  const cost = (key: string) => durations[key] ?? fallback;
  const shards = Array.from({ length: total }, () => ({ load: 0, keys: [] as string[] }));
  for (const key of [...new Set(keys)].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    const lightest = shards.reduce((min, s) => (s.load < min.load ? s : min));
    lightest.keys.push(key);
    lightest.load += cost(key);
  }
  return shards.map((s) => s.keys.sort());
}
