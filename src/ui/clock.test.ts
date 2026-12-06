import { describe, expect, it } from 'vitest';
import { SwitchClock, type Clock } from './clock';

function fakeReal() {
  let now = 1000;
  const timers: { at: number; run: () => void }[] = [];
  const clock: Clock = {
    now: () => now,
    setTimeout: (run, ms) => timers.push({ at: now + ms, run }),
  };
  const pass = (ms: number) => {
    now += ms;
    for (const t of timers.splice(0).sort((a, b) => a.at - b.at))
      if (t.at <= now) t.run();
      else timers.push(t);
  };
  return { clock, pass };
}

describe('SwitchClock: masa tampil UI ikut jam game saat tes memakai waktu manual', () => {
  it('mode biasa memakai jam nyata', () => {
    const real = fakeReal();
    const c = new SwitchClock(real.clock);
    const fired: number[] = [];
    c.setTimeout(() => fired.push(c.now()), 500);
    real.pass(499);
    expect(fired).toEqual([]);
    real.pass(1);
    expect(fired).toEqual([1500]);
  });

  it('mode manual: jam nyata yang lambat tidak membuat pesan kedaluwarsa, hanya waktu game', () => {
    const real = fakeReal();
    let game = 0;
    const c = new SwitchClock(real.clock);
    c.follow(() => game);
    expect(c.manual).toBe(true);
    expect(c.now()).toBe(1000);
    const fired: string[] = [];
    c.setTimeout(() => fired.push('toast'), 3500);
    real.pass(60_000);
    c.flush();
    expect(fired).toEqual([]);
    game = 3499;
    c.flush();
    expect(fired).toEqual([]);
    game = 3500;
    c.flush();
    expect(fired).toEqual(['toast']);
  });

  it('pewaktu jam nyata yang dibuat sebelum mode manual tetap ikut jam game', () => {
    const real = fakeReal();
    let game = 0;
    const c = new SwitchClock(real.clock);
    const fired: string[] = [];
    c.setTimeout(() => fired.push('lama'), 1000);
    c.follow(() => game);
    real.pass(5000);
    expect(fired).toEqual([]);
    game = 1000;
    c.flush();
    expect(fired).toEqual(['lama']);
  });

  it('ditahan saat layar dibekukan (snapshot): pesan tidak kedaluwarsa walau mesin lambat, dilepas → jalan lagi', () => {
    const real = fakeReal();
    const c = new SwitchClock(real.clock);
    const fired: string[] = [];
    c.setTimeout(() => fired.push('toast'), 3500);
    c.hold(true);
    real.pass(60_000);
    c.flush();
    expect(fired).toEqual([]);
    c.hold(false);
    expect(c.manual).toBe(false);
    real.pass(0);
    expect(fired).toEqual(['toast']);
  });

  it('menahan tidak mengganggu mode manual: jam game tetap dipakai sesudah dilepas', () => {
    const real = fakeReal();
    let game = 0;
    const c = new SwitchClock(real.clock);
    c.follow(() => game);
    c.hold(true);
    c.hold(false);
    expect(c.manual).toBe(true);
    game = 250;
    expect(c.now()).toBe(1250);
    c.hold(true);
    c.follow(() => game);
    c.hold(false);
    expect(c.manual).toBe(true);
  });

  it('kembali ke jam nyata: pewaktu tersisa dijadwalkan ulang', () => {
    const real = fakeReal();
    let game = 0;
    const c = new SwitchClock(real.clock);
    c.follow(() => game);
    const fired: string[] = [];
    c.setTimeout(() => fired.push('sisa'), 2000);
    game = 500;
    c.follow(null);
    expect(c.manual).toBe(false);
    real.pass(3000);
    expect(fired).toEqual(['sisa']);
  });
});
