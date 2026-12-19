#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  ENV_FILE,
  MAIN,
  MEMORY_REPO,
  PLAN_DIR,
  PLAN_PATHS,
  SECRETS_REPO,
  WIP_MESSAGE,
  activeTasks,
  decide,
  envAction,
  memoryPath,
  memorySlug,
  mirrorAction,
  type RepoState,
} from './lib/sync.ts';
import { ROOT, errorMessage, isMain, sh, type ShResult } from './lib/proc.ts';
import { GIT_HELPER, GITHUB_ACCOUNT, tryGithubToken } from './platform.ts';

const MEMORY_URL = process.env.BB_MEMORY_URL ?? `https://github.com/${GITHUB_ACCOUNT}/${MEMORY_REPO}.git`;
const SECRETS_URL = process.env.BB_SECRETS_URL ?? `https://github.com/${GITHUB_ACCOUNT}/${SECRETS_REPO}.git`;
const NET = { timeout: 60_000 };

const git = (args: string[], cwd = ROOT): ShResult => sh('git', args, { cwd, ...NET });
const out = (args: string[]): string => git(args).out;
const ok = (args: string[]): boolean => git(args).ok;

export function memoryDir(root = ROOT): string {
  const projects = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  const slug = memorySlug(root);
  const found = existsSync(projects) ? readdirSync(projects).find((name) => name.toLowerCase() === slug.toLowerCase()) : undefined;
  return join(projects, found ?? slug, 'memory');
}

function storeGit(args: string[], dir: string): ShResult {
  const name = out(['config', '--local', '--get', 'user.name']) || GITHUB_ACCOUNT;
  const email = out(['config', '--local', '--get', 'user.email']);
  const identity = email ? ['-c', `user.name=${name}`, '-c', `user.email=${email}`] : [];
  return sh(
    'git',
    [
      '-c',
      'core.autocrlf=false',
      '-c',
      'credential.https://github.com.helper=',
      '-c',
      `credential.https://github.com.helper=${GIT_HELPER}`,
      ...identity,
      ...args,
    ],
    { cwd: dir, ...NET },
  );
}

interface Store {
  dir: string;
  url: string;
  label: string;
  message: string;
  guard: () => string | null;
}

function storeCommit(store: Store): boolean {
  storeGit(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '.'], store.dir);
  storeGit(['add', '-A'], store.dir);
  if (storeGit(['diff', '--cached', '--quiet'], store.dir).ok) return false;
  return storeGit(['commit', '-q', '-m', `${store.message}: ${new Date().toISOString().slice(0, 16)}`], store.dir).ok;
}

function storePush(store: Store): string | null {
  const ahead = storeGit(['rev-list', '--count', '@{u}..HEAD'], store.dir);
  if (ahead.ok && ahead.out === '0') return null;
  const blocked = store.guard();
  if (blocked) return blocked;
  return storeGit(['push', '-q', '-u', 'origin', 'HEAD:main'], store.dir).ok
    ? null
    : `⚠️ ${store.label} gagal di-push ke GitHub (dicoba lagi di sinkron berikutnya)`;
}

