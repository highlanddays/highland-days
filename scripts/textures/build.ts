import { chromium, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUND, GROUND_LAYERS } from '../../src/config/ground.ts';
import { SURFACES, SURFACE_NAMES } from '../../src/config/surfaces.ts';
import { GROUND_PAINTERS, grayscale, normalFromHeight, paintWith, type PainterSpec } from './paint.ts';
import { SURFACE_PAINTERS } from './surfaces.ts';

const root = join(import.meta.dirname, '..', '..', 'public', 'assets');

interface Strip {
  files: { albedo: string; normal: string; rough: string };
  size: number;
  specs: [string, PainterSpec][];
}

async function writeStrip(page: Page, { files, size, specs }: Strip): Promise<void> {
  const maps = { albedo: [] as string[], normal: [] as string[], rough: [] as string[] };
  for (const [name, spec] of specs) {
    const painted = paintWith(spec, size);
    maps.albedo.push(Buffer.from(painted.albedo).toString('base64'));
    maps.normal.push(Buffer.from(normalFromHeight(painted.height, size, painted.normalStrength)).toString('base64'));
    maps.rough.push(Buffer.from(grayscale(painted.rough)).toString('base64'));
    console.log(`dilukis: ${name}`);
  }
  for (const [kind, layers] of Object.entries(maps) as [keyof typeof maps, string[]][]) {
    await page.evaluate(
      ([w, h]) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        (window as unknown as { strip: HTMLCanvasElement }).strip = canvas;
      },
      [size, size * specs.length] as const,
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
    const file = join(root, files[kind]);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, Buffer.from(webp, 'base64'));
    console.log(`${files[kind]} ${String(size)}×${String(size * specs.length)}`);
  }
}

const only = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage();
if (!only || only === 'ground')
  await writeStrip(page, { files: GROUND.files, size: GROUND.size, specs: GROUND_LAYERS.map((l) => [l, GROUND_PAINTERS[l]]) });
if (!only || only === 'surfaces')
  await writeStrip(page, { files: SURFACES.files, size: SURFACES.size, specs: SURFACE_NAMES.map((n) => [n, SURFACE_PAINTERS[n]]) });
await browser.close();
