export const MAIN = 'main';
export const MEMORY_REPO = 'highland-days-memori';
export const SECRETS_REPO = 'highland-days-rahasia';
export const ENV_FILE = 'env.local';
export const WIP_MESSAGE = 'wip: simpan sebelum pindah perangkat [skip ci]';

export interface RepoState {
  branch: string;
  dirty: number;
  upstream: { ahead: number; behind: number } | null;
  merged: boolean;
  mainBehind: number;
  wip: string[];
}

export type Step = { kind: 'pull' } | { kind: 'main' } | { kind: 'switch'; branch: string } | { kind: 'note'; text: string };

export function decide(s: RepoState): Step[] {
  const steps: Step[] = [];
  if (s.dirty > 0) {
    steps.push({
      kind: 'note',
      text: `⚠️ ${String(s.dirty)} file belum di-commit di branch ${s.branch}: lanjutkan di sini, atau simpan dulu (npm run sync:save) sebelum pindah perangkat`,
    });
    if (s.wip.some((b) => b !== s.branch))
      steps.push({
        kind: 'note',
        text: `ℹ️ Ada branch kerja lain di GitHub: ${s.wip.join(', ')} (tidak dipindah karena ada perubahan lokal)`,
      });
    return steps;
  }
  if (s.upstream && s.upstream.ahead > 0)
    steps.push({ kind: 'note', text: `⚠️ ${String(s.upstream.ahead)} commit di ${s.branch} belum di-push` });
  if (s.upstream && s.upstream.ahead > 0 && s.upstream.behind > 0) {
    steps.push({
      kind: 'note',
      text: `❗ ${s.branch} bercabang dari versi GitHub (lokal & GitHub sama-sama punya commit baru): perlu digabung manual`,
    });
    return steps;
  }
  if (s.upstream && s.upstream.behind > 0) steps.push({ kind: 'pull' });
  const onMain = s.branch === MAIN;
  const finished = !onMain && s.merged && s.upstream !== null && s.upstream.ahead === 0;
  if (finished) steps.push({ kind: 'main' });
  if (onMain && !s.upstream && s.mainBehind > 0) steps.push({ kind: 'main' });
  if (onMain || finished) {
    const [only, ...rest] = s.wip;
    if (only && rest.length === 0) steps.push({ kind: 'switch', branch: only });
    else if (only)
      steps.push({
        kind: 'note',
        text: `ℹ️ Beberapa branch kerja belum selesai di GitHub: ${s.wip.join(', ')}; pilih yang mau dilanjutkan`,
      });
  }
  return steps;
}

export const memorySlug = (root: string): string => root.replace(/[^A-Za-z0-9]/g, '-');

export function activeTasks(todo: string): string[] {
  return todo
    .split(/\r?\n/)
    .map((line) => /^- \[~\] \*\*([A-Z0-9a-z-]+)\*\*/.exec(line)?.[1])
    .filter((id): id is string => Boolean(id));
}

export function memoryPath(file: string, dir: string): boolean {
  const norm = (p: string) => p.replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '');
  return norm(file).startsWith(`${norm(dir)}/`);
}

export type EnvAction = 'none' | 'toProject' | 'toRepo' | 'conflict';

export function envAction(project: string | null, repo: string | null, last: string | null): EnvAction {
  if (project === repo) return 'none';
  if (project === null) return 'toProject';
  if (repo === null) return 'toRepo';
  if (project === last) return 'toProject';
  if (repo === last) return 'toRepo';
  return 'conflict';
}

export const PLAN_PATHS = ['docs', 'TODO.md', 'CHANGELOG.md', 'PROMPT.md', 'AGENTS.md', 'CLAUDE.md'] as const;
export const PLAN_DIR = 'rencana';

export function mirrorAction(project: string | null, repo: string | null, last: string | null): EnvAction {
  if (project === repo) return 'none';
  if (last !== null && project === last) return 'toProject';
  if (last !== null && repo === last) return 'toRepo';
  if (last === null && repo === null) return 'toRepo';
  if (last === null && project === null) return 'toProject';
  return 'conflict';
}
