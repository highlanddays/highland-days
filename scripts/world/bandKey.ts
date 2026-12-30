import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const RULES = ['WORLD_VECTOR', 'HEIGHT_STEP', 'HILL', 'TERRAIN_SHAPE', 'WATER'];

export const rulesOf = async (load: (file: string) => Promise<Record<string, unknown>>): Promise<string> => {
  const world = await load('/src/config/world.ts');
  const ground = await load('/src/config/ground.ts');
  const code = ['vector', 'map'].flatMap((dir) =>
    readdirSync(join(ROOT, 'src', 'world', dir))
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .sort()
      .map((f) => readFileSync(join(ROOT, 'src', 'world', dir, f), 'utf8')),
  );
  return JSON.stringify([RULES.map((k) => world[k]), ground, code]);
};

export const bandKey = (
  rules: string,
  area: { width: number; height: number; base: string },
  shapes: readonly object[],
  z0: number,
): string =>
  createHash('sha256')
    .update(rules)
    .update(JSON.stringify([area.width, area.height, area.base, z0, shapes]))
    .digest('hex')
    .slice(0, 32);
