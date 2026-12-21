import { describe, expect, it } from 'vitest';
import { PERF_REPORT } from '../config/graphics';
import { SessionStats, reportRow, type ReportContext } from './report';
import { PerfReporter, postReport, reportTarget, type ReportTarget } from './reporter';

const ctx: ReportContext = {
  build: '0.0.0+abc1234',
  area: 'bandung',
  tier: 'balanced',
  relief: 2,
  fpsCap: 60,
  jankMs: 50,
  gpu: 'Mali-G77 MC9',
  touch: true,
  width: 915,
  height: 412,
  ratio: 2.625,
};

const fill = (s: SessionStats, frames: number, gap: number) => {
  for (let i = 0; i < frames; i++) s.add(gap, null);
};

describe('ringkasan performa per sesi', () => {
  it('FPS rata-rata, p95 dari histogram, sentakan per penyebab & terlama', () => {
    const s = new SessionStats();
    fill(s, 95, 20);
    for (let i = 0; i < 4; i++) s.add(40, null);
    s.add(120, 'area');
    const sum = s.summary();
    expect(sum?.frames).toBe(100);
    expect(sum?.p95).toBe(20);
    expect(sum?.p99).toBe(40);
    expect(sum?.worst).toBe(120);
    expect(sum?.janks).toBe(1);
    expect(sum?.causes).toEqual({ area: 1, shader: 0, chunk: 0, upload: 0, gpu: 0, other: 0 });
    expect(sum?.fps).toBeCloseTo((100 * 1000) / (95 * 20 + 4 * 40 + 120), 1);
  });

  it('frame sangat lama masuk keranjang terakhir, frame nol diabaikan, reset mengosongkan', () => {
    const s = new SessionStats(100);
    s.add(0, null);
    s.add(-5, null);
    expect(s.summary()).toBeNull();
    s.add(5000, 'shader');
    expect(s.summary()?.p95).toBe(100);
    s.reset();
    expect(s.summary()).toBeNull();
  });
});

describe('baris laporan anonim', () => {
  it('hanya data teknis: tanpa nama, email, posisi, atau ID pemain', () => {
    const s = new SessionStats();
    fill(s, 3000, 16.7);
    const row = reportRow(s.summary() ?? (null as never), ctx);
    expect(Object.keys(row ?? {}).sort()).toEqual(
      [
        'area',
        'build',
        'fps',
        'fps_cap',
        'frames',
        'gpu',
        'jank_area',
        'jank_chunk',
        'jank_gpu',
        'jank_ms',
        'jank_other',
        'jank_shader',
        'jank_upload',
        'janks',
        'p95',
        'p99',
        'relief',
        'screen',
        'seconds',
        'tier',
        'touch',
        'worst',
      ].sort(),
    );
    expect(row).toMatchObject({ screen: '915x412@2.6', seconds: 50, fps_cap: 60, jank_ms: 50, tier: 'balanced', touch: true });
  });

  it('sesi terlalu pendek tidak dikirim; teks dipotong sesuai batas tabel', () => {
    const s = new SessionStats();
    fill(s, 60, 16.7);
    expect(reportRow(s.summary() ?? (null as never), ctx)).toBeNull();
    fill(s, 3000, 16.7);
    const row = reportRow(s.summary() ?? (null as never), { ...ctx, gpu: 'x'.repeat(500), area: '', relief: 99 });
    expect(row?.gpu.length).toBe(PERF_REPORT.text.gpu);
    expect(row?.area).toBe('-');
    expect(row?.relief).toBe(10);
  });
});

describe('pengirim laporan', () => {
  it('alamat hanya https & tanpa garis miring di akhir', () => {
    expect(reportTarget('https://x.supabase.co/', 'k')).toEqual({ url: 'https://x.supabase.co', key: 'k' });
    expect(reportTarget('http://x', 'k')).toBeNull();
    expect(reportTarget(undefined, 'k')).toBeNull();
    expect(reportTarget('https://x', '')).toBeNull();
  });

  it('POST ke tabel lewat REST dengan kunci anon, tanpa minta data balik; galat jaringan tidak melempar', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const ok = ((url: string, init: RequestInit) => {
      seen.push({ url, init });
      return Promise.resolve(new Response(null, { status: 201 }));
    }) as typeof fetch;
    const target: ReportTarget = { url: 'https://x.supabase.co', key: 'anon' };
    const s = new SessionStats();
    fill(s, 3000, 16.7);
    const row = reportRow(s.summary() ?? (null as never), ctx);
    expect(row && (await postReport(target, row, ok))).toBe(true);
    expect(seen[0]?.url).toBe(`https://x.supabase.co/rest/v1/${PERF_REPORT.table}`);
    const headers = new Headers(seen[0]?.init.headers);
    expect(headers.get('apikey')).toBe('anon');
    expect(headers.get('Prefer')).toBe('return=minimal');
    expect(seen[0]?.init.keepalive).toBe(true);
    const broken = (() => Promise.reject(new Error('offline'))) as typeof fetch;
    expect(row && (await postReport(target, row, broken))).toBe(false);
  });

  it('dimatikan di Pengaturan → data sesi dibuang, tidak ada yang dikirim', () => {
    const s = new SessionStats();
    fill(s, 3000, 16.7);
    const sent: unknown[] = [];
    let on = false;
    const reporter = new PerfReporter(
      s,
      { url: 'https://x', key: 'k' },
      {
        context: () => ctx,
        enabled: () => on,
        send: (_, row) => {
          sent.push(row);
          return Promise.resolve(true);
        },
      },
    );
    expect(reporter.flush()).toBeNull();
    expect(s.summary()).toBeNull();
    on = true;
    fill(s, 3000, 16.7);
    expect(reporter.flush()).not.toBeNull();
    expect(sent).toHaveLength(1);
    expect(reporter.flush()).toBeNull();
    expect(sent).toHaveLength(1);
  });
});
