import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { AVATAR_REGIONS } from './appearance';
import { REGION_FRAGMENT, REGION_SLOTS, emptyTints, readRegionInfo, regionTints } from './regions';

const INFO = { regions: ['hair', 'skin', 'top'], luma: [0.04, 0.6, 0] };

describe('pewarnaan ulang per bagian maskot (P1B-08b4)', () => {
  it('data bagian dari model divalidasi; data rusak diabaikan (model tetap tampil warna asli)', () => {
    expect(readRegionInfo({ regions: INFO })).toEqual(INFO);
    expect(readRegionInfo(undefined)).toBeNull();
    expect(readRegionInfo({ regions: { regions: ['hair'], luma: [] } })).toBeNull();
    expect(readRegionInfo({ regions: { regions: ['hair'], luma: [-1] } })).toBeNull();
    expect(
      readRegionInfo({ regions: { regions: Array.from({ length: REGION_SLOTS }, () => 'x'), luma: new Array(REGION_SLOTS).fill(1) } }),
    ).toBeNull();
  });

  it('hanya bagian yang dipilih warnanya yang diwarnai ulang; slot 0 = warna asli', () => {
    const tints = regionTints(INFO, { hair: '#ffcc00', top: '#ffffff' });
    expect(tints).toHaveLength(REGION_SLOTS);
    expect(tints[0]?.w).toBe(0);
    const gold = new Color('#ffcc00');
    expect(tints[1]?.x).toBeCloseTo(gold.r, 6);
    expect(tints[1]?.w).toBeCloseTo(1 / 0.04, 6);
    expect(tints[2]?.w).toBe(0);
    expect(tints[3]?.w).toBe(0);
  });

  it('ganti warna memakai ulang array yang sama & menghapus warna lama', () => {
    const tints = emptyTints();
    regionTints(INFO, { hair: '#ff0000' }, tints);
    const same = regionTints(INFO, { skin: '#c08060' }, tints);
    expect(same).toBe(tints);
    expect(tints[1]?.w).toBe(0);
    expect(tints[2]?.w).toBeCloseTo(1 / 0.6, 6);
  });

  it('shader membaca peta bagian, menjaga kecerahan asli (lipatan) dan efek basah (warna material)', () => {
    expect(REGION_FRAGMENT).toContain('#include <map_fragment>');
    expect(REGION_FRAGMENT).toContain('regionTints[regionId]');
    expect(REGION_FRAGMENT).toContain('diffuse * regionTint.rgb');
    expect(AVATAR_REGIONS.length).toBeLessThan(REGION_SLOTS);
  });
});
