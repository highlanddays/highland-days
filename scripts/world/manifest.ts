import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const assets = join(import.meta.dirname, '..', '..', 'public', 'assets');
const areas = readdirSync(join(assets, 'world'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -'.json'.length))
  .sort();
writeFileSync(join(assets, 'maps', 'index.json'), JSON.stringify({ areas }, null, 1) + '\n');
console.log(`index.json ${String(areas.length)} area`);
