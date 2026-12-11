import { test } from './fixtures';

const shots: [string, number, number, number, number][] = [
  ['k-twin-pelana', 245, 163.2, 0.35, 2],
  ['k-twin-limasan', 262, 164.2, 0.35, 2],
  ['k-teras-datar', 262, 182.2, 0.35, 2],
  ['k-miring-2lt', 217, 91.2, 0.35, 2],
  ['k-teras-limasan', 200, 102.2, 0.35, 2],
  ['k-pagar-lebar', 218, 101.2, 0.35, 2],
  ['k-pagar-datar', 107, 106.2, 0.35, 2],
  ['k-L-krepyak', 124, 106.2, 0.35, 2],
  ['k-L-kupu', 72, 206.2, 0.35, 2],
  ['k-tembok-krepyak', 62, 164.2, 0.35, 2],
  ['k-tembok-lebar', 128, 269.2, 0.35, 2],
  ['b-L-lebar', 211.5, 220.2, 0.35, 2],
  ['b-modern', 219.5, 220.2, 0.35, 2],
  ['b-krepyak', 234, 220.2, 0.35, 2],
  ['b-twin', 243.5, 220.2, 0.35, 2],
];
for (const [name, x, y, yaw, zoom] of shots)
  test('zz rumah ' + name, async ({ game: { page } }) => {
    test.setTimeout(180_000);
    await page.evaluate(
      async ([px, py, cy, cz]) => {
        await window.__BB__?.enterArea('bandung');
        await window.__BB__?.setHour(10);
        window.__BB__?.placePlayer(px, py, 's');
        window.__BB__?.setCamera({ yaw: cy, zoom: cz });
        await window.__BB__?.freeze(true);
        await window.__BB__?.setFx(true);
        await window.__BB__?.freeze(true);
      },
      [x, y, yaw, zoom] as const,
    );
    await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/${name}.png` });
  });
