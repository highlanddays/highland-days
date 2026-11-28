import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUND, GROUND_LAYERS } from '../../src/config/ground.ts';
import { grayscale, normalFromHeight, paintLayer } from './paint.ts';

const root = join(import.meta.dirname, '..', '..', 'public', 'assets');
const size = GROUND.size;
const count = GROUND_LAYERS.length;
const maps = { albedo: [] as string[], normal: [] as string[], rough: [] as string[] };
for (const layer of GROUND_LAYERS) {
  const painted = paintLayer(layer, size);
  maps.albedo.push(Buffer.from(painted.albedo).toString('base64'));
  maps.normal.push(Buffer.from(normalFromHeight(painted.height, size, painted.normalStrength)).toString('base64'));
  maps.rough.push(Buffer.from(grayscale(painted.rough)).toString('base64'));
  console.log(`dilukis: ${layer}`);
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [kind, layers] of Object.entries(maps) as [keyof typeof maps, string[]][]) {
  await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      (window as unknown as { strip: HTMLCanvasElement }).strip = canvas;
    },
    [size, size * count] as const,
  );
  for (const [index, data] of layers.entries())
    await page.evaluate(
      ([b64, s, i]) => {
        const bytes = Uint8ClampedArray.from(atob(b64), (c) => c.charCodeAt(0));
        const g = (window as unknown as { strip: HTMLCanvasElement }).strip.getContext('2d');
        g?.putImageData(new ImageData(bytes, s, s), 0, i * s);
      },
      [data, size, index] as const,
    );
  const webp = await page.evaluate(
    (quality) => (window as unknown as { strip: HTMLCanvasElement }).strip.toDataURL('image/webp', quality).split(',')[1] ?? '',
    kind === 'albedo' ? 0.9 : 0.95,
  );
  const file = join(root, GROUND.files[kind]);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, Buffer.from(webp, 'base64'));
  console.log(`${GROUND.files[kind]} ${String(size)}×${String(size * count)}`);
}
await browser.close();
