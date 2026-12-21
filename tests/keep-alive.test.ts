import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CI_SECRETS } from '../scripts/setup.ts';

const workflow = readFileSync('.github/workflows/keep-alive.yml', 'utf8');
const migration = readFileSync('supabase/migrations/003_keep_alive.sql', 'utf8');

describe('keep-alive Supabase (P5-11a)', () => {
  it('workflow hanya memakai secret yang diisi otomatis oleh npm run setup', () => {
    const used = [...workflow.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(CI_SECRETS).toContain(name);
  });

  it('terjadwal paling jarang tiap 3 hari (Supabase gratis di-pause setelah 7 hari) & bisa dijalankan manual', () => {
    const cron = /cron: '([^']+)'/.exec(workflow)?.[1] ?? '';
    const day = cron.split(' ')[2] ?? '';
    const every = day === '*' ? 1 : Number(/^\*\/(\d+)$/.exec(day)?.[1] ?? Infinity);
    expect(every).toBeLessThanOrEqual(3);
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toContain('/rest/v1/rpc/keep_alive');
    expect(workflow).toContain('--fail-with-body');
  });

  it('fungsi keep_alive hanya membaca jam server dan boleh dipanggil anon', () => {
    expect(migration).toContain('create function public.keep_alive() returns timestamptz');
    expect(migration).toContain('select now()');
    expect(migration).toContain('security invoker');
    expect(migration).toContain('grant execute on function public.keep_alive() to anon');
  });
});
