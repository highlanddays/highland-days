import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { AVATAR } from '../src/config/world';
import { gaitRate } from '../src/entities/player/pose';
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const SHOTS = process.env.AVATAR_SHOTS;

async function shoot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
  else await expect(page).toHaveScreenshot(`avatar-${name}.png`);
}

async function stage(page: Page, look: 'A' | 'B', at: readonly [number, number, 's' | 'e'] = [20.5, 17.5, 's']) {
  await manual(page);
  await page.evaluate(
    async ([l, x, y, f]) => {
      await window.__BB__?.enterArea('sandbox');
      await window.__BB__?.playerLook(l);
      window.__BB__?.placePlayer(x, y, f);
      window.__BB__?.setCamera({ yaw: 0, zoom: 0.55 });
    },
    [look, ...at] as const,
  );
  await step(page, 0.5);
}

const freeze = (page: Page, poseTime: number) => page.evaluate((t) => window.__BB__?.freeze(true, t), poseTime);

test('karakter maskot: model bertulang VRM, A-pose terukur, tinggi sesuai (P1B-08a1)', async ({ game: { page } }) => {
  for (const [look, body] of [
    ['A', 'male'],
    ['B', 'female'],
  ] as const) {
    await stage(page, look);
    const info = await page.evaluate(() => window.__BB__?.avatar());
    expect(info).toMatchObject({ body, vrm: true, outlines: 0, anim: 'idle' });
    expect(info?.materials).toBeGreaterThan(0);
    expect(info?.apose).toBeGreaterThan(0.5);
    expect(info?.apose).toBeLessThan(1);
    expect(info?.height).toBeCloseTo(AVATAR.height[body], 1);
    await freeze(page, AVATAR.idle.period / 4);
    await shoot(page, `diam-${body}`);
    await page.evaluate(() => window.__BB__?.freeze(false));
  }
});

for (const [name, anim, keys, seconds, poseTime] of [
  ['jalan', 'walk', ['KeyD'], 0.4, 1 / gaitRate('walk') / 4],
  ['lari', 'run', ['ShiftLeft', 'KeyD'], 0.35, 1 / gaitRate('run') / 4],
  ['lompat', 'jump', ['KeyD', 'Space'], 0.2, PLAYER.jumpTime / 2],
] as const)
  test(`karakter maskot bergerak: ${name} (P1B-08a2)`, async ({ game: { page } }) => {
    await stage(page, 'B', [20.5, 17.5, 'e']);
    for (const key of keys) await page.keyboard.down(key);
    await step(page, seconds);
    const info = await page.evaluate(() => window.__BB__?.avatar());
    expect(info?.anim).toBe(anim);
    if (anim === 'jump') {
      expect(info?.thigh).toBeLessThan(-AVATAR.jump.tuck * 0.5);
      expect(info?.knee).toBeGreaterThan(AVATAR.jump.knee * 0.5);
    } else expect(Math.abs(info?.thigh ?? 0) + Math.abs(info?.knee ?? 0)).toBeGreaterThan(0.1);
    await freeze(page, poseTime);
    await shoot(page, name);
    for (const key of keys) await page.keyboard.up(key);
  });

for (const [name, anim, still] of [
  ['renang', 'swim', false],
  ['mengapung', 'tread', true],
] as const)
  test(`karakter maskot di air dalam: ${name} (P1B-08a2)`, async ({ game: { page } }) => {
    await stage(page, 'A', [31, 16.5, 's']);
    await page.keyboard.down('KeyS');
    await step(page, 3);
    if (still) {
      await page.keyboard.up('KeyS');
      await step(page, 1.2);
    }
    expect((await page.evaluate(() => window.__BB__?.avatar()))?.anim).toBe(anim);
    await freeze(page, anim === 'swim' ? AVATAR.swim.period / 8 : AVATAR.tread.period / 4);
    await shoot(page, name);
    if (!still) await page.keyboard.up('KeyS');
  });
