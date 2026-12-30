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

export const test = base.extend<{ cinematic: boolean; camera: 'follow' | 'fixed'; game: GamePage }>({
  cinematic: [false, { option: true }],
  camera: ['fixed', { option: true }],
  game: async ({ page, cinematic, camera }, use) => {
    const problems: string[] = [];
    watchConsole(page, problems);
    await page.goto(cinematic ? `/?camera=${camera}` : `/?cinematic=0&camera=${camera}`);
    await page.waitForFunction(() => window.__BB__ !== undefined);
    await page.evaluate(() => window.__BB__?.ready());
    await use({ page, problems });
    const seen = [...problems];
    await Promise.race([page.evaluate(() => window.__BB__?.shutdown()).catch(() => undefined), page.waitForTimeout(2000)]);
    expect(seen, 'console browser wajib bersih dari error & warning').toEqual([]);
  },
});

export const LEMBANG_LIFT = KAWASAN.lembang.lift;
const offset =
  (id: keyof typeof KAWASAN) =>
  (x: number, y: number): [number, number] => [KAWASAN[id].x + x, KAWASAN[id].z + y];
export const lembang = offset('lembang');
export const buahbatu = offset('buahbatu');
export const spot = (area: string, x: number, y: number): { area: string; spawn?: string; x: number; y: number } => {
  if (area !== 'lembang' && area !== 'buahbatu') return { area, x, y };
  const [kx, ky] = offset(area)(x, y);
  return { area: KAWASAN[area].area, spawn: area, x: kx, y: ky };
};

export const countProps = (page: Page, model: string, at?: keyof typeof KAWASAN): Promise<number> =>
  page.evaluate(
    ([m, k]) => window.__BB__?.props(m).filter((p) => !k || (p.x >= k.x && p.x <= k.x + k.w && p.z >= k.z && p.z <= k.z + k.h)).length ?? 0,
    [model, at ? KAWASAN[at] : null] as const,
  );

export { expect };
export { di, pulau, pulauLift } from '../tests/places';
