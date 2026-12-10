import { describe, expect, it } from 'vitest';
import { TIME } from '../../config/balance';
import { summarizeDays } from './summary';

const perYear = TIME.daysPerSeason * TIME.seasonsPerYear;

describe('ringkasan hari (P2-04c)', () => {
  it('tanpa hari yang dijalankan → tidak ada ringkasan', () => {
    expect(summarizeDays({ days: [], skipped: 0 })).toBeNull();
  });
  it('pergantian hari biasa: tanggal hari ini + kalimat hari tenang', () => {
    expect(summarizeDays({ days: [1], skipped: 0 })).toEqual({
      dayIndex: 1,
      weekday: 'tuesday',
      day: 2,
      season: 'spring',
      year: 1,
      passed: 1,
      lines: [{ key: 'summary.quiet' }],
    });
  });
  it('kembali setelah lama: jumlah hari berlalu termasuk yang diringkas', () => {
    const s = summarizeDays({ days: [14, 15, 16, 17, 18, 19, 20], skipped: 3 });
    expect(s?.passed).toBe(10);
    expect(s?.day).toBe(21);
    expect(s?.lines).toEqual([{ key: 'summary.away', params: { count: 10 } }]);
  });
  it('musim baru & tahun baru diumumkan (tahun baru menggantikan musim)', () => {
    expect(summarizeDays({ days: [TIME.daysPerSeason], skipped: 0 })?.lines).toEqual([
      { key: 'summary.season', params: { season: 'summer' } },
    ]);
    const year = summarizeDays({ days: [perYear], skipped: 0 });
    expect(year).toMatchObject({ season: 'spring', year: 2, day: 1 });
    expect(year?.lines).toEqual([{ key: 'summary.year', params: { year: 2 } }]);
  });
  it('musim terlewat saat pergi tetap diumumkan', () => {
    const s = summarizeDays({ days: [TIME.daysPerSeason + 2], skipped: 5 });
    expect(s?.lines).toEqual([
      { key: 'summary.away', params: { count: 6 } },
      { key: 'summary.season', params: { season: 'summer' } },
    ]);
  });
});
