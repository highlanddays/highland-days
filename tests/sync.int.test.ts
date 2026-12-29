import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { memorySlug } from '../scripts/lib/sync.ts';

const tmp = mkdtempSync(join(tmpdir(), 'bb-sync-'));
const ID = ['-c', 'user.name=tes', '-c', 'user.email=tes@contoh.invalid', '-c', 'init.defaultBranch=main', '-c', 'core.autocrlf=false'];

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', [...ID, ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function device(name: string): { dir: string; run: (command?: string) => string } {
  const dir = join(tmp, name, 'Highland Days');
  git(tmp, 'clone', '-q', join(tmp, 'origin.git'), dir);
  for (const [key, value] of [
    ['user.name', 'tes'],
    ['user.email', 'tes@contoh.invalid'],
    ['core.autocrlf', 'false'],
  ] as const)
    git(dir, 'config', '--local', key, value);
  const env = {
    ...process.env,
    CLAUDE_CONFIG_DIR: join(tmp, name, '.claude'),
    BB_MEMORY_URL: join(tmp, 'memori.git'),
    BB_SECRETS_URL: join(tmp, 'rahasia.git'),
    BB_SECRETS_DIR: join(tmp, name, 'rahasia'),
  };
  return {
    dir,
    run: (command = 'start') =>
      spawnSync('node', [join(dir, 'scripts', 'sync.ts'), command], { cwd: dir, env, encoding: 'utf8', input: '' }).stdout,
  };
}

