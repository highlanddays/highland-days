import { test as base, expect, type Page } from '@playwright/test';
import { KAWASAN } from '../src/config/world';

export interface GamePage {
  page: Page;
  problems: string[];
}

export const watchConsole = (page: Page, problems: string[]): void => {
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
};

export const test = base.extend<{ cinematic: boolean; game: GamePage }>({
  cinematic: [false, { option: true }],
  game: async ({ page, cinematic }, use) => {
    const problems: string[] = [];
    watchConsole(page, problems);
    await page.goto(cinematic ? '/' : '/?cinematic=0');
    await page.waitForFunction(() => window.__BB__ !== undefined);
    await page.evaluate(() => window.__BB__?.ready());
    await use({ page, problems });
    const seen = [...problems];
    await Promise.race([page.evaluate(() => window.__BB__?.shutdown()).catch(() => undefined), page.waitForTimeout(2000)]);
    expect(seen, 'console browser wajib bersih dari error & warning').toEqual([]);
  },
});

export const LEMBANG_LIFT = KAWASAN.lembang.lift;
export const lembang = (x: number, y: number): [number, number] => [KAWASAN.lembang.x + x, KAWASAN.lembang.z + y];
export const spot = (area: string, x: number, y: number): { area: string; spawn?: string; x: number; y: number } => {
  if (area !== 'lembang') return { area, x, y };
  const [lx, ly] = lembang(x, y);
  return { area: KAWASAN.lembang.area, spawn: 'lembang', x: lx, y: ly };
};

export { expect };
