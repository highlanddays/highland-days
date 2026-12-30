import { describe, expect, it } from 'vitest';
import { ENERGY } from '../../config/balance';
import type { Needs } from '../../core/state';
import { energyAfter, isLateNight, isSleepy, lateMinutes, settleNeeds, walkFactor } from './logic';

const DAY = 24 * 60;
const at = (day: number, hour: number, minute = 0) => day * DAY + hour * 60 + minute;
const needs = (energy: number, settledMinute: number | null, sleeping = false): Needs => ({
  energy,
  sleeping,
  soaking: false,
  settledMinute,
});

describe('energi (P2-04b)', () => {
  it('larut malam = 00:00–06:00, bukan 06:00–24:00', () => {
    expect(isLateNight(0)).toBe(true);
    expect(isLateNight(5 * 60 + 59)).toBe(true);
    expect(isLateNight(6 * 60)).toBe(false);
    expect(isLateNight(23 * 60 + 59)).toBe(false);
    expect(isLateNight(DAY + 30)).toBe(true);
  });
  it('menit larut malam dihitung lintas tengah malam', () => {
    expect(lateMinutes(at(3, 23), at(4, 1))).toBe(60);
    expect(lateMinutes(at(3, 5), at(3, 7))).toBe(60);
    expect(lateMinutes(at(3, 10), at(3, 20))).toBe(0);
    expect(lateMinutes(at(3, 0), at(5, 0))).toBe(2 * 6 * 60);
  });
  it('terjaga siang: turun pelan sesuai drainPerHour', () => {
    expect(energyAfter(needs(80, at(2, 10)), at(2, 10, 30))).toBeCloseTo(80 - ENERGY.drainPerHour / 2);
  });
  it('setelah 24:00 turun lebih cepat (lateFactor)', () => {
    const day = 80 - energyAfter(needs(80, at(2, 10)), at(2, 10, 30));
    const night = 80 - energyAfter(needs(80, at(2, 1)), at(2, 1, 30));
    expect(night / day).toBeCloseTo(ENERGY.lateFactor);
  });
  it('tidur memulihkan cepat, tanpa melompati waktu, maks. 100', () => {
    expect(energyAfter(needs(20, at(2, 22), true), at(2, 22, 30))).toBeCloseTo(20 + ENERGY.sleepPerHour / 2);
    expect(energyAfter(needs(95, at(2, 22), true), at(2, 22, 30))).toBe(ENERGY.max);
  });
  it('berendam memulihkan lebih pelan daripada tidur, maks. 100', () => {
    const soak = { ...needs(20, at(2, 10)), soaking: true };
    expect(energyAfter(soak, at(2, 10, 30))).toBeCloseTo(20 + ENERGY.soakPerHour / 2);
    expect(energyAfter({ ...soak, energy: 99 }, at(2, 10, 30))).toBe(ENERGY.max);
    expect(ENERGY.soakPerHour).toBeLessThan(ENERGY.sleepPerHour);
  });
  it('tidak pernah di bawah 0 (tanpa pingsan)', () => {
    expect(energyAfter(needs(0.5, at(2, 2)), at(2, 2, 30))).toBe(0);
  });
  it('jeda panjang (offline) tidak menguras energi; waktu mundur diabaikan', () => {
    expect(energyAfter(needs(60, at(2, 10)), at(9, 10))).toBe(60);
    expect(energyAfter(needs(60, at(2, 10)), at(2, 9))).toBe(60);
    expect(energyAfter(needs(60, null), at(2, 10))).toBe(60);
  });
  it('settle mencatat menit terakhir; dua kali settle = sekali settle', () => {
    const once = settleNeeds(needs(70, at(2, 10)), at(2, 10, 20));
    const twice = settleNeeds(settleNeeds(needs(70, at(2, 10)), at(2, 10, 10)), at(2, 10, 20));
    expect(once.settledMinute).toBe(at(2, 10, 20));
    expect(twice.energy).toBeCloseTo(once.energy);
    expect(settleNeeds(needs(70, null), at(2, 10)).settledMinute).toBe(at(2, 10));
    expect(settleNeeds(needs(70, at(2, 11)), at(2, 10)).settledMinute).toBe(at(2, 11));
  });
  it('status Ngantuk: larut malam atau energi rendah, tidak saat tidur', () => {
    expect(isSleepy({ energy: 90, sleeping: false }, 60)).toBe(true);
    expect(isSleepy({ energy: 90, sleeping: false }, 12 * 60)).toBe(false);
    expect(isSleepy({ energy: ENERGY.sleepyBelow - 1, sleeping: false }, 12 * 60)).toBe(true);
    expect(isSleepy({ energy: 10, sleeping: true }, 60)).toBe(false);
  });
  it('energi 0 → jalan pelan, selain itu normal', () => {
    expect(walkFactor(0)).toBe(ENERGY.exhaustedWalk);
    expect(walkFactor(1)).toBe(1);
  });
});