function storeSync(store: Store, before: () => void = () => undefined): string[] {
  const { dir, url, label } = store;
  const notes: string[] = [];
  if (!existsSync(dir) || readdirSync(dir).length === 0) {
    mkdirSync(dirname(dir), { recursive: true });
    const r = storeGit(['clone', '-q', '-c', 'core.autocrlf=false', url, dir], dirname(dir));
    if (!r.ok) return [`⚠️ ${label} gagal diambil: ${r.err.split('\n')[0] ?? ''}`];
    notes.push(`📥 ${label} diambil dari GitHub`);
  } else if (!existsSync(join(dir, '.git'))) {
    storeGit(['init', '-q', '-b', 'main'], dir);
    storeGit(['remote', 'add', 'origin', url], dir);
    storeGit(['fetch', '-q', 'origin'], dir);
    if (storeGit(['rev-parse', '--verify', '-q', 'origin/main'], dir).ok)
      return [`❗ ${label} lokal belum pernah disinkron, tapi GitHub sudah berisi: perlu digabung (minta Claude menggabungkannya)`];
  } else {
    storeCommit(store);
    if (!storeGit(['fetch', '-q', 'origin'], dir).ok) return [`⚠️ ${label} tidak bisa dicek ke GitHub (offline?)`];
    if (storeGit(['rev-parse', '--verify', '-q', 'origin/main'], dir).ok) {
      const head = storeGit(['rev-parse', '-q', 'HEAD'], dir).out;
      const born = storeGit(['rev-parse', '--verify', '-q', 'HEAD'], dir).ok;
      const merged = born ? storeGit(['rebase', '-q', 'origin/main'], dir) : storeGit(['checkout', '-q', '-B', 'main', 'origin/main'], dir);
      if (!merged.ok) {
        storeGit(['rebase', '--abort'], dir);
        return [`❗ ${label} di perangkat ini & GitHub sama-sama berubah dan bentrok: perlu digabung manual`];
      }
      if (storeGit(['rev-parse', '-q', 'HEAD'], dir).out !== head) {
        storeGit(['rm', '-r', '-q', '--cached', '.'], dir);
        storeGit(['reset', '-q', '--hard'], dir);
      }
    }
  }
  before();
  storeCommit(store);
  const failed = storePush(store);
  if (failed) notes.push(failed);
  return notes;
}

const MEMORY: Store = { dir: memoryDir(), url: MEMORY_URL, label: 'Memori Claude', message: 'memori', guard: privateGuard(MEMORY_URL) };

export const syncMemory = (store: Store = MEMORY): string[] => storeSync(store);

export function secretsDir(): string {
  return process.env.BB_SECRETS_DIR ?? join(homedir(), '.highland-days', 'rahasia');
}

function privateGuard(url: string): () => string | null {
  return () => {
    if (!url.startsWith('https://github.com/')) return null;
    const slug = url.replace('https://github.com/', '').replace(/\.git$/, '');
    const r = sh('gh', ['api', `repos/${slug}`, '--jq', '.private'], { env: { ...process.env, GH_TOKEN: tryGithubToken() ?? '' }, ...NET });
    return r.ok && r.out === 'true' ? null : `❗ Repo ${slug} tidak terbukti private: .env.local & dokumen rencana TIDAK di-push`;
  };
}

const hashOf = (path: string): string | null => (existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : null);

function planFiles(base: string): string[] {
  const found: string[] = [];
  const walk = (rel: string) => {
    const full = join(base, rel);
    if (!existsSync(full)) return;
    if (statSync(full).isDirectory()) for (const name of readdirSync(full)) walk(`${rel}/${name}`);
    else found.push(rel);
  };
  for (const path of PLAN_PATHS) walk(path);
  return found;
}

