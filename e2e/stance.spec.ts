import { KAWASAN } from '../src/config/world';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const SLOPE = [1012, 300] as const;
const STAIRS = [KAWASAN.lembang.x + 10.5, KAWASAN.lembang.z + 4.9] as const;

test('berlari menuruni & mendaki lereng: badan tetap di atas tanah, tidak melayang atau terbenam (P1B-52)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'tangkuban'));
  for (const yaw of [Math.PI, 0]) {
    await page.evaluate(
      ([x, y, turn]) => {
        window.__BB__?.placePlayer(x, y, 's');
        window.__BB__?.setCamera({ yaw: turn, zoom: 1 });
      },
      [...SLOPE, yaw] as const,
    );
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    const heights: number[] = [];
    for (let i = 0; i < 25; i++) {
      await step(page, 0.05);
      const seen = await page.evaluate(() => {
        const p = window.__BB__?.player();
        return p ? { ground: window.__BB__?.ground(p.x, p.y) ?? 0, body: window.__BB__?.water().body ?? 0 } : null;
      });
      expect(Math.abs((seen?.body ?? 9) - (seen?.ground ?? 0))).toBeLessThan(0.05);
      heights.push(seen?.ground ?? 0);
    }
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    expect(Math.abs((heights.at(-1) ?? 0) - (heights[0] ?? 0))).toBeGreaterThan(0.8);
  }
});

test.describe('kamera mengikuti', () => {
  test.use({ camera: 'follow' });
  for (const [name, spawn, at, facing, yaw] of [
    ['berdiri-turunan', 'tangkuban', SLOPE, 's', Math.PI / 2],
    ['berdiri-tangga', 'lembang', STAIRS, 'n', 1.2],
  ] as const)
    test(`snapshot ${name}`, async ({ game: { page } }) => {
      await page.evaluate(
        async ([area, x, y, f, cy]) => {
          await window.__BB__?.enterArea('bandung', area);
          window.__BB__?.placePlayer(x, y, f);
          window.__BB__?.setCamera({ yaw: cy, zoom: 0.5 });
          await window.__BB__?.freeze(true);
        },
        [spawn, ...at, facing, yaw] as const,
      );
      await expect(page).toHaveScreenshot(`${name}.png`);
    });
});
