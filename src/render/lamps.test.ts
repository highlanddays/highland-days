import { Scene, SpotLight } from 'three';
import { describe, expect, it } from 'vitest';
import { LAMP_LIGHT } from '../config/lighting';
import { LampLights, distanceWeight, pickLamps } from './lamps';

const row = (n: number, gap: number) => Array.from({ length: n }, (_, i) => ({ x: i * gap, y: 5.3, z: 0 }));

describe('lampu jalan sungguhan (P1B-16)', () => {
  it('memilih lampu terdekat dari pemain, paling banyak sejumlah lampu', () => {
    const picked = pickLamps(row(10, 4), { x: 9, z: 0 }, 3);
    expect(picked.map((p) => p.x).sort((a, b) => a - b)).toEqual([4, 8, 12]);
  });

  it('lampu jauh tidak dinyalakan', () => {
    expect(pickLamps([{ x: 100, y: 5, z: 0 }], { x: 0, z: 0 }, 4)).toEqual([]);
  });

  it('bobot memudar halus menurut jarak', () => {
    expect(distanceWeight(0)).toBe(1);
    expect(distanceWeight(LAMP_LIGHT.fade.near)).toBe(1);
    expect(distanceWeight(LAMP_LIGHT.fade.far)).toBe(0);
    const mid = distanceWeight((LAMP_LIGHT.fade.near + LAMP_LIGHT.fade.far) / 2);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
  });

  it('pergantian lampu tanpa kedip: lampu yang hampir tergeser sudah redup', () => {
    const heads = [
      { x: 0, y: 5, z: 0 },
      { x: 6, y: 5, z: 0 },
      { x: -6.01, y: 5, z: 0 },
    ];
    const picked = pickLamps(heads, { x: 0, z: 0 }, 2);
    const edge = picked.find((p) => p.x === 6);
    expect(edge?.weight ?? 0).toBeLessThan(0.01);
    expect(picked.find((p) => p.x === 0)?.weight).toBe(1);
  });

  it('siang & jauh dari tiang: lampu keluar dari perhitungan (tanpa biaya); malam: jumlah tetap menyala di kepala lampu', () => {
    const scene = new Scene();
    const lamps = new LampLights(scene);
    lamps.setCount(4);
    lamps.setHeads(row(6, 5));
    lamps.update({ x: 0, z: 0 }, 0);
    expect(lamps.state()).toEqual({ lights: 4, lit: 0, heads: 6, active: false });
    lamps.update({ x: 0, z: 0 }, 1);
    const lights: SpotLight[] = [];
    scene.traverse((n) => {
      if (n instanceof SpotLight) lights.push(n);
    });
    expect(lights).toHaveLength(4);
    expect(lights.every((l) => l.visible)).toBe(true);
    const lit = lights.filter((l) => l.intensity > 0);
    expect(lit.length).toBeGreaterThan(1);
    for (const l of lit) {
      expect(l.position.y).toBeCloseTo(5.3 - LAMP_LIGHT.drop);
      expect(l.target.position.y).toBeLessThan(l.position.y);
      expect(l.castShadow).toBe(false);
    }
    lamps.update(null, 1);
    expect(lamps.state().lit).toBe(0);
    expect(lights.some((l) => l.visible)).toBe(false);
    lamps.setCount(2);
    expect(lamps.group.children).toHaveLength(4);
  });
});
