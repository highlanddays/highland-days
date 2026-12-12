import { describe, expect, it } from 'vitest';
import { WEATHER_KINDS } from '../../systems/weather/logic';
import { isNight, weatherGlyph } from './weather';

const path = { sunrise: 5.6, sunset: 17.95 };
const at = (hour: number, minute = 0) => hour * 60 + minute;

describe('ikon cuaca kartu jam', () => {
  it('malam = sebelum matahari terbit atau sejak terbenam, menit dibungkus per hari', () => {
    expect(isNight(at(5, 30), path)).toBe(true);
    expect(isNight(at(5, 36), path)).toBe(false);
    expect(isNight(at(17, 56), path)).toBe(false);
    expect(isNight(at(17, 57), path)).toBe(true);
    expect(isNight(at(24 + 12), path)).toBe(false);
    expect(isNight(-60, path)).toBe(true);
  });

  it('cerah & berawan berganti matahari/bulan sesuai jam, cuaca lain tetap', () => {
    expect(weatherGlyph('sunny', at(10), path)).toBe('sun');
    expect(weatherGlyph('sunny', at(21), path)).toBe('moon');
    expect(weatherGlyph('cloudy', at(10), path)).toBe('cloudSun');
    expect(weatherGlyph('cloudy', at(2), path)).toBe('cloudMoon');
    for (const kind of ['rain', 'storm', 'fog', 'windy', 'snow'] as const) {
      expect(weatherGlyph(kind, at(10), path)).toBe(kind);
      expect(weatherGlyph(kind, at(22), path)).toBe(kind);
    }
  });

  it('setiap jenis cuaca punya ikon siang & malam', () => {
    for (const kind of WEATHER_KINDS) {
      expect(weatherGlyph(kind, at(12))).toBeTruthy();
      expect(weatherGlyph(kind, at(0))).toBeTruthy();
    }
  });
});
