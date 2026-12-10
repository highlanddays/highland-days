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

test('Day Tick mencatat cuaca hari ini & besok yang sama untuk seed dunia yang sama (P2-05)', async ({ game: { page } }) => {
  const today = (await lastTick(page)) ?? 0;
  const kinds = ['sunny', 'cloudy', 'rain', 'storm', 'fog', 'windy', 'snow'];
  const weatherAfter = async (offset: number) => {
    await jumpTo(page, today + offset, 6);
    return page.evaluate(() => window.__BB__?.getState().world.weather ?? null);
  };
  const first = await weatherAfter(1);
  expect(first?.dayIndex).toBe(today + 1);
  expect(kinds).toContain(first?.today);
  expect(kinds).toContain(first?.tomorrow);
  const next = await weatherAfter(2);
  expect(next?.dayIndex).toBe(today + 2);
  expect(next?.today).toBe(first?.tomorrow);
});
