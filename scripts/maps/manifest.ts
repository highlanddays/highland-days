import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const assets = join(import.meta.dirname, '..', '..', 'public', 'assets');
const ids = (folder: string, ext: string) =>
  existsSync(join(assets, folder))
    ? readdirSync(join(assets, folder))
        .filter((f) => f.endsWith(ext))
        .map((f) => f.slice(0, -ext.length))
    : [];
const vector = ids('world', '.json').sort();
const areas = [...new Set([...ids('maps', '.tmj'), ...vector])].sort();
writeFileSync(join(assets, 'maps', 'index.json'), JSON.stringify({ areas, vector }, null, 1) + '\n');
console.log(`index.json ${String(areas.length)} area (${String(vector.length)} vektor)`);
