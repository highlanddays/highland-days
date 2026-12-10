import { appendFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readEnvFile } from './lib/env.ts';
import { ROOT, errorMessage, isMain, sh } from './lib/proc.ts';

export const CDN = {
  project: 'highland-days-aset',
  productionBranch: 'main',
  wrangler: '4.172.1',
  stage: '.assets-cdn',
  maxAge: 31536000,
} as const;

export type Target = 'production' | 'preview';

export const headersFile = (maxAge: number = CDN.maxAge): string =>
  [
    '/assets/*',
    '  Access-Control-Allow-Origin: *',
    `  Cache-Control: public, max-age=${String(maxAge)}, immutable`,
    '  X-Content-Type-Options: nosniff',
    '',
  ].join('\n');

export const stableOrigin = (project: string = CDN.project): string => `https://${project}.pages.dev`;

export function deployedUrl(output: string, project: string = CDN.project): string | null {
  const escaped = project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`https://[a-z0-9-]+\\.${escaped}\\.pages\\.dev`).exec(output)?.[0] ?? null;
}

export const originFor = (target: Target, url: string, project: string = CDN.project): string =>
  target === 'production' ? stableOrigin(project) : url;

export const branchFor = (target: Target): string => (target === 'production' ? CDN.productionBranch : 'preview');

interface Credentials {
  token: string;
  account: string;
}

function credentials(): Credentials {
  const local = readEnvFile(join(ROOT, '.env.local'));
  const token = process.env.CLOUDFLARE_API_TOKEN ?? local.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? local.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) throw new Error('CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID wajib diisi');
  return { token, account };
}

async function api<T>(c: Credentials, path: string, method = 'GET', body?: unknown): Promise<T | null> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${c.account}/pages/projects${path}`, {
    method,
    headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (r.status === 404) return null;
  const json = (await r.json()) as { success: boolean; result: T; errors?: { message: string }[] };
  if (!json.success) throw new Error(`${method} pages${path} → ${json.errors?.map((e) => e.message).join('; ') ?? String(r.status)}`);
  return json.result;
}

async function ensureProject(c: Credentials): Promise<string | null> {
  const found = await api<{ canonical_deployment?: { id: string } | null }>(c, `/${CDN.project}`);
  if (found) return found.canonical_deployment?.id ?? null;
  await api(c, '', 'POST', { name: CDN.project, production_branch: CDN.productionBranch });
  return null;
}

const npxCli = (): string =>
  process.platform === 'win32'
    ? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js')
    : join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js');

function stage(): string {
  const dir = join(ROOT, CDN.stage);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(join(ROOT, 'public', 'assets'), join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, '_headers'), headersFile());
  return dir;
}

function output(values: Record<string, string>): void {
  const file = process.env.GITHUB_OUTPUT;
  for (const [k, v] of Object.entries(values)) {
    console.log(`${k}=${v}`);
    if (file) appendFileSync(file, `${k}=${v}\n`);
  }
}

async function deploy(target: Target): Promise<void> {
  const c = credentials();
  const previous = await ensureProject(c);
  const dir = stage();
  const sha = process.env.GITHUB_SHA ?? sh('git', ['rev-parse', 'HEAD']).out.trim();
  const run = sh(
    process.execPath,
    [
      npxCli(),
      '--yes',
      `wrangler@${CDN.wrangler}`,
      'pages',
      'deploy',
      CDN.stage,
      `--project-name=${CDN.project}`,
      `--branch=${branchFor(target)}`,
      `--commit-hash=${sha}`,
      '--commit-dirty=true',
    ],
    { env: { ...process.env, CLOUDFLARE_API_TOKEN: c.token, CLOUDFLARE_ACCOUNT_ID: c.account }, timeout: 900_000 },
  );
  rmSync(dir, { recursive: true, force: true });
  const url = deployedUrl(`${run.out}\n${run.err}`);
  if (!run.ok || !url) throw new Error(`wrangler pages deploy gagal\n${run.err.slice(-2000)}`);
  output({ origin: originFor(target, url), url, previous: previous ?? '' });
}

async function rollback(id: string): Promise<void> {
  if (!id) throw new Error('ID deploy aset sebelumnya kosong');
  await api(credentials(), `/${CDN.project}/deployments/${id}/rollback`, 'POST');
  console.log(`Aset CDN di-rollback ke ${id}`);
}

async function main(): Promise<void> {
  const [command, arg = ''] = process.argv.slice(2);
  if (command === 'deploy' && (arg === 'production' || arg === 'preview')) return deploy(arg);
  if (command === 'rollback') return rollback(arg);
  throw new Error('Pemakaian: node scripts/assets-cdn.ts deploy <production|preview> | rollback <id>');
}

if (isMain(import.meta.url))
  main().catch((error: unknown) => {
    console.error(errorMessage(error));
    process.exitCode = 1;
  });
