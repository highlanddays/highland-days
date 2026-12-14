import type { Page } from '@playwright/test';
import warga from '../src/content/npcs/warga.json' with { type: 'json' };
import { manual, step } from './clock';
import { expect, test } from './fixtures';

const npcs = (page: Page) => page.evaluate(() => window.__BB__?.npcs() ?? []);

async function visit(page: Page, spawn: string) {
  await manual(page);
  await page.evaluate((s) => window.__BB__?.enterArea('bandung', s), spawn);
  await step(page, 0.3);
}

test('warga NPC berdiri di titiknya memakai karakter baru dengan warna masing-masing (P1B-08d1)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'data & penempatan cukup sekali');
  await visit(page, 'lembang');
  const list = await npcs(page);
  expect(list.map((n) => n.id).sort()).toEqual(warga.npcs.map((n) => n.id).sort());
  for (const n of list) {
    const def = warga.npcs.find((d) => d.id === n.id);
    expect(n.blocked, `${n.id} tidak berdiri di dalam tembok/air`).toBe(false);
    expect(n.avatar, n.id).toMatchObject({ vrm: true, body: def?.body, materials: 1, meshes: 1 });
    expect(n.avatar?.anim, n.id).toBe(n.visible ? 'idle' : null);
    expect(n.avatar?.regions, n.id).toBeGreaterThan(0);
  }
  expect(new Set(list.map((n) => JSON.stringify(n.colors))).size).toBe(list.length);
  const shown = list.filter((n) => n.visible).map((n) => n.id);
  expect(shown).toEqual(expect.arrayContaining(['npc_kang_asep', 'npc_revy']));
  expect(shown).not.toContain('npc_bu_rt');
  await visit(page, 'buahbatu');
  const there = (await npcs(page)).filter((n) => n.visible).map((n) => n.id);
  expect(there).toEqual(expect.arrayContaining(['npc_bu_rt', 'npc_mang_ujang']));
  expect(there).not.toContain('npc_kang_asep');
});

for (const [spawn, id] of [
  ['lembang', 'npc_kang_asep'],
  ['lembang', 'npc_revy'],
  ['buahbatu', 'npc_bu_rt'],
  ['buahbatu', 'npc_mang_ujang'],
  ['depan_kos_a', 'npc_bu_euis'],
] as const)
  test(`snapshot warga ${id} dari depan (P1B-08d1)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
    await visit(page, spawn);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await page.evaluate((n) => window.__BB__?.portrait(2.6, n), id);
    await expect(page).toHaveScreenshot(`npc-${id.slice(4).replaceAll('_', '-')}.png`);
  });

test('snapshot Revy menunggu di depan Toko Bibit bersama pemain (P1B-08d1)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
  await visit(page, 'lembang');
  const revy = (await npcs(page)).find((n) => n.id === 'npc_revy');
  expect(revy).toBeDefined();
  if (!revy) return;
  await page.evaluate(
    ([x, y]) => {
      window.__BB__?.placePlayer(x + 1.3, y + 0.6, 's');
      window.__BB__?.setCamera({ yaw: 0, zoom: 0.9 });
    },
    [revy.x, revy.y] as const,
  );
  await step(page, 0.5);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('npc-toko-bibit.png');
});
