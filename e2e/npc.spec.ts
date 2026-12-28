import type { Page } from '@playwright/test';
import warga from '../src/content/npcs/warga.json' with { type: 'json' };
import { PLAYER } from '../src/config/balance';
import { TIER_BUDGET, TIERS } from '../src/config/graphics';
import { AVATAR, NPC } from '../src/config/world';
import { hold, manual, step } from './clock';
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
    if (def && 'model' in def) expect(n.avatar?.regions, `${n.id} memakai model sendiri tanpa ganti warna`).toBe(0);
    else expect(n.avatar?.regions, n.id).toBeGreaterThan(0);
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

for (const [spawn, id] of [
  ['lembang', 'npc_kang_asep'],
  ['lembang', 'npc_revy'],
  ['buahbatu', 'npc_bu_rt'],
  ['buahbatu', 'npc_mang_ujang'],
  ['depan_kos_a', 'npc_bu_euis'],
] as const)
  test(`${id} memakai model sendiri: kedip & bicara pas di mata dan mulutnya (P1B-08d3c)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
    await visit(page, spawn);
    const npc = (await npcs(page)).find((n) => n.id === id);
    expect(npc?.avatar).toMatchObject({ vrm: true, regions: 0 });
    expect(npc?.avatar?.height).toBeGreaterThan(1.3);
    await page.evaluate(() => window.__BB__?.freeze(true));
    await page.evaluate((n) => window.__BB__?.npcFace(n, { mood: 'smile', talking: true }), id);
    await page.evaluate((n) => window.__BB__?.portrait(1.6, n), id);
    await expect(page).toHaveScreenshot(`npc-${id.slice(4).replaceAll('_', '-')}-senyum-bicara.png`);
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

test('warga padat: pemain berhenti di depan Revy, tidak menembus badannya (P1B-08d2)', async ({ game: { page } }, info) => {
  test.skip(info.project.name !== 'desktop', 'aturan gerak sama di semua perangkat');
  await visit(page, 'lembang');
  const revy = (await npcs(page)).find((n) => n.id === 'npc_revy');
  expect(revy?.visible).toBe(true);
  if (!revy) return;
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'w'), [revy.x + 1.6, revy.y] as const);
  await hold(page, ['KeyA'], 2);
  const p = await page.evaluate(() => window.__BB__?.player() ?? null);
  const gap = PLAYER.radius + NPC.radius;
  expect(Math.hypot((p?.x ?? 0) - revy.x, (p?.y ?? 0) - revy.y)).toBeGreaterThanOrEqual(gap - 0.01);
  expect(p?.x).toBeLessThan(revy.x + gap + 0.2);
  await page.evaluate(([x, y]) => window.__BB__?.placePlayer(x, y, 'e'), [revy.x + 0.1, revy.y] as const);
  await hold(page, ['KeyD'], 1);
  const out = await page.evaluate(() => window.__BB__?.player() ?? null);
  expect(out?.x).toBeGreaterThan(revy.x + gap);
});

test('anggaran warga per tingkat: draw call & segitiga lolos dengan warga tampak, tulang dibatasi, yang agak jauh tidak dianimasikan (P1B-08d2)', async ({
  game: { page },
}) => {
  await visit(page, 'lembang');
  const revy = (await npcs(page)).find((n) => n.id === 'npc_revy');
  if (!revy) throw new Error('Revy tidak ada');
  for (const tier of TIERS) {
    await page.evaluate(
      async ([t, x, y]) => {
        await window.__BB__?.setGraphics({ tier: t });
        window.__BB__?.placePlayer(x, y, 'n');
        window.__BB__?.setCamera({ yaw: 0, zoom: 1 });
      },
      [tier, revy.x + 1, revy.y + 2] as const,
    );
    for (let i = 0; i < 6; i++) await step(page, 0.1);
    await page.evaluate(() => window.__BB__?.settle());
    await step(page, 0.1);
    const list = await npcs(page);
    const shown = list.filter((n) => n.visible);
    const stats = await page.evaluate(() => window.__BB__?.renderStats());
    expect(shown.length, tier).toBeGreaterThanOrEqual(1);
    expect(shown.length, tier).toBeLessThanOrEqual(NPC.reach[tier].max);
    expect(
      shown.map((n) => n.id),
      tier,
    ).toContain('npc_revy');
    expect(stats?.triangles, tier).toBeLessThanOrEqual(TIER_BUDGET[tier].triangles);
    expect(stats?.calls, tier).toBeLessThanOrEqual(TIER_BUDGET[tier].calls);
    const player = await page.evaluate(() => window.__BB__?.player() ?? null);
    for (const n of shown) {
      expect(n.avatar?.bones, n.id).toBeLessThanOrEqual(NPC.bones);
      const d = Math.hypot(n.x - (player?.x ?? 0), n.y - (player?.y ?? 0));
      expect(n.animating, `${tier} ${n.id} ${d.toFixed(1)} m`).toBe(d <= NPC.reach[tier].animate);
    }
    for (const n of list.filter((v) => !v.visible)) expect(n.animating, n.id).toBe(false);
  }
});

for (const [model, body, height] of [
  ['npc-abah-karta', 'male', 1.45],
  ['npc-bu-dewi', 'female', 1.45],
  ['npc-bu-guru-nining', 'female', 1.45],
  ['npc-ceu-popon', 'female', 1.4],
  ['npc-dokter-sari', 'female', 1.45],
  ['npc-kang-dimas', 'male', 1.5],
  ['npc-mang-engkos', 'male', 1.5],
  ['npc-mang-oleh', 'male', 1.5],
  ['npc-neng-lilis', 'female', 1.4],
  ['npc-pak-dadang', 'male', 1.5],
  ['npc-pak-rt', 'male', 1.5],
  ['npc-teh-rina', 'female', 1.45],
] as const)
  test(`galeri model warga ${model}: kedip & bicara pas di wajahnya (P1B-08d3c3)`, async ({ game: { page } }, info) => {
    test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
    await manual(page);
    await page.evaluate(
      async ([m, b, h]) => {
        await window.__BB__?.enterArea('sandbox');
        await window.__BB__?.playerLook({ body: b, colors: {}, model: m, height: h });
        window.__BB__?.placePlayer(20.5, 17.5, 's');
        window.__BB__?.setCamera({ yaw: 0, zoom: 0.55 });
      },
      [model, body, height] as const,
    );
    await step(page, 0.5);
    expect(await page.evaluate(() => window.__BB__?.avatar())).toMatchObject({ vrm: true, regions: 0 });
    await page.evaluate(() => window.__BB__?.playerFace({ mood: 'smile', talking: true }));
    await step(page, AVATAR.face.blend * 2);
    await page.evaluate(() => window.__BB__?.freeze(true, 0));
    await page.evaluate(() => window.__BB__?.portrait(1.6));
    await expect(page).toHaveScreenshot(`galeri-${model}.png`);
  });

test('snapshot pembeli mendekati gerobak batagor dari jalan: Mang Ujang menghadap pembeli, bukan tembok (P1B-42)', async ({
  game: { page },
}, info) => {
  test.skip(info.project.name !== 'desktop', 'tampilan cukup di desktop');
  await visit(page, 'buahbatu');
  const ujang = (await npcs(page)).find((n) => n.id === 'npc_mang_ujang');
  expect(ujang).toBeDefined();
  if (!ujang) return;
  await page.evaluate(
    ([x, y]) => {
      window.__BB__?.placePlayer(x, y, 's');
      window.__BB__?.setCamera({ yaw: Math.PI, zoom: 0.8 });
    },
    [ujang.x - 1, ujang.y - 2.4] as const,
  );
  await step(page, 0.5);
  await page.evaluate(() => window.__BB__?.freeze(true));
  await expect(page).toHaveScreenshot('pembeli-gerobak-batagor.png');
});
