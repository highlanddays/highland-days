import { describe, expect, it } from 'vitest';
import { GRAPHICS, RENDER_BUDGET, TIER_BUDGET, TIERS } from '../config/graphics';
import { autoTier, chooseFx, chooseTier, isTier } from './quality';

describe('tingkat kualitas grafis', () => {
  it('otomatis: desktop Tinggi, HP/tablet Seimbang, perangkat lemah Rendah', () => {
    expect(autoTier({ coarse: false })).toBe('high');
    expect(autoTier({ coarse: true, memoryGb: 8, cores: 8 })).toBe('balanced');
    expect(autoTier({ coarse: true, memoryGb: 2 })).toBe('low');
    expect(autoTier({ coarse: false, cores: 2 })).toBe('low');
  });

  it('urutan pilihan: ?gfx= > tersimpan > otomatis; nilai asing diabaikan', () => {
    expect(chooseTier('high', 'low', { coarse: true })).toEqual({ tier: 'high', forced: true });
    expect(chooseTier('retro', null, { coarse: false })).toEqual({ tier: 'high', forced: false });
    expect(chooseTier(null, 'low', { coarse: false })).toEqual({ tier: 'low', forced: true });
    expect(chooseTier('ultra', 'nope', { coarse: true })).toEqual({ tier: 'balanced', forced: false });
    expect(isTier('high')).toBe(true);
    expect(isTier(3)).toBe(false);
  });
});

describe('efek pasca-proses', () => {
  it('aktif bawaan, mati di mode tes, bisa dipaksa lewat ?fx', () => {
    expect(chooseFx(null, false)).toBe(true);
    expect(chooseFx(null, true)).toBe(false);
    expect(chooseFx('on', true)).toBe(true);
    expect(chooseFx('off', false)).toBe(false);
    expect(chooseFx('aneh', false)).toBe(true);
  });
});

describe('anggaran per tingkat kualitas (ADR-039, P1B-11d)', () => {
  it('profil tiap tingkat tidak melewati anggarannya: peta bayangan, tekstur, anggaran naik dari Rendah ke Tinggi', () => {
    for (const tier of TIERS) {
      const p = GRAPHICS.tiers[tier];
      const b = TIER_BUDGET[tier];
      expect(p.shadowMap, tier).toBeLessThanOrEqual(b.shadowMap);
      expect(p.texture * p.texture * 4 * (4 / 3), tier).toBeLessThan(b.textureMb * 1024 * 1024);
    }
    expect(GRAPHICS.tiers.low.shadowMap).toBe(0);
    for (const key of ['calls', 'triangles', 'textureMb', 'shadowMap'] as const) {
      expect(TIER_BUDGET.low[key]).toBeLessThan(TIER_BUDGET.balanced[key]);
      expect(TIER_BUDGET.balanced[key]).toBeLessThan(TIER_BUDGET.high[key]);
    }
    expect(RENDER_BUDGET).toEqual({ calls: TIER_BUDGET.balanced.calls, triangles: TIER_BUDGET.balanced.triangles });
  });
});
