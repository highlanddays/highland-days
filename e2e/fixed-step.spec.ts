import { expect, test } from './fixtures';

test('gerak langkah waktu tetap: posisi tampil mulus tiap frame walau CPU tersendat, tidak tertinggal lebih dari satu langkah (P1B-22d)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  await page.evaluate(() => window.__BB__?.enterArea('sandbox', 'start'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  const startX = (await page.evaluate(() => window.__BB__?.player()))?.x ?? 0;
  await page.keyboard.down('KeyD');
  await expect
    .poll(async () => (await page.evaluate(() => window.__BB__?.player()))?.x ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(startX + 0.2);
  const samples = await page.evaluate(
    () =>
      new Promise<{ t: number; x: number; y: number; simX: number; alpha: number }[]>((resolve) => {
        const out: { t: number; x: number; y: number; simX: number; alpha: number }[] = [];
        const read = (t: number) => {
          const shown = window.__BB__?.playerShown();
          const sim = window.__BB__?.player();
          if (shown && sim) out.push({ t, x: shown.x, y: shown.y, simX: sim.x, alpha: shown.alpha });
          const moving = out.filter((s, i) => i > 0 && s.x !== out[i - 1]?.x).length;
          if (moving < 15 && out.length < 600) requestAnimationFrame(read);
          else resolve(out);
        };
        requestAnimationFrame(read);
      }),
  );
  await page.keyboard.up('KeyD');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const moved = samples.filter((s, i) => i > 0 && s.x !== samples[i - 1]?.x);
  expect(moved.length).toBeGreaterThanOrEqual(3);
  const walk = 3.2;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (!a || !b) continue;
    const gap = (b.t - a.t) / 1000;
    expect(b.x, `frame ${String(i)}`).toBeGreaterThanOrEqual(a.x - 1e-6);
    expect(b.x - a.x, `frame ${String(i)}`).toBeLessThanOrEqual(walk * Math.min(0.1, gap) * 1.6 + walk / 60 + 1e-3);
    expect(Math.abs(b.y - a.y)).toBeLessThan(0.05);
    expect(b.simX - b.x).toBeGreaterThanOrEqual(-1e-6);
    expect(b.simX - b.x).toBeLessThanOrEqual(walk / 60 + 1e-3);
    expect(b.alpha).toBeGreaterThanOrEqual(0);
    expect(b.alpha).toBeLessThanOrEqual(1);
  }
});
