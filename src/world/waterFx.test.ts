import { Mesh, RingGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { WATER_FX } from '../config/world';
import { waterRipples } from '../render/water';
import { WaterFx } from './waterFx';

describe('riak & cipratan realistis (P1B-07d3)', () => {
  it('riak jadi gelombang di permukaan air (shader), bukan cincin putih datar', () => {
    const fx = new WaterFx();
    fx.ripple(1, 2);
    fx.ripple(3, 4);
    expect(fx.counts().ripples).toBe(2);
    expect(waterRipples()).toBe(2);
    let rings = 0;
    fx.object.traverse((o) => {
      if (o instanceof Mesh && (o as Mesh).geometry instanceof RingGeometry) rings += 1;
    });
    expect(rings).toBe(0);
  });

  it('riak memudar habis setelah umurnya & dibatasi jumlah slot shader', () => {
    const fx = new WaterFx();
    for (let i = 0; i < WATER_FX.ripples.max + 4; i++) fx.ripple(i, 0);
    expect(fx.counts().ripples).toBe(WATER_FX.ripples.max);
    fx.update(WATER_FX.ripples.life + 0.01);
    expect(fx.counts().ripples).toBe(0);
    expect(waterRipples()).toBe(0);
  });

  it('cipratan berupa butir air kecil & bening', () => {
    expect(WATER_FX.dropRadius).toBeLessThan(0.06);
    expect(WATER_FX.dropOpacity).toBeLessThan(0.8);
    expect(WATER_FX.splashCount).toBeGreaterThanOrEqual(30);
  });
});
