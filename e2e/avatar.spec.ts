import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { AVATAR } from '../src/config/world';
import palette from '../src/content/avatar-palette.json' with { type: 'json' };
import { AVATAR_REGIONS, type AvatarRegion } from '../src/entities/player/appearance';
import { idleAct, strideOf } from '../src/entities/player/pose';
import { manual, step, until } from './clock';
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
    expect(info).toMatchObject({ body, vrm: true, regions: AVATAR_REGIONS.length, anim: 'idle' });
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
  ['jalan', 'walk', ['KeyD'], 0.4, 0.02],
  ['lari', 'run', ['ShiftLeft', 'KeyD'], 0.35, 0.4],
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

test('jalan & lari: langkah mengikuti jarak tempuh, kaki terukur dari model, bunyi langkah tiap kaki menapak (P1B-08a4)', async ({
  game: { page },
}) => {
  await stage(page, 'B', [14.5, 17.5, 'e']);
  const legs = (await page.evaluate(() => window.__BB__?.avatar()))?.legs;
  expect(legs?.hip).toBeGreaterThan(0.3);
  expect(legs?.hip).toBeLessThan(0.55);
  expect((legs?.thigh ?? 0) + (legs?.shin ?? 0)).toBeGreaterThan(0.2);
  await page.keyboard.press('KeyQ');
  await page.keyboard.press('KeyE');
  expect(await until(page, async () => (await page.evaluate(() => window.__BB__?.audio().unlocked)) === true, 3)).toBe(true);
  const steps = async () =>
    Object.entries((await page.evaluate(() => window.__BB__?.audio().played)) ?? {})
      .filter(([id]) => id.startsWith('step_'))
      .reduce((n, [, c]) => n + c, 0);
  const rates: number[] = [];
  for (const [kind, keys] of [
    ['walk', ['KeyD']],
    ['run', ['ShiftLeft', 'KeyD']],
  ] as const) {
    for (const key of keys) await page.keyboard.down(key);
    await step(page, 0.3);
    const a = await page.evaluate(() => window.__BB__?.player());
    const heard = await steps();
    await step(page, 1);
    const b = await page.evaluate(() => window.__BB__?.player());
    const after = await steps();
    for (const key of keys) await page.keyboard.up(key);
    await step(page, 0.4);
    expect(b?.anim).toBe(kind);
    const travel = Math.hypot((b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0));
    const cycles = (b?.gait ?? 0) - (a?.gait ?? 0);
    expect(travel).toBeGreaterThan(kind === 'walk' ? PLAYER.walkSpeed * 0.9 : PLAYER.runSpeed * 0.9);
    expect(cycles).toBeCloseTo(travel / strideOf(kind), 2);
    expect(Math.abs(after - heard - 2 * cycles)).toBeLessThanOrEqual(1.5);
    rates.push(cycles);
    await page.evaluate(() => window.__BB__?.placePlayer(14.5, 17.5, 'e'));
    await step(page, 0.2);
  }
  expect(rates[1]).toBeGreaterThan(rates[0] ?? 0);
  const still = await page.evaluate(() => window.__BB__?.player()?.gait);
  await step(page, 0.5);
  expect(await page.evaluate(() => window.__BB__?.player()?.gait)).toBe(still);
});

for (const [name, anim, still] of [
  ['renang', 'swim', false],
  ['mengapung', 'tread', true],
] as const)
  test(`karakter maskot di air dalam: ${name} (P1B-08a2)`, async ({ game: { page } }) => {
    await stage(page, 'A', [31, 16.5, 's']);
    await page.keyboard.down('KeyS');
    await step(page, 5.4);
    if (still) {
      await page.keyboard.up('KeyS');
      await step(page, 1.2);
    }
    expect((await page.evaluate(() => window.__BB__?.avatar()))?.anim).toBe(anim);
    await freeze(page, anim === 'swim' ? AVATAR.swim.period / 8 : AVATAR.tread.period / 4);
    await shoot(page, name);
    if (!still) await page.keyboard.up('KeyS');
  });

const ACTS = AVATAR.acts;

for (const [name, time] of [
  ['menoleh', ACTS.look.at + ACTS.look.length * 0.25],
  ['menggeliat', ACTS.stretch.at + ACTS.stretch.length / 2],
  ['merapikan-tas', ACTS.fidget.at + ACTS.fidget.length / 2],
  ['duduk', ACTS.sit.at + 10],
] as const)
  test(`karakter maskot diam lama: ${name} (P1B-08a3)`, async ({ game: { page } }) => {
    await stage(page, 'A');
    expect(idleAct(time)).not.toBeNull();
    await freeze(page, time);
    await shoot(page, `diam-${name}`);
  });

