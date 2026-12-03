import { describe, expect, it } from 'vitest';
import { buildHash } from '../scripts/build-test.ts';

describe('buildHash: build tes dipakai ulang hanya kalau sumbernya sama persis', () => {
  const files = new Map([
    ['src/a.ts', 'a'],
    ['public/x.png', 'x'],
  ]);
  const read = (m: Map<string, string>) => (path: string) => (m.has(path) ? Buffer.from(m.get(path) ?? '') : null);

  it('urutan daftar file tidak berpengaruh', () => {
    expect(buildHash(['src/a.ts', 'public/x.png'], read(files))).toBe(buildHash(['public/x.png', 'src/a.ts'], read(files)));
  });

  it('isi, nama, tambah, atau hapus file mengubah hash', () => {
    const base = buildHash([...files.keys()], read(files));
    expect(buildHash([...files.keys()], read(new Map([...files, ['src/a.ts', 'b']])))).not.toBe(base);
    expect(
      buildHash(
        ['src/b.ts', 'public/x.png'],
        read(
          new Map([
            ['src/b.ts', 'a'],
            ['public/x.png', 'x'],
          ]),
        ),
      ),
    ).not.toBe(base);
    expect(buildHash([...files.keys(), 'src/c.ts'], read(new Map([...files, ['src/c.ts', '']])))).not.toBe(base);
    expect(buildHash([...files.keys(), '.env.local'], read(files))).toBe(base);
  });
});
