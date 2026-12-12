import { expect, test, watchConsole } from './fixtures';

test('tes kecepatan perangkat di layar persiapan menentukan tingkat awal, hasil disimpan & tidak diulang (P1B-22c1)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'cukup sekali');
  const problems: string[] = [];
  watchConsole(page, problems);
  const open = async () => {
    await page.goto('/?cinematic=0&bench=1');
    await page.waitForFunction(() => window.__BB__ !== undefined);
    await page.evaluate(() => window.__BB__?.ready());
    return page.evaluate(() => window.__BB__?.graphics());
  };
  const first = await open();
  expect(first?.benchRuns).toBe(1);
  expect(first?.bench?.gpu.length).toBeGreaterThan(0);
  expect(first?.bench?.gpuMs).toBeGreaterThan(0);
  expect(first?.bench?.cpuMs).toBeGreaterThan(0);
  const weak = /swiftshader|llvmpipe/i.test(first?.bench?.gpu ?? '');
  if (weak) {
    expect(first?.tier).toBe('low');
    expect(first?.fpsTarget).toBe(30);
  }
  expect(await page.evaluate(() => document.documentElement.dataset.gfx)).toBe(first?.tier);
  const saved = await page.evaluate(() => localStorage.getItem('bb.bench'));
  expect(saved).toContain(first?.bench?.gpu ?? '-');
  const again = await open();
  expect(again?.benchRuns).toBe(0);
  expect(again?.bench).toEqual(first?.bench);
  expect(again?.tier).toBe(first?.tier);
  await page.evaluate(() => window.__BB__?.shutdown());
  expect(problems).toEqual([]);
});
