import { describe, expect, it } from 'vitest';
import { TEST_WORLD, TIME, WEATHER } from '../../config/balance';
import { createInitialState, type Season } from '../../core/state';
import { WEATHER_KINDS, dayRoll, forecastFor, pickWeather, weatherFor, weatherOn, type Weather } from './logic';

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const perYear = TIME.daysPerSeason * TIME.seasonsPerYear;
const ref = (dayIndex: number, season: Season = 'spring') => ({ dayIndex, season });

function tally(seed: number, seasonIndex: number, years: number): Record<Weather, number> {
  const count = Object.fromEntries(WEATHER_KINDS.map((k) => [k, 0])) as Record<Weather, number>;
  const season = SEASONS[seasonIndex] ?? 'spring';
  for (let y = 0; y < years; y++)
    for (let d = 0; d < TIME.daysPerSeason; d++) count[weatherFor(seed, ref(y * perYear + seasonIndex * TIME.daysPerSeason + d, season))]++;
  return count;
}

describe('generator cuaca seeded (P2-05)', () => {
  it('deterministik: seed & hari sama → cuaca sama; seed beda → urutan beda', () => {
    const run = (seed: number) => Array.from({ length: 60 }, (_, d) => weatherFor(seed, ref(d)));
    expect(run(42)).toEqual(run(42));
    expect(run(43)).not.toEqual(run(42));
  });
  it('angka acak per hari merata di [0, 1)', () => {
    const rolls = Array.from({ length: 20000 }, (_, d) => dayRoll(7, d));
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rolls)).toBeLessThan(1);
    expect(rolls.reduce((s, r) => s + r, 0) / rolls.length).toBeCloseTo(0.5, 1);
  });
  it('sebaran per musim mendekati tabel peluang docs/11 §6', () => {
    SEASONS.forEach((season, i) => {
      const years = 400;
      const count = tally(1234, i, years);
      for (const kind of WEATHER_KINDS) {
        const share = count[kind] / (years * TIME.daysPerSeason);
        expect(Math.abs(share - WEATHER.chances[season][kind] / 100), `${season}/${kind}`).toBeLessThan(0.025);
      }
    });
  });
  it('salju hanya musim Dingin; kabut tidak pernah di musim Panas', () => {
    expect(tally(9, 0, 50).snow + tally(9, 1, 50).snow + tally(9, 2, 50).snow).toBe(0);
    expect(tally(9, 1, 50).fog).toBe(0);
    expect(tally(9, 3, 50).snow).toBeGreaterThan(0);
  });
  it('pemilih memakai batas kumulatif tabel', () => {
    expect(pickWeather(0, 'spring')).toBe('sunny');
    expect(pickWeather(0.449, 'spring')).toBe('sunny');
    expect(pickWeather(0.451, 'spring')).toBe('cloudy');
    expect(pickWeather(0.9999, 'winter')).toBe('snow');
    expect(pickWeather(0.9999, 'summer')).toBe('windy');
  });
  it('hari festival selalu cerah', () => {
    const rainy = Array.from({ length: 400 }, (_, d) => d).find((d) => weatherFor(5, ref(d)) !== 'sunny') ?? 0;
    expect(weatherFor(5, ref(rainy), { isFestival: (d) => d === rainy })).toBe(WEATHER.festival);
  });
  it('prakiraan hari ini & besok; state memakai hasil Day Tick bila ada', () => {
    expect(forecastFor(3, ref(10), ref(11))).toEqual({ dayIndex: 10, today: weatherFor(3, ref(10)), tomorrow: weatherFor(3, ref(11)) });
    const state = createInitialState({ householdId: 'h', seed: 3, createdAt: '2026-01-01T00:00:00.000Z' });
    expect(weatherOn(state, ref(10))).toBe(weatherFor(3, ref(10)));
    const ticked = { ...state, world: { ...state.world, weather: { dayIndex: 10, today: 'storm' as const, tomorrow: 'sunny' as const } } };
    expect(weatherOn(ticked, ref(10))).toBe('storm');
    expect(weatherOn(ticked, ref(11))).toBe(weatherFor(3, ref(11)));
  });
});

describe('benih tetap build tes (P1B-05j)', () => {
  it('cuaca hari 1-3 Semi selalu cerah supaya ikon cuaca di snapshot tidak berubah antar sesi', () => {
    for (const day of [0, 1, 2]) expect(weatherFor(TEST_WORLD.seed, ref(day))).toBe('sunny');
  });
});