function place(from: string, to: string): void {
  if (!existsSync(from)) {
    rmSync(to, { force: true });
    return;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

function mirrorPlan(dir: string): string[] {
  const repo = join(dir, PLAN_DIR);
  const lastFile = join(dir, '.git', 'bb-plan-last.json');
  const last = existsSync(lastFile) ? (JSON.parse(readFileSync(lastFile, 'utf8')) as Record<string, string>) : {};
  const next: Record<string, string> = {};
  const notes: string[] = [];
  let pulled = 0;
  for (const rel of new Set([...planFiles(ROOT), ...planFiles(repo)])) {
    const project = join(ROOT, rel);
    const copy = join(repo, rel);
    const before = last[rel] ?? null;
    const action = mirrorAction(hashOf(project), hashOf(copy), before);
    if (action === 'conflict') {
      notes.push(`❗ ${rel} di perangkat ini & di GitHub sama-sama berubah: tidak ada yang ditimpa, perlu dipilih manual`);
      if (before) next[rel] = before;
      continue;
    }
    if (action === 'toProject') {
      place(copy, project);
      pulled++;
    } else if (action === 'toRepo') place(project, copy);
    const now = hashOf(copy);
    if (now) next[rel] = now;
  }
  writeFileSync(lastFile, JSON.stringify(next));
  if (pulled > 0) notes.push(`📄 ${String(pulled)} file rencana diperbarui dari GitHub`);
  return notes;
}

export function syncSecrets(): string[] {
  const dir = secretsDir();
  const store: Store = {
    dir,
    url: SECRETS_URL,
    label: 'Rahasia (.env.local & rencana)',
    message: 'rahasia',
    guard: privateGuard(SECRETS_URL),
  };
  const project = join(ROOT, '.env.local');
  const copy = join(dir, ENV_FILE);
  const lastFile = join(dir, '.git', 'bb-env-last');
  const notes: string[] = [];
  const result = storeSync(store, () => {
    const last = existsSync(lastFile) ? readFileSync(lastFile, 'utf8').trim() : null;
    const action = envAction(hashOf(project), hashOf(copy), last);
    if (action === 'toProject') {
      copyFileSync(copy, project);
      notes.push('🔑 .env.local diperbarui dari GitHub');
    } else if (action === 'toRepo') {
      copyFileSync(project, copy);
      storeGit(['rm', '--cached', '-q', '--ignore-unmatch', '--', ENV_FILE], dir);
    } else if (action === 'conflict')
      notes.push('❗ .env.local di perangkat ini & di GitHub sama-sama berubah: tidak ada yang ditimpa, perlu dipilih manual');
    if (existsSync(join(dir, '.git'))) notes.push(...mirrorPlan(dir));
  });
  const final = hashOf(copy);
  if (final && existsSync(join(dir, '.git'))) writeFileSync(lastFile, final);
  return [...result.filter((n) => !n.startsWith('📥')), ...notes];
}

function counts(range: string): { ahead: number; behind: number } | null {
  const r = git(['rev-list', '--left-right', '--count', range]);
  if (!r.ok) return null;
  const [ahead = 0, behind = 0] = r.out.split(/\s+/).map(Number);
  return { ahead, behind };
}

function state(): RepoState {
  const branch = out(['rev-parse', '--abbrev-ref', 'HEAD']);
  const dirty = out(['status', '--porcelain']).split('\n').filter(Boolean).length;
  const remotes = out(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin'])
    .split('\n')
    .filter((ref) => ref.startsWith('origin/') && ref !== 'origin/HEAD' && ref !== `origin/${MAIN}`);
  const wip = remotes
    .filter((ref) => !ok(['merge-base', '--is-ancestor', ref, `origin/${MAIN}`]))
    .map((ref) => ref.slice('origin/'.length));
  return {
    branch,
    dirty,
    upstream: counts('HEAD...@{u}'),
    merged: ok(['merge-base', '--is-ancestor', 'HEAD', `origin/${MAIN}`]),
    mainBehind: counts(`${MAIN}...origin/${MAIN}`)?.behind ?? 0,
    wip,
  };
}

function apply(steps: ReturnType<typeof decide>): string[] {
  const notes: string[] = [];
  for (const step of steps) {
    if (step.kind === 'note') notes.push(step.text);
    else if (step.kind === 'pull') {
      const r = git(['merge', '--ff-only', '-q', '@{u}']);
      notes.push(
        r.ok
          ? `⬇️ ${out(['rev-parse', '--abbrev-ref', 'HEAD'])} diperbarui dari GitHub`
          : `❗ Gagal memperbarui: ${r.err.split('\n')[0] ?? ''}`,
      );
    } else if (step.kind === 'main') {
      const r = git(['checkout', '-q', MAIN]);
      const ff = r.ok && git(['merge', '--ff-only', '-q', `origin/${MAIN}`]).ok;
      notes.push(ff ? `⬇️ Pindah ke ${MAIN} versi terbaru` : `❗ Gagal pindah ke ${MAIN}`);
    } else {
      const local = ok(['rev-parse', '--verify', '-q', `refs/heads/${step.branch}`]);
      const r = local ? git(['checkout', '-q', step.branch]) : git(['checkout', '-q', '-t', `origin/${step.branch}`]);
      if (r.ok && local) git(['merge', '--ff-only', '-q', `origin/${step.branch}`]);
      notes.push(r.ok ? `🔀 Lanjut di branch kerja ${step.branch} (disimpan dari perangkat lain)` : `❗ Gagal pindah ke ${step.branch}`);
    }
  }
  return notes;
}

export function start(): string[] {
  const notes: string[] = [];
  if (!git(['fetch', '-q', '--prune', 'origin']).ok)
    notes.push('⚠️ Tidak bisa menghubungi GitHub (offline?): repo lokal belum dicek terhadap versi terbaru');
  else notes.push(...apply(decide(state())));
  notes.push(...syncMemory(), ...syncSecrets());
  const todo = join(ROOT, 'TODO.md');
  const tasks = existsSync(todo) ? activeTasks(readFileSync(todo, 'utf8')) : [];
  const branch = out(['rev-parse', '--abbrev-ref', 'HEAD']);
  notes.push(`📍 Branch ${branch}${tasks.length ? ` · task sedang dikerjakan: ${tasks.join(', ')}` : ' · tidak ada task [~]'}`);
  return notes;
}

export function save(): string[] {
  const notes = [...syncMemory(), ...syncSecrets()];
  let branch = out(['rev-parse', '--abbrev-ref', 'HEAD']);
  const dirty = out(['status', '--porcelain']).length > 0;
  if (dirty) {
    if (branch === MAIN) {
      const todo = join(ROOT, 'TODO.md');
      const [task] = existsSync(todo) ? activeTasks(readFileSync(todo, 'utf8')) : [];
      branch = task ? `feat/${task}` : `wip/${new Date().toISOString().slice(0, 10)}`;
      if (!git(['checkout', '-q', '-b', branch]).ok && !git(['checkout', '-q', branch]).ok)
        return [...notes, `❗ Gagal membuat branch ${branch}`];
    }
    git(['add', '-A']);
    const c = git(['commit', '-q', '-m', WIP_MESSAGE]);
    if (!c.ok) return [...notes, `❗ Gagal commit simpanan: ${(c.err || c.out).split('\n').slice(-2).join(' ')}`];
    notes.push(`💾 Perubahan disimpan sebagai commit WIP di ${branch}`);
  }
  const ahead = counts('HEAD...@{u}');
  if (ahead === null || ahead.ahead > 0) {
    const p = git(['push', '-q', '-u', 'origin', branch]);
    notes.push(
      p.ok ? `⬆️ ${branch} di-push ke GitHub, aman dilanjutkan di perangkat lain` : `❗ Push gagal: ${p.err.split('\n')[0] ?? ''}`,
    );
  } else if (!dirty) notes.push('✅ Tidak ada yang perlu disimpan, semua sudah di GitHub');
  return notes;
}

function memoryHook(): string[] {
  const input = readFileSync(0, 'utf8');
  const file = (JSON.parse(input || '{}') as { tool_input?: { file_path?: string } }).tool_input?.file_path ?? '';
  if (!file || !memoryPath(file, MEMORY.dir) || !existsSync(join(MEMORY.dir, '.git'))) return [];
  if (!storeCommit(MEMORY)) return [];
  const failed = storePush(MEMORY);
  return failed ? [failed] : [];
}

if (isMain(import.meta.url)) {
  const command = process.argv[2] ?? 'start';
  try {
    const notes = command === 'save' ? save() : command === 'memory' ? memoryHook() : command === 'rencana' ? syncSecrets() : start();
    if (notes.length) console.log(`🔄 Sinkron 2 perangkat\n${notes.map((n) => `- ${n}`).join('\n')}`);
  } catch (error) {
    console.log(`⚠️ Sinkron gagal: ${errorMessage(error)}`);
  }
}
