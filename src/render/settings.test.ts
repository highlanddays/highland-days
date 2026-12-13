import { describe, expect, it } from 'vitest';
import { GRAPHICS } from '../config/graphics';
import { CURVES } from '../config/graphics';
import { bendAt, curveLocked, effectiveCurve, isCurve, isFpsCap, parseStored, resolveGraphics, serialize, tierOf } from './settings';

const desktop = { coarse: false };
const none = { gfx: null, fx: null, curve: null };

describe('simpanan pengaturan grafis', () => {
  it('membaca format lama (hanya nama tingkat)', () => {
    expect(parseStored('low')).toEqual({ tier: 'low' });
  });

  it('membaca JSON dan membuang nilai tidak dikenal', () => {
    expect(parseStored(serialize({ tier: 'auto', fx: false, curve: 'strong', fps: 30, report: false, camera: 'fixed' }))).toEqual({
      tier: 'auto',
      fx: false,
      curve: 'strong',
      fps: 30,
      report: false,
      camera: 'fixed',
    });
    expect(parseStored('{"tier":"ultra","fx":"ya","curve":"bulat","camera":"putar"}')).toEqual({});
    expect(resolveGraphics(none, {}, desktop, false).settings.camera).toBe('follow');
    expect(resolveGraphics({ ...none, camera: 'fixed' }, { camera: 'follow' }, desktop, false).settings.camera).toBe('fixed');
    expect(resolveGraphics({ ...none, camera: 'miring' }, { camera: 'fixed' }, desktop, false).settings.camera).toBe('fixed');
  });

  it('simpanan lama tanpa versi: lengkung ikut bawaan baru (Mati), pilihan lain tetap', () => {
    expect(GRAPHICS.curve.default).toBe('off');
    expect(parseStored('{"tier":"low","fx":false,"curve":"soft"}')).toEqual({ tier: 'low', fx: false });
    expect(parseStored('{"tier":"auto","fx":true,"curve":"strong","v":1}')).toEqual({ tier: 'auto', fx: true });
    expect(resolveGraphics(none, parseStored('{"tier":"high","fx":true,"curve":"soft"}'), desktop, false).settings.curve).toBe('off');
  });

  it('simpanan versi sekarang menyimpan pilihan lengkung', () => {
    expect(serialize({ tier: 'auto', fx: true, curve: 'soft', fps: 'auto', report: true, camera: 'follow' })).toContain(
      `"v":${String(GRAPHICS.storageVersion)}`,
    );
    expect(parseStored(serialize({ tier: 'auto', fx: true, curve: 'soft', fps: 'auto', report: true, camera: 'follow' })).curve).toBe(
      'soft',
    );
  });

  it('data rusak atau kosong diabaikan', () => {
    expect(parseStored(null)).toEqual({});
    expect(parseStored('{rusak')).toEqual({});
    expect(parseStored('42')).toEqual({});
    expect(parseStored('null')).toEqual({});
  });

  it('isCurve hanya menerima tiga mode', () => {
    expect(isCurve('soft')).toBe(true);
    expect(isCurve('bulat')).toBe(false);
  });
});

describe('resolveGraphics', () => {
  it('bawaan: otomatis, efek nyala, lengkung mati', () => {
    expect(resolveGraphics(none, {}, desktop, false)).toEqual({
      settings: { tier: 'auto', fx: true, curve: GRAPHICS.curve.default, fps: 'auto', report: true, camera: 'follow' },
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
    const r = resolveGraphics({ gfx: 'low', fx: 'off', curve: 'off' }, { tier: 'high', fx: true, curve: 'strong' }, desktop, false);
    expect(r).toEqual({
      settings: { tier: 'low', fx: false, curve: 'off', fps: 'auto', report: true, camera: 'follow' },
      tier: 'low',
      forced: true,
    });
  });

  it('simpanan dipakai bila tanpa parameter', () => {
    const r = resolveGraphics(none, { tier: 'balanced', curve: 'strong' }, desktop, false);
    expect(r.tier).toBe('balanced');
    expect(r.forced).toBe(true);
    expect(r.settings.curve).toBe('strong');
  });

  it('tierOf otomatis mengikuti perangkat', () => {
    expect(tierOf('auto', { coarse: true })).toBe('balanced');
    expect(tierOf('low', desktop)).toBe('low');
  });
});

describe('rumus lengkung', () => {
  const dir = { x: 0, z: -1 };

  it('nol di titik fokus, naik kuadrat menjauh searah kamera', () => {
    expect(bendAt(0, 0, dir, 0.01, 0.25)).toBe(0);
    expect(bendAt(0, -10, dir, 0.01, 0.25)).toBeCloseTo(1);
    expect(bendAt(0, -20, dir, 0.01, 0.25)).toBeCloseTo(4);
    expect(bendAt(0, 10, dir, 0.01, 0.25)).toBeCloseTo(1);
  });

  it('ke samping lebih landai sesuai faktor side', () => {
    expect(bendAt(10, 0, dir, 0.01, 0.25)).toBeCloseTo(0.25);
  });

  it('mode Mati tidak menekuk', () => {
    expect(bendAt(30, -30, dir, GRAPHICS.curve.bend.off, 0.25)).toBe(0);
  });

  it('Kuat lebih melengkung dari Halus', () => {
    expect(bendAt(0, -20, dir, GRAPHICS.curve.bend.strong, 0.25)).toBeGreaterThan(bendAt(0, -20, dir, GRAPHICS.curve.bend.soft, 0.25));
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

describe('lengkung dunia per mode kamera (P1B-31c)', () => {
  it('mode Ikuti arah memaksa lengkung Mati apa pun pilihannya; mode Tetap memakai pilihan pemain', () => {
    for (const curve of CURVES) {
      expect(effectiveCurve({ curve, camera: 'follow' })).toBe('off');
      expect(effectiveCurve({ curve, camera: 'fixed' })).toBe(curve);
    }
    expect(curveLocked({ camera: 'follow' })).toBe(true);
    expect(curveLocked({ camera: 'fixed' })).toBe(false);
  });

  it('pilihan lengkung tetap tersimpan walau sedang terkunci di mode Ikuti arah', () => {
    const raw = serialize(resolveGraphics({ ...none, camera: 'follow' }, { curve: 'strong' }, desktop, false).settings);
    expect(parseStored(raw).curve).toBe('strong');
  });
});
