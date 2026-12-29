import { describe, expect, it } from 'vitest';
import { GRAPHICS } from '../config/graphics';
import { isFpsCap, parseStored, resolveGraphics, serialize, tierOf } from './settings';

const desktop = { coarse: false };
const none = { gfx: null, fx: null };

describe('simpanan pengaturan grafis', () => {
  it('membaca format lama (hanya nama tingkat)', () => {
    expect(parseStored('low')).toEqual({ tier: 'low' });
  });

  it('membaca JSON dan membuang nilai tidak dikenal', () => {
    expect(parseStored(serialize({ tier: 'auto', fx: false, fps: 30, report: false, camera: 'fixed' }))).toEqual({
      tier: 'auto',
      fx: false,
      fps: 30,
      report: false,
      camera: 'fixed',
    });
    expect(parseStored('{"tier":"ultra","fx":"ya","camera":"putar"}')).toEqual({});
    expect(resolveGraphics(none, {}, desktop, false).settings.camera).toBe('follow');
    expect(resolveGraphics({ ...none, camera: 'fixed' }, { camera: 'follow' }, desktop, false).settings.camera).toBe('fixed');
    expect(resolveGraphics({ ...none, camera: 'miring' }, { camera: 'fixed' }, desktop, false).settings.camera).toBe('fixed');
  });

  it('simpanan lama yang masih membawa pilihan Lengkung dunia tetap terbaca, lengkungnya dibuang (P1B-46)', () => {
    expect(parseStored('{"tier":"low","fx":false,"curve":"soft"}')).toEqual({ tier: 'low', fx: false });
    expect(parseStored('{"tier":"auto","fx":true,"curve":"strong","camera":"fixed","v":1}')).toEqual({
      tier: 'auto',
      fx: true,
      camera: 'fixed',
    });
    const settings = resolveGraphics(none, parseStored('{"tier":"high","curve":"strong"}'), desktop, false).settings;
    expect(settings).not.toHaveProperty('curve');
    expect(serialize(settings)).not.toContain('curve');
    expect(serialize(settings)).toContain(`"v":${String(GRAPHICS.storageVersion)}`);
  });

  it('data rusak atau kosong diabaikan', () => {
    expect(parseStored(null)).toEqual({});
    expect(parseStored('{rusak')).toEqual({});
    expect(parseStored('42')).toEqual({});
    expect(parseStored('null')).toEqual({});
  });
});

describe('resolveGraphics', () => {
  it('bawaan: otomatis, efek nyala', () => {
    expect(resolveGraphics(none, {}, desktop, false)).toEqual({
      settings: { tier: 'auto', fx: true, fps: 'auto', report: true, camera: 'follow' },
      tier: 'high',
      forced: false,
    });
  });

  it('mode tes: efek mati kecuali disimpan atau dipaksa', () => {
    expect(resolveGraphics(none, {}, desktop, true).settings.fx).toBe(false);
    expect(resolveGraphics(none, { fx: true }, desktop, true).settings.fx).toBe(true);
    expect(resolveGraphics({ ...none, fx: 'on' }, { fx: false }, desktop, true).settings.fx).toBe(true);
  });

  it('parameter URL mengalahkan simpanan', () => {
    const r = resolveGraphics({ gfx: 'low', fx: 'off' }, { tier: 'high', fx: true }, desktop, false);
    expect(r).toEqual({
      settings: { tier: 'low', fx: false, fps: 'auto', report: true, camera: 'follow' },
      tier: 'low',
      forced: true,
    });
  });

  it('simpanan dipakai bila tanpa parameter', () => {
    const r = resolveGraphics(none, { tier: 'balanced' }, desktop, false);
    expect(r.tier).toBe('balanced');
    expect(r.forced).toBe(true);
  });

  it('tierOf otomatis mengikuti perangkat', () => {
    expect(tierOf('auto', { coarse: true })).toBe('balanced');
    expect(tierOf('low', desktop)).toBe('low');
  });
});

describe('batas FPS', () => {
  it('simpanan membaca 30/60/otomatis dan membuang nilai lain', () => {
    expect(parseStored('{"fps":60}')).toEqual({ fps: 60 });
    expect(parseStored('{"fps":"auto"}')).toEqual({ fps: 'auto' });
    expect(parseStored('{"fps":45}')).toEqual({});
    expect(isFpsCap(30)).toBe(true);
    expect(isFpsCap('30')).toBe(false);
  });

  it('pilihan tersimpan dipakai, bawaan otomatis', () => {
    expect(resolveGraphics(none, { fps: 30 }, desktop, false).settings.fps).toBe(30);
    expect(resolveGraphics(none, {}, desktop, false).settings.fps).toBe('auto');
  });
});

describe('laporan performa di pengaturan', () => {
  it('bawaan nyala, pilihan mati tersimpan, nilai asing diabaikan', () => {
    expect(resolveGraphics(none, {}, desktop, false).settings.report).toBe(true);
    expect(parseStored('{"report":false}')).toEqual({ report: false });
    expect(parseStored('{"report":"ya"}')).toEqual({});
    expect(resolveGraphics(none, { report: false }, desktop, false).settings.report).toBe(false);
  });
});
