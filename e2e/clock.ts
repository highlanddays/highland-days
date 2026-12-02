import type { Page } from '@playwright/test';

export const manual = (page: Page): Promise<void> => page.evaluate(() => window.__BB__?.manualTime(true));

export const step = (page: Page, seconds: number): Promise<number> => page.evaluate((s) => window.__BB__?.advance(s) ?? 0, seconds);

export async function hold(page: Page, keys: string[], seconds: number): Promise<void> {
  for (const k of keys) await page.keyboard.down(k);
  await step(page, seconds);
  for (const k of keys) await page.keyboard.up(k);
}

export async function until(page: Page, check: () => Promise<boolean>, seconds: number, dt = 0.05): Promise<boolean> {
  for (let t = 0; t <= seconds; t += dt) {
    if (await check()) return true;
    await step(page, dt);
  }
  return check();
}
