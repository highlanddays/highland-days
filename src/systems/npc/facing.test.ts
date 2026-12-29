import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import warga from '../../content/npcs/warga.json';
import type { Direction } from '../../entities/player/logic';
import type { AreaData } from '../../world/map/logic';
import { rectDistance } from '../../world/interact/logic';
import { applyChunk, openStream, readBaked } from '../../world/vector/load';
import { chunkFile } from '../../world/vector/stream';
import { anchorOf, npcPlace } from './logic';
import { npcFileSchema } from './schema';

const defs = npcFileSchema.parse(warga).npcs;
const AHEAD = [0.4, 0.8, 1.2, 1.5] as const;
type Rect = AreaData['collisions'][number];
const inRect = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const vendor = (anchor: string): boolean => anchor.startsWith('pedagang_');
const cartOf = (area: AreaData, anchor: string): Rect | undefined => {
  const at = anchorOf(area, anchor);
  return at ? area.collisions.find((r) => inRect(r, at.x, at.y)) : undefined;
};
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
  if (stream) for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile(id, c.cx, c.cz)));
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
    const own = vendor(def.anchor) ? cartOf(area, def.anchor) : undefined;
    const [dx, dy] = DIR[at.facing];
    for (const d of AHEAD) {
      const [x, y] = [at.x + dx * d, at.y + dy * d];
      const wall = area.collisions.some((r) => r !== own && inRect(r, x, y));
      expect(wall, `${def.id} ${String(d)} m di depan`).toBe(false);
    }
  });

  it.each(defs.filter((d) => vendor(d.anchor)).map((d) => [d.id, d] as const))(
    '%s (pedagang) berdiri di balik gerobaknya sendiri, gerobak tepat di depannya',
    (_, def) => {
      const area = areaOf(def.area);
      const at = npcPlace(def, area);
      const cart = cartOf(area, def.anchor);
      if (!at || !cart) throw new Error(def.id);
      expect(inRect(cart, at.x, at.y), 'tidak berdiri di dalam gerobak').toBe(false);
      const [dx, dy] = DIR[at.facing];
      expect(inRect(cart, at.x + dx * 0.7, at.y + dy * 0.7), 'gerobak 0,7 m di depan').toBe(true);
    },
  );

  it.each(defs.filter((d) => vendor(d.anchor)).map((d) => [d.id, d] as const))(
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

describe('gerobak dagang menghadap pembeli (P1B-42b)', () => {
  it('etalase & tulisan menu setiap gerobak menghadap jalan terdekat', () => {
    const area = areaOf('bandung');
    const carts = area.objects.filter((o) => o.kind === 'prop' && o.props.model === 'food_cart');
    const roads = area.objects.filter((o) => o.kind === 'road');
    expect(carts.length).toBeGreaterThan(1);
    for (const cart of carts) {
      const turn = (-Number(cart.props.rotation ?? 0) * Math.PI) / 180;
      const [fx, fy] = [Math.sin(turn), Math.cos(turn)];
      const road = roads.reduce((a, b) => (rectDistance(b, cart.x, cart.y) < rectDistance(a, cart.x, cart.y) ? b : a));
      const tx = Math.min(Math.max(cart.x, road.x), road.x + road.w) - cart.x;
      const ty = Math.min(Math.max(cart.y, road.y), road.y + road.h) - cart.y;
      expect(
        (tx * fx + ty * fy) / (Math.hypot(tx, ty) || 1),
        `${String(cart.props.label)} di ${String(cart.x)}, ${String(cart.y)}`,
      ).toBeGreaterThan(0.6);
    }
  });
});
