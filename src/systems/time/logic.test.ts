import { describe, expect, it } from 'vitest';
import { TIME } from '../../config/balance';
import {
  SharedClock,
  clockOffset,
  dayIndexOf,
  formatClock,
  gameMinutesAt,
  gameTimeAt,
  hourOf,
  msUntilUiTick,
  nextDayStartMs,
  timeFromMinutes,
  toClock,
  uiMinutes,
  weekdayOf,
} from './logic';

const MIN = TIME.msPerGameMinute;
const at = (minutes: number) => TIME.epochMs + minutes * MIN;
const DAY = TIME.minutesPerDay;
const START = TIME.dayStartMinute;

describe('jam bersama dari waktu nyata (docs/11 §1, ADR-043)', () => {
  it('1 menit game = 2,5 detik nyata; 1 hari game = 60 menit nyata', () => {
    expect(MIN).toBe(2500);
    expect(DAY * MIN).toBe(60 * 60 * 1000);
    expect(gameMinutesAt(TIME.epochMs + 2499)).toBe(0);
    expect(gameMinutesAt(TIME.epochMs + 2500)).toBe(1);
  });

  it('jam & menit dihitung dari waktu nyata, sama untuk semua pemain pada detik yang sama', () => {
    const t = gameTimeAt(at(DAY * 3 + 13 * 60 + 7));
    expect([t.hour, t.minute, t.minuteOfDay]).toEqual([13, 7, 13 * 60 + 7]);
    expect(gameTimeAt(at(DAY * 3 + 13 * 60 + 7) + 1200)).toEqual(t);
    expect(formatClock(t)).toBe('13:07');
    expect(hourOf(at(DAY + 6 * 60 + 30))).toBeCloseTo(6.5);
  });

  it('hari berganti pukul 06:00 game; dini hari masih milik hari sebelumnya', () => {
    expect(timeFromMinutes(START).dayIndex).toBe(0);
    expect(timeFromMinutes(START + DAY - 1).dayIndex).toBe(0);
    expect(timeFromMinutes(DAY + 2 * 60).dayIndex).toBe(0);
    expect(timeFromMinutes(DAY + START).dayIndex).toBe(1);
  });

  it('kalender: Senin–Minggu, 28 hari per musim, 4 musim per tahun', () => {
    const day = (n: number) => timeFromMinutes(n * DAY + START + 60);
    expect(day(0)).toMatchObject({ weekday: 'monday', season: 'spring', day: 1, year: 1 });
    expect(day(6).weekday).toBe('sunday');
    expect(day(7).weekday).toBe('monday');
    expect(day(27)).toMatchObject({ season: 'spring', day: 28 });
    expect(day(28)).toMatchObject({ season: 'summer', day: 1, weekday: 'monday' });
    expect(day(56).season).toBe('autumn');
    expect(day(84).season).toBe('winter');
    expect(day(112)).toMatchObject({ season: 'spring', day: 1, year: 2 });
  });

  it('waktu sebelum epoch tetap terbaca (tidak negatif atau NaN)', () => {
    const t = timeFromMinutes(-1);
    expect([t.hour, t.minute]).toEqual([23, 59]);
    expect(t.day).toBeGreaterThanOrEqual(1);
    expect(t.day).toBeLessThanOrEqual(28);
    expect(t.season).toBe('winter');
  });

  it('cocok dengan bentuk jam di state (hari, musim, tahun, menit dalam hari)', () => {
    expect(toClock(timeFromMinutes(START))).toEqual({ day: 1, season: 'spring', year: 1, minute: START });
  });
});

describe('tick UI & pergantian hari', () => {
  it('UI berdetak tiap 10 menit game', () => {
    expect(uiMinutes(129)).toBe(120);
    expect(uiMinutes(130)).toBe(130);
    expect(msUntilUiTick(at(130))).toBe(10 * MIN);
    expect(msUntilUiTick(at(130) + 1000)).toBe(10 * MIN - 1000);
  });

  it('awal hari berikutnya = 06:00 game berikutnya (sekali per jam nyata)', () => {
    expect(nextDayStartMs(at(START))).toBe(at(START + DAY));
    expect(nextDayStartMs(at(DAY + 3 * 60))).toBe(at(DAY + START));
    expect(nextDayStartMs(at(DAY + START + 1)) - at(DAY + START + 1)).toBe((DAY - 1) * MIN);
  });
});

describe('jam server ala NTP', () => {
  it('selisih = median (jam server − titik tengah kirim/terima); sampel rusak diabaikan', () => {
    expect(
      clockOffset([
        { sentMs: 0, serverMs: 1050, receivedMs: 100 },
        { sentMs: 0, serverMs: 1020, receivedMs: 40 },
        { sentMs: 0, serverMs: 9000, receivedMs: 2000 },
        { sentMs: 10, serverMs: 0, receivedMs: 5 },
      ]),
    ).toBe(1000);
    expect(clockOffset([])).toBe(0);
  });

  it('jam bersama = jam perangkat + selisih; dua perangkat berbeda jam tetap melihat waktu yang sama', () => {
    const serverNow = at(DAY * 10 + 8 * 60);
    const fast = new SharedClock(() => serverNow + 90_000);
    const slow = new SharedClock(() => serverNow - 45_000);
    fast.sync([{ sentMs: serverNow + 90_000 - 20, serverMs: serverNow, receivedMs: serverNow + 90_000 + 20 }]);
    slow.sync([{ sentMs: serverNow - 45_000 - 20, serverMs: serverNow, receivedMs: serverNow - 45_000 + 20 }]);
    expect(fast.offset).toBe(-90_000);
    expect(fast.time()).toEqual(slow.time());
    expect(fast.time()).toMatchObject({ hour: 8, minute: 0 });
  });
});

describe('hari pekan dari jam di state', () => {
  it('sama dengan hasil hitung dari menit total', () => {
    for (const n of [0, 1, 6, 7, 27, 28, 113, 400]) {
      const t = timeFromMinutes(n * TIME.minutesPerDay + TIME.dayStartMinute);
      expect(weekdayOf(t), String(n)).toBe(t.weekday);
    }
  });

  it('indeks hari dari jam di state sama dengan indeks dari menit total', () => {
    for (const n of [0, 1, 27, 28, 111, 112, 113, 400]) {
      const t = timeFromMinutes(n * TIME.minutesPerDay + TIME.dayStartMinute + 600);
      expect(dayIndexOf(toClock(t)), String(n)).toBe(n);
    }
  });
});
