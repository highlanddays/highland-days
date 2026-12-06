#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installHooks } from './hooks.ts';
import { ROOT, errorMessage, isMain } from './lib/proc.ts';

export const GITLEAKS_VERSION = '8.30.1';
export const TOOLS_DIR = join(ROOT, '.tools');
const OS: Record<string, string> = { win32: 'windows', linux: 'linux', darwin: 'darwin' };
const CPU: Record<string, string> = { x64: 'x64', arm64: 'arm64' };
const BIN = process.platform === 'win32' ? 'gitleaks.exe' : 'gitleaks';

export function gitleaksAsset(platform: string, arch: string, version: string): string | null {
  const os = OS[platform];
  const cpu = CPU[arch];
  return os && cpu ? `gitleaks_${version}_${os}_${cpu}.${os === 'windows' ? 'zip' : 'tar.gz'}` : null;
}

export function parseChecksums(text: string): Record<string, string> {
  const sums: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})\s+\*?(\S+)$/i.exec(line.trim());
    if (match?.[1] && match[2]) sums[match[2]] = match[1].toLowerCase();
  }
  return sums;
}

export const gitleaksPath = (): string => join(TOOLS_DIR, 'gitleaks', BIN);

export function installedGitleaksVersion(): string | null {
  if (!existsSync(gitleaksPath())) return null;
  const out = spawnSync(gitleaksPath(), ['version'], { encoding: 'utf8' });
  return out.status === 0 ? out.stdout.trim().replace(/^v/, '') : null;
}

export async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`Gagal mengunduh ${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

export function extractCommand(archive: string, into: string, platform: NodeJS.Platform = process.platform): [string, string[]] {
  if (platform === 'win32') return [join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', archive, '-C', into]];
  if (archive.endsWith('.zip')) return ['unzip', ['-q', '-o', archive, '-d', into]];
  return ['tar', ['-xf', archive, '-C', into]];
}

export function extract(archive: string, into: string): void {
  const [command, args] = extractCommand(archive, into);
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Gagal mengekstrak ${archive}: ${result.stderr || (result.error?.message ?? '')}`);
}

export async function installGitleaks({ log = console.log } = {}): Promise<void> {
  if (installedGitleaksVersion() === GITLEAKS_VERSION) {
    log(`✅ gitleaks ${GITLEAKS_VERSION} sudah terpasang (.tools/gitleaks)`);
    return;
  }
  const asset = gitleaksAsset(process.platform, process.arch, GITLEAKS_VERSION);
  if (!asset) throw new Error(`Platform ${process.platform}/${process.arch} belum didukung untuk gitleaks`);
  const base = `https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}`;
  const work = mkdtempSync(join(tmpdir(), 'bb-gitleaks-'));
  try {
    log(`⬇️  Mengunduh ${asset} …`);
    const [archive, sums] = await Promise.all([
      download(`${base}/${asset}`),
      download(`${base}/gitleaks_${GITLEAKS_VERSION}_checksums.txt`),
    ]);
    const expected = parseChecksums(sums.toString('utf8'))[asset];
    const actual = createHash('sha256').update(archive).digest('hex');
    if (expected !== actual) throw new Error(`Checksum ${asset} TIDAK cocok (harap ${expected ?? '?'}, dapat ${actual}). Dibatalkan.`);
    log(`🔐 Checksum SHA-256 cocok (${actual.slice(0, 12)}…)`);
    writeFileSync(join(work, asset), archive);
    mkdirSync(join(work, 'out'));
    extract(join(work, asset), join(work, 'out'));
    mkdirSync(join(TOOLS_DIR, 'gitleaks'), { recursive: true });
    copyFileSync(join(work, 'out', BIN), gitleaksPath());
    if (process.platform !== 'win32') chmodSync(gitleaksPath(), 0o755);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  log(`✅ gitleaks ${installedGitleaksVersion() ?? '?'} terpasang di .tools/gitleaks`);
}

export const LIBKTX_VERSION = '4.4.2';
export const libktxAsset = (version: string): string => `KTX-Software-${version}-Web-libktx.zip`;
export const libktxDir = (): string => join(TOOLS_DIR, 'libktx');
const LIBKTX_FILES = ['libktx.js', 'libktx.wasm'];
const LIBKTX_STAMP = 'VERSION';

export function parseSha1(text: string): string | null {
  return /^([a-f0-9]{40})\b/i.exec(text.trim())?.[1]?.toLowerCase() ?? null;
}

export function installedLibktxVersion(): string | null {
  const ready = [...LIBKTX_FILES, LIBKTX_STAMP].every((f) => existsSync(join(libktxDir(), f)));
  return ready ? readFileSync(join(libktxDir(), LIBKTX_STAMP), 'utf8').trim() : null;
}

export async function installLibktx({ log = console.log } = {}): Promise<void> {
  if (installedLibktxVersion() === LIBKTX_VERSION) {
    log(`✅ libktx ${LIBKTX_VERSION} sudah terpasang (.tools/libktx)`);
    return;
  }
  const asset = libktxAsset(LIBKTX_VERSION);
  const url = `https://github.com/KhronosGroup/KTX-Software/releases/download/v${LIBKTX_VERSION}/${asset}`;
  const work = mkdtempSync(join(tmpdir(), 'bb-libktx-'));
  try {
    log(`⬇️  Mengunduh ${asset} …`);
    const [archive, sum] = await Promise.all([download(url), download(`${url}.sha1`)]);
    const expected = parseSha1(sum.toString('utf8'));
    const actual = createHash('sha1').update(archive).digest('hex');
    if (expected !== actual) throw new Error(`Checksum ${asset} TIDAK cocok (harap ${expected ?? '?'}, dapat ${actual}). Dibatalkan.`);
    log(`🔐 Checksum SHA-1 resmi cocok (${actual.slice(0, 12)}…)`);
    writeFileSync(join(work, asset), archive);
    mkdirSync(join(work, 'out'));
    extract(join(work, asset), join(work, 'out'));
    rmSync(libktxDir(), { recursive: true, force: true });
    mkdirSync(libktxDir(), { recursive: true });
    for (const file of LIBKTX_FILES) copyFileSync(join(work, 'out', file), join(libktxDir(), file));
    writeFileSync(join(libktxDir(), LIBKTX_STAMP), LIBKTX_VERSION);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  log(`✅ libktx ${LIBKTX_VERSION} terpasang di .tools/libktx (encoder KTX2 untuk npm run textures)`);
}

if (isMain(import.meta.url)) {
  installGitleaks()
    .then(() => installLibktx())
    .then(
      () => installHooks(),
      (error: unknown) => {
        console.error(`❌ ${errorMessage(error)}`);
        process.exit(1);
      },
    );
}