test('diam semenit lalu duduk di tanah, bangun halus begitu bergerak (P1B-08a3)', async ({ game: { page } }) => {
  await stage(page, 'B');
  const seat = async () => (await page.evaluate(() => window.__BB__?.avatar()))?.seat ?? -1;
  await step(page, ACTS.sit.at - 1);
  expect(await seat()).toBe(0);
  await step(page, ACTS.sit.down + 2);
  expect(await seat()).toBeCloseTo(1, 3);
  await page.keyboard.down('KeyD');
  await step(page, ACTS.sit.rise / 2);
  const rising = await seat();
  expect(rising).toBeGreaterThan(0);
  expect(rising).toBeLessThan(1);
  await step(page, ACTS.sit.rise);
  await page.keyboard.up('KeyD');
  expect(await seat()).toBe(0);
  expect((await page.evaluate(() => window.__BB__?.avatar()))?.anim).toBe('walk');
});

const pick = (region: AvatarRegion, id: string): string => {
  const swatch = palette.regions[region].find((s) => s.id === id);
  if (!swatch) throw new Error(`warna ${region}/${id} tidak ada di palet`);
  return swatch.color;
};

for (const [name, body, colors] of [
  ['cowok', 'male', { hair: 'pirang', skin: 'sawo-matang', outer: 'biru-tua', bottom: 'krem', bag: 'hijau-army', accent: 'kuning' }],
  [
    'cewek',
    'female',
    { hair: 'hitam', top: 'biru-muda', outer: 'merah-marun', accent: 'biru-laut', bag: 'kuning-mustard', shoes: 'hitam' },
  ],
] as const)
  test(`variasi warna maskot per bagian: ${name} (P1B-08b4)`, async ({ game: { page } }) => {
    const chosen = Object.fromEntries(Object.entries(colors).map(([region, id]) => [region, pick(region as AvatarRegion, id)]));
    await manual(page);
    await page.evaluate(
      async ([b, c]) => {
        await window.__BB__?.enterArea('sandbox');
        await window.__BB__?.playerLook({ body: b, colors: c });
        window.__BB__?.placePlayer(20.5, 17.5, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: 0.55 });
      },
      [body, chosen] as const,
    );
    await step(page, 0.5);
    expect((await page.evaluate(() => window.__BB__?.avatar()))?.regions).toBe(AVATAR_REGIONS.length);
    await freeze(page, 0);
    await shoot(page, `warna-${name}`);
  });

test('wajah hidup: kedip acak, ekspresi, mulut bicara (P1B-08c1)', async ({ game: { page } }) => {
  await stage(page, 'B');
  const face = async () => (await page.evaluate(() => window.__BB__?.avatar()))?.face;
  await freeze(page, 0);
  await page.evaluate(() => window.__BB__?.freeze(false));
  expect((await face())?.close).toBe(0);
  const closes: number[] = [];
  for (let t = 0; t < 12; t += 0.03) {
    await step(page, 0.03);
    closes.push((await face())?.close ?? -1);
  }
  expect(Math.max(...closes)).toBeGreaterThan(0.9);
  expect(closes.filter((c) => c > 0.5).length / closes.length).toBeLessThan(0.1);
  expect(closes.at(-1)).toBeLessThan(1);
  await page.evaluate(() => window.__BB__?.playerFace({ mood: 'neutral', talking: true }));
  const opens: number[] = [];
  for (let i = 0; i < 20; i++) {
    await step(page, 0.03);
    opens.push((await face())?.open ?? -1);
  }
  expect(Math.max(...opens) - Math.min(...opens)).toBeGreaterThan(0.25);
  await page.evaluate(() => window.__BB__?.playerFace({ mood: 'sad', talking: false }));
  await step(page, AVATAR.face.blend * 2);
  expect(await face()).toMatchObject({ mood: 'sad', talking: false, smile: AVATAR.face.moods.sad.smile });
  await page.evaluate(() => window.__BB__?.playerFace(null));
  await step(page, AVATAR.face.blend * 2);
  expect(await face()).toMatchObject({ mood: 'neutral', mouth: 0 });
});

for (const [look, mood] of [
  ['B', 'smile'],
  ['B', 'surprised'],
  ['A', 'sad'],
  ['A', 'smile'],
] as const)
  test(`wajah dekat: ${look} ${mood} (P1B-08c1)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'wajah dekat cukup di desktop');
    await stage(page, look);
    await page.evaluate((m) => window.__BB__?.playerFace({ mood: m, talking: false }), mood);
    await step(page, AVATAR.face.blend * 2);
    await freeze(page, 0);
    await page.evaluate(() => window.__BB__?.portrait(1.1));
    await shoot(page, `wajah-${look === 'A' ? 'male' : 'female'}-${mood}`);
  });
