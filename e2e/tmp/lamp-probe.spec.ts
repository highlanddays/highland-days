import { test } from '../fixtures';

test('lampu malam', async ({ game: { page } }) => {
  await page.evaluate(() => window.__BB__?.enterArea('bandung', 'buahbatu'));
  const lamps = await page.evaluate(() => window.__BB__?.props('street_lamp') ?? []);
  console.log(JSON.stringify(lamps.slice(0, 6)));
  const l = lamps[1] ?? lamps[0];
  if (!l) return;
  await page.evaluate(
    async ([x, z, zm]) => {
      const api = window.__BB__;
      await api?.setGraphics({ tier: 'high' });
      api?.placePlayer(x + 5, z - 2.6, 's');
      api?.setCamera({ yaw: 0, zoom: zm });
      await api?.setHour(22.8);
      api?.manualTime(true);
    },
    [l.x, l.z, Number(process.env.ZOOM ?? 0.75)] as const,
  );
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.__BB__?.advance(0.1));
  await page.waitForTimeout(500);
  console.log(JSON.stringify(await page.evaluate(() => window.__BB__?.lamps())));
  await page.screenshot({ path: `C:/Users/User/AppData/Local/Temp/claude/s/095562436366/scratchpad/lamp-${process.env.TAG ?? 'x'}.png` });
});
