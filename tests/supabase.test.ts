import { describe, expect, it } from 'vitest';
import { SUPABASE_API, SupabaseApi, keysFrom, passwordFrom, projectEnv, projectUrl, waitReady } from '../scripts/lib/supabase.ts';

describe('setup Supabase (P5-01)', () => {
  it('kunci anon & service role dibaca dari daftar kunci API, kunci kosong ditolak', () => {
    expect(
      keysFrom([
        { name: 'anon', api_key: 'eyA' },
        { name: 'service_role', api_key: 'eyS' },
        { name: 'publishable', api_key: 'sb_p' },
      ]),
    ).toEqual({ anon: 'eyA', service: 'eyS' });
    expect(keysFrom([{ name: 'anon', api_key: 'eyA' }])).toBeNull();
    expect(
      keysFrom([
        { name: 'anon', api_key: null },
        { name: 'service_role', api_key: 'x' },
      ]),
    ).toBeNull();
  });

  it('env project: URL sama untuk server & klien, service role tidak pernah berawalan VITE_', () => {
    const env = projectEnv('abc', { anon: 'A', service: 'S' });
    expect(env).toMatchObject({
      SUPABASE_URL: projectUrl('abc'),
      VITE_SUPABASE_URL: 'https://abc.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'A',
    });
    const secret = Object.entries(env).filter(([, v]) => v === 'S');
    expect(secret).toHaveLength(1);
    expect(secret[0]?.[0].startsWith('VITE_')).toBe(false);
  });

  it('password database 32 karakter alfanumerik dari byte acak, byte bias dibuang', () => {
    const bytes = Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 256);
    const pass = passwordFrom(bytes);
    expect(pass).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(() => passwordFrom(new Uint8Array(40).fill(250))).toThrow();
  });

  it('API memakai token Bearer & melempar galat berisi status HTTP tanpa isi token', async () => {
    const calls: { url: string; auth: string | null; method: string }[] = [];
    const fake = ((url: string, init: RequestInit) => {
      calls.push({ url, auth: new Headers(init.headers).get('Authorization'), method: init.method ?? 'GET' });
      return Promise.resolve(
        url.endsWith('/organizations') ? new Response('[{"id":"o1","name":"x"}]') : new Response('nope', { status: 403 }),
      );
    }) as typeof fetch;
    const api = new SupabaseApi('rahasia', fake);
    expect(await api.organizations()).toEqual([{ id: 'o1', name: 'x' }]);
    await expect(api.projects()).rejects.toThrow(/HTTP 403/);
    await expect(api.projects()).rejects.not.toThrow(/rahasia/);
    expect(calls[0]).toEqual({ url: `${SUPABASE_API}/organizations`, auth: 'Bearer rahasia', method: 'GET' });
  });

  it('menunggu project siap dengan batas percobaan', async () => {
    const states = ['COMING_UP', 'COMING_UP', 'ACTIVE_HEALTHY'];
    const api = { status: () => Promise.resolve({ status: states.shift() ?? 'ACTIVE_HEALTHY' }) };
    expect(await waitReady(api, 'r', { tries: 5, delayMs: 0, sleep: () => Promise.resolve() })).toBe(true);
    const stuck = { status: () => Promise.resolve({ status: 'COMING_UP' }) };
    expect(await waitReady(stuck, 'r', { tries: 3, delayMs: 0, sleep: () => Promise.resolve() })).toBe(false);
  });
});