const branchOf = (dir: string) => git(dir, 'rev-parse', '--abbrev-ref', 'HEAD');
const memoryOf = (name: string, root: string) => join(tmp, name, '.claude', 'projects', memorySlug(root), 'memory');

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe('sinkron 2 perangkat (repo Git lokal, tanpa GitHub)', () => {
  const seed = join(tmp, 'seed');
  mkdirSync(seed);
  git(seed, 'init', '-q');
  cpSync(join(process.cwd(), 'scripts'), join(seed, 'scripts'), { recursive: true });
  writeFileSync(
    join(seed, '.gitignore'),
    'node_modules/\n.env.local\n/docs/\n/TODO.md\n/CHANGELOG.md\n/PROMPT.md\n/AGENTS.md\n/CLAUDE.md\n',
  );
  git(seed, 'add', '-A');
  git(seed, 'commit', '-q', '-m', 'awal');
  git(tmp, 'clone', '-q', '--bare', seed, join(tmp, 'origin.git'));
  git(tmp, 'init', '-q', '--bare', join(tmp, 'memori.git'));
  git(tmp, 'init', '-q', '--bare', join(tmp, 'rahasia.git'));
  const laptop = device('laptop');
  const pc = device('pc');

  it('laptop menyimpan kerja di tengah task → PC otomatis lanjut di branch itu', { timeout: 180_000 }, () => {
    writeFileSync(join(laptop.dir, 'TODO.md'), '- [~] **T-01** contoh\n');
    writeFileSync(join(laptop.dir, 'kode.ts'), 'export const a = 1;\n');
    expect(laptop.run('save')).toContain('feat/T-01');
    expect(git(laptop.dir, 'log', '-1', '--format=%s')).toContain('[skip ci]');
    const report = pc.run();
    expect(report).toContain('feat/T-01');
    expect(branchOf(pc.dir)).toBe('feat/T-01');
    expect(readFileSync(join(pc.dir, 'kode.ts'), 'utf8')).toContain('a = 1');
    expect(report).toContain('T-01');
  });

  it('PC menyelesaikan & merge ke main → laptop otomatis kembali ke main versi terbaru', { timeout: 180_000 }, () => {
    writeFileSync(join(pc.dir, 'kode.ts'), 'export const a = 2;\n');
    git(pc.dir, 'commit', '-q', '-am', 'selesai');
    git(pc.dir, 'push', '-q');
    git(pc.dir, 'checkout', '-q', 'main');
    git(pc.dir, 'merge', '-q', '--ff-only', 'feat/T-01');
    git(pc.dir, 'push', '-q', 'origin', 'main');
    laptop.run();
    expect(branchOf(laptop.dir)).toBe('main');
    expect(readFileSync(join(laptop.dir, 'kode.ts'), 'utf8')).toContain('a = 2');
  });

  it('perubahan lokal yang belum disimpan tidak pernah ditimpa', { timeout: 180_000 }, () => {
    writeFileSync(join(pc.dir, 'lain.ts'), 'export const b = 1;\n');
    git(pc.dir, 'add', '-A');
    git(pc.dir, 'commit', '-q', '-m', 'main maju');
    git(pc.dir, 'push', '-q', 'origin', 'main');
    writeFileSync(join(laptop.dir, 'kode.ts'), 'export const a = 99;\n');
    const report = laptop.run();
    expect(report).toContain('belum di-commit');
    expect(readFileSync(join(laptop.dir, 'kode.ts'), 'utf8')).toContain('a = 99');
    expect(existsSync(join(laptop.dir, 'lain.ts'))).toBe(false);
  });

  it('memori: dibuat di laptop → otomatis ada di PC; tambahan di PC → kembali ke laptop', { timeout: 180_000 }, () => {
    const mine = memoryOf('laptop', laptop.dir);
    mkdirSync(mine, { recursive: true });
    writeFileSync(join(mine, 'MEMORY.md'), '- [a](a.md)\n');
    laptop.run();
    pc.run();
    const theirs = memoryOf('pc', pc.dir);
    expect(readFileSync(join(theirs, 'MEMORY.md'), 'utf8')).toContain('[a]');
    writeFileSync(join(theirs, 'b.md'), 'catatan dari PC\n');
    pc.run();
    laptop.run();
    expect(readFileSync(join(mine, 'b.md'), 'utf8')).toContain('dari PC');
  });
  it(
    'dokumen rencana: dibuat di laptop → ada di PC tanpa masuk repo game; ubahan & hapusan ikut; bentrok tidak menimpa',
    { timeout: 300_000 },
    () => {
      const doc = (d: string) => join(d, 'docs', '10-dunia.md');
      mkdirSync(join(laptop.dir, 'docs'), { recursive: true });
      writeFileSync(doc(laptop.dir), 'rencana 1\n');
      laptop.run();
      expect(git(laptop.dir, 'status', '--porcelain')).not.toContain('docs');
      expect(existsSync(join(tmp, 'laptop', 'rahasia', 'rencana', 'docs', '10-dunia.md'))).toBe(true);
      expect(pc.run()).toContain('file rencana diperbarui');
      expect(readFileSync(doc(pc.dir), 'utf8')).toBe('rencana 1\n');
      expect(readFileSync(join(pc.dir, 'TODO.md'), 'utf8')).toContain('T-01');
      writeFileSync(doc(pc.dir), 'rencana 2\n');
      pc.run();
      laptop.run();
      expect(readFileSync(doc(laptop.dir), 'utf8')).toBe('rencana 2\n');
      rmSync(doc(laptop.dir));
      laptop.run();
      pc.run();
      expect(existsSync(doc(pc.dir))).toBe(false);
      writeFileSync(join(laptop.dir, 'CHANGELOG.md'), 'laptop\n');
      laptop.run();
      writeFileSync(join(pc.dir, 'CHANGELOG.md'), 'pc\n');
      expect(pc.run()).toContain('CHANGELOG.md di perangkat ini & di GitHub sama-sama berubah');
      expect(readFileSync(join(pc.dir, 'CHANGELOG.md'), 'utf8')).toBe('pc\n');
    },
  );
  it(
    '.env.local: dari laptop otomatis ke PC, ubahan di PC kembali ke laptop (meski ukuran & waktu ubah sama), bentrok tidak menimpa apa pun',
    { timeout: 90_000 },
    () => {
      const env = (d: string) => join(d, '.env.local');
      writeFileSync(env(laptop.dir), 'A=1\n');
      laptop.run();
      expect(git(laptop.dir, 'status', '--porcelain')).not.toContain('.env.local');
      pc.run();
      expect(readFileSync(env(pc.dir), 'utf8')).toBe('A=1\n');
      writeFileSync(env(pc.dir), 'A=2\n');
      const checkedOut = statSync(join(tmp, 'pc', 'rahasia', 'env.local'));
      utimesSync(env(pc.dir), checkedOut.atime, checkedOut.mtime);
      pc.run('save');
      laptop.run();
      expect(readFileSync(env(laptop.dir), 'utf8')).toBe('A=2\n');
      writeFileSync(env(laptop.dir), 'A=laptop\n');
      laptop.run();
      writeFileSync(env(pc.dir), 'A=pc\n');
      expect(pc.run()).toContain('sama-sama berubah');
      expect(readFileSync(env(pc.dir), 'utf8')).toBe('A=pc\n');
      expect(readFileSync(env(laptop.dir), 'utf8')).toBe('A=laptop\n');
    },
  );
});
