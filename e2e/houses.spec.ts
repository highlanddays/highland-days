import type { Page } from '@playwright/test';
import { PLAYER } from '../src/config/balance';
import { HOUSE } from '../src/config/world';
import { buildingDoorX } from '../src/world/props/variety';
import { readAllChunks } from '../tests/world-files';
import { hold, manual } from './clock';
import { buahbatu, expect, pulau, test } from './fixtures';

const player = (page: Page) => page.evaluate(() => window.__BB__?.player() ?? null);

async function walkFrom(page: Page, [x, y]: readonly [number, number], keys: string[], seconds: number) {
  await page.evaluate(
    async ([px, py]) => {
      window.__BB__?.placePlayer(px, py, 'n');
      await window.__BB__?.settle();
    },
    [x, y] as const,
  );
  await hold(page, keys, seconds);
  return player(page);
}

interface Placed {
  x: number;
  y: number;
  props: Record<string, unknown>;
}

const fenced = (): Placed => {
  const found: Placed[] = [];
  const visit = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(visit);
    else if (o && typeof o === 'object') {
      const node = o as Partial<Placed>;
      if (node.props?.model === 'building' && node.props.gate === 'besi' && node.props.plan === 'box') found.push(node as Placed);
      else Object.values(o).forEach(visit);
    }
  };
  const props = readAllChunks('bandung')
    .flatMap((c) => c.objects)
    .sort((a, b) => a.id - b.id);
  visit(props);
  const first = found[0];
  if (!first) throw new Error('tidak ada rumah berpagar besi di peta');
  return first;
};

test('pagar halaman rumah kit menghalangi, gerbang di depan pintu bisa dilewati sampai teras (P1B-25a)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung'));
  const house = fenced();
  const d = Number(house.props.d);
  const w = Number(house.props.w);
  const line = house.y + d / 2 + HOUSE.yard.d;
  const door = house.x + buildingDoorX(house.props);
  const side = door + (door < house.x ? 1 : -1) * (w / 4 + HOUSE.yard.gate / 4);
  const stopped = await walkFrom(page, [side, line + 1.6], ['KeyW'], 2);
  expect(stopped?.y).toBeGreaterThan(line + 0.1);
  const through = await walkFrom(page, [door, line + 1.6], ['KeyW'], 3);
  expect(through?.y).toBeLessThan(line - 0.6);
  expect(through?.y).toBeGreaterThanOrEqual(house.y + d / 2 + PLAYER.radius - 0.01);
});

test('deret rumah Buahbatu: celah pagar depan mengikuti pintu denah L & dua massa (P1B-25a)', async ({ game: { page } }) => {
  await manual(page);
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  for (const [doorX, wallX] of [
    [5.5 + buildingDoorX({ plan: 'ell', w: 6, d: 4.5 }), 7],
    [37.5 + buildingDoorX({ plan: 'twin', mirror: true, w: 6, d: 4.5 }), 36],
  ] as const) {
    const [, fence] = buahbatu(0, 23.8);
    const open = await walkFrom(page, buahbatu(doorX, 25.6), ['KeyW'], 2.5);
    expect(open?.y, `pintu ${String(doorX)}`).toBeLessThan(fence - 0.15);
    const shut = await walkFrom(page, buahbatu(wallX, 25.6), ['KeyW'], 2.5);
    expect(shut?.y, `pagar ${String(wallX)}`).toBeGreaterThan(fence + 0.1);
  }
});

for (const [name, [x, y]] of [
  ['rumah-denah-L', pulau(124.28, 105.8)],
  ['rumah-dua-massa', pulau(244.92, 163.2)],
  ['rumah-buahbatu', buahbatu(37.5, 24.2)],
] as const)
  test(`snapshot ${name}`, async ({ game: { page } }) => {
    await page.evaluate(
      async ([px, py]) => {
        await window.__BB__?.enterArea('bandung');
        await window.__BB__?.setHour(10);
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: 0.35, zoom: 2 });
        await window.__BB__?.freeze(true);
        await window.__BB__?.settle();
      },
      [x, y] as const,
    );
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
