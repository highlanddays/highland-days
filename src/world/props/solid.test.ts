import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import type { AreaData } from '../map/logic';
import { applyChunk, openStream, readBaked } from '../vector/load';
import { chunkFile } from '../vector/stream';

const PASSABLE = new Set([
  'bush',
  'stairs',
  'strawberry_plot',
  'power_line',
  'boat',
  'room',
  'exit_door',
  'rug',
  'wall_window',
  'wall_frame',
]);
const read = (file: string): unknown => JSON.parse(readFileSync(`public/assets/world/${file}`, 'utf8'));
const load = (id: string): AreaData => {
  const baked = readBaked(read(`${id}.json`)).area;
  if (baked) return baked;
  const { stream } = openStream(read(`${id}.json`));
  if (!stream) throw new Error(id);
  for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile(id, c.cx, c.cz)));
  return stream.area;
};

describe.each(['bandung', 'sandbox', 'kos_a', 'rumah_pemain'])('benda di %s tidak bisa ditembus (P1B-43)', (id) => {
  it('setiap benda padat punya bagian padat di titik pasangnya, kecuali yang wajar dilewati', () => {
    const area = load(id);
    const hollow = area.objects
      .filter((o) => o.kind === 'prop' && !PASSABLE.has(String(o.props.model)))
      .map((o) => ({ model: String(o.props.model), x: o.x + o.w / 2, y: o.y + o.h / 2 }))
      .filter(
        ({ x, y }) => !area.collisions.some((c) => x >= c.x - 0.05 && x <= c.x + c.w + 0.05 && y >= c.y - 0.05 && y <= c.y + c.h + 0.05),
      )
      .map(({ model, x, y }) => `${model} ${x.toFixed(1)},${y.toFixed(1)}`);
    expect(hollow).toEqual([]);
  });
});
