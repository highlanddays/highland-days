import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const lastTick = (page: Page) => page.evaluate(() => window.__BB__?.getState().world.lastTickDay ?? null);
const jumpTo = (page: Page, dayIndex: number, hour: number) =>
  page.evaluate(
    ([d, h]) => {
      const api = window.__BB__;
      api?.setWorldTime(api.worldTimeAt(d + 1, h));
    },
    [dayIndex, hour] as const,
  );

test('Day Tick mengikuti jam bersama: ganti hari pukul 06:00, kejar hari terlewat, tidak mundur (P2-04a)', async ({ game: { page } }) => {
  const start = await lastTick(page);
  expect(start).not.toBeNull();
  const today = start ?? 0;
  await jumpTo(page, today + 1, 5);
  expect(await lastTick(page)).toBe(today);
  await jumpTo(page, today + 1, 6);
  expect(await lastTick(page)).toBe(today + 1);
  await jumpTo(page, today + 20, 12);
  expect(await lastTick(page)).toBe(today + 20);
  await jumpTo(page, today + 3, 12);
  expect(await lastTick(page)).toBe(today + 20);
});
