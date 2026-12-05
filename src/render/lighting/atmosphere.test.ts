import { describe, expect, it } from 'vitest';
import { SKY } from '../../config/lighting';
import { horizonRadiance, skyRadiance, smoothstep, solarElevation, sunDirection } from './atmosphere';
import { sunOffset } from './logic';

const path = SKY.path;
const sky = (hour: number, azimuth = 160) => sunDirection(solarElevation(hour, path), azimuth);

describe('posisi matahari', () => {
  it('terbit & terbenam di cakrawala, tertinggi di tengah hari, di bawah cakrawala saat malam', () => {
    expect(solarElevation(path.sunrise, path)).toBeCloseTo(0, 6);
    expect(solarElevation(path.sunset, path)).toBeCloseTo(0, 6);
    expect(solarElevation((path.sunrise + path.sunset) / 2, path)).toBeCloseTo(path.zenith, 6);
    expect(solarElevation(22, path)).toBeLessThan(-20);
    expect(solarElevation(3, path)).toBeLessThan(-20);
    expect(solarElevation(path.sunrise - 0.5, path)).toBeLessThan(0);
  });

  it('berubah mulus tanpa lompatan sepanjang hari', () => {
    for (let h = 0; h < 24; h += 0.05) expect(Math.abs(solarElevation(h + 0.05, path) - solarElevation(h, path))).toBeLessThan(1.5);
  });

  it('arah matahari = vektor satuan searah sunOffset cahaya', () => {
    const d = sunDirection(35, 120);
    const o = sunOffset({ elevation: 35, azimuth: 120 }, 1);
    expect(Math.hypot(...d)).toBeCloseTo(1, 9);
    expect(d[0]).toBeCloseTo(o.x, 9);
    expect(d[1]).toBeCloseTo(o.y, 9);
    expect(d[2]).toBeCloseTo(o.z, 9);
  });

  it('smoothstep terjepit 0..1', () => {
    expect(smoothstep(-4, 8, -10)).toBe(0);
    expect(smoothstep(-4, 8, 2)).toBeCloseTo(0.5, 9);
    expect(smoothstep(-4, 8, 30)).toBe(1);
  });
});

describe('radiansi atmosfer (Preetham, sama dengan shader langit)', () => {
  it('siang: zenit biru pekat, cakrawala lebih terang & pucat', () => {
    const sun = sky(12.5);
    const top = skyRadiance([0, 1, 0], sun, SKY);
    const horizon = horizonRadiance(sun, SKY, SKY.fog.samples);
    expect(top[2] / top[0]).toBeGreaterThan(3);
    expect(horizon[2] / horizon[0]).toBeLessThan(1.6);
    expect(horizon[1]).toBeGreaterThan(top[1]);
  });

  it('matahari rendah: cakrawala menghangat (merah > biru), lalu gelap setelah terbenam', () => {
    const low = horizonRadiance(sky(path.sunset - 0.1, 255), SKY, SKY.fog.samples);
    const noon = horizonRadiance(sky(12.5), SKY, SKY.fog.samples);
    expect(low[0]).toBeGreaterThan(low[2]);
    expect(noon[0]).toBeLessThan(noon[2]);
    const night = horizonRadiance(sky(22), SKY, SKY.fog.samples);
    expect(Math.max(...night)).toBeLessThan(0.01);
  });

  it('semakin dekat matahari semakin terang (hamburan Mie ke depan)', () => {
    const sun = sky(16.5, 250);
    const toward = skyRadiance([sun[0], 0.1, sun[2]], sun, SKY);
    const away = skyRadiance([-sun[0], 0.1, -sun[2]], sun, SKY);
    expect(toward[0]).toBeGreaterThan(away[0] * 2);
  });

  it('rata-rata cakrawala tidak bergantung jumlah sampel secara berarti', () => {
    const sun = sky(9);
    const a = horizonRadiance(sun, SKY, 8);
    const b = horizonRadiance(sun, SKY, 64);
    for (const i of [0, 1, 2] as const) expect(Math.abs(a[i] - b[i]) / b[i]).toBeLessThan(0.08);
  });
});
