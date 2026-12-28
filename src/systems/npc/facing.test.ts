import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import warga from '../../content/npcs/warga.json';
import type { Direction } from '../../entities/player/logic';
import type { AreaData } from '../../world/map/logic';
import { rectDistance } from '../../world/interact/logic';
import { applyChunk, openStream, readBaked } from '../../world/vector/load';
import { chunkFile } from '../../world/vector/stream';
import { npcPlace } from './logic';
import { npcFileSchema } from './schema';

const defs = npcFileSchema.parse(warga).npcs;
const AHEAD = [0.4, 0.8, 1.2, 1.5] as const;
const solidAt = (area: AreaData, x: number, y: number): boolean =>
  area.collisions.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
const DIR: Record<Direction, readonly [number, number]> = {
  n: [0, -1],
  ne: [Math.SQRT1_2, -Math.SQRT1_2],
  e: [1, 0],
  se: [Math.SQRT1_2, Math.SQRT1_2],
  s: [0, 1],
  sw: [-Math.SQRT1_2, Math.SQRT1_2],
  w: [-1, 0],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2],
};

const areas = new Map<string, AreaData>();
const areaOf = (id: string): AreaData => {
  const known = areas.get(id);
  if (known) return known;
  const read = (file: string): unknown => JSON.parse(readFileSync(`public/assets/world/${file}`, 'utf8'));
  const baked = readBaked(read(`${id}.json`)).area;
  const { stream } = baked ? { stream: null } : openStream(read(`${id}.json`));
  if (stream) for (const c of stream.index.chunks) applyChunk(stream, read(chunkFile(id, c.cx, c.cz)));
  const area = baked ?? stream?.area;
  if (!area) throw new Error(id);
  areas.set(id, area);
  return area;
};

describe('warga menghadap ke arah yang masuk akal (P1B-42)', () => {
  it.each(defs.map((d) => [d.id, d] as const))('%s tidak menatap dinding atau benda padat dari dekat', (_, def) => {
    const area = areaOf(def.area);
    const at = npcPlace(def, area);
    expect(at).not.toBeNull();
    if (!at) return;
    const [dx, dy] = DIR[at.facing];
    for (const d of AHEAD) expect(solidAt(area, at.x + dx * d, at.y + dy * d), `${def.id} ${String(d)} m di depan`).toBe(false);
  });

  it.each(defs.filter((d) => d.anchor.startsWith('pedagang_')).map((d) => [d.id, d] as const))(
    '%s (pedagang) menghadap jalan tempat pembeli datang',
    (_, def) => {
      const area = areaOf(def.area);
      const at = npcPlace(def, area);
      if (!at) throw new Error(def.id);
      const roads = area.objects.filter((o) => o.kind === 'road');
      const road = roads.reduce((a, b) => (rectDistance(b, at.x, at.y) < rectDistance(a, at.x, at.y) ? b : a));
      const tx = Math.min(Math.max(at.x, road.x), road.x + road.w) - at.x;
      const ty = Math.min(Math.max(at.y, road.y), road.y + road.h) - at.y;
      const len = Math.hypot(tx, ty) || 1;
      const [dx, dy] = DIR[at.facing];
      expect((tx * dx + ty * dy) / len).toBeGreaterThan(0.6);
    },
  );
});
