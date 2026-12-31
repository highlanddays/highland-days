import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config/balance';
import { pockets, reachFrom, reached } from '../src/world/map/reach';
import { readBaked } from '../src/world/vector/load';
import { CLOSED, DETAIL_ZONES } from './places';
import { loadWorld, worldIds } from './world-files';

const REACH = { step: 0.25, pocket: 0.5, timeout: 180_000 };

describe.each(worldIds)('keterjangkauan %s (docs/10 §6, P1B-10d)', (id) => {
  const { area } = readBaked(loadWorld(id));
  const zones = DETAIL_ZONES[id];
  const inside = (b: { x0: number; y0: number; x1: number; y1: number } | undefined, p: { x: number; y: number }) =>
    !b || (p.x >= b.x0 && p.x < b.x1 && p.y >= b.y0 && p.y < b.y1);

  it('setiap spawn berada di wilayah yang diperiksa', () => {
    const away = Object.entries(area?.spawns ?? {}).filter(([, p]) => zones && !zones.some((b) => inside(b, p)));
    expect(area).not.toBeNull();
    expect(away.map(([k]) => k)).toEqual([]);
  });

  it.each((zones ?? [undefined]).map((box, i) => [i + 1, box] as const))(
    'wilayah %i: semua dataran & spawn terjangkau (jalan kaki, tangga, atau lompat undakan rendah)',
    (_, box) => {
      if (!area) return;
      const spawns = Object.entries(area.spawns).filter(([, p]) => inside(box, p));
      const start = (inside(box, area.spawns.start ?? { x: -1, y: -1 }) ? area.spawns.start : undefined) ?? spawns[0]?.[1];
      expect(start).toBeDefined();
      if (!start) return;
      const reach = reachFrom(area, start, PLAYER, REACH.step, PLAYER.jumpHeight, box);
      const lost = pockets(area, reach)
        .filter((p) => p.size >= REACH.pocket && !CLOSED[id]?.some((closed) => closed(p.x, p.y)))
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)} (${p.size.toFixed(1)} m², tinggi ${p.level.toFixed(1)})`);
      expect(lost).toEqual([]);
      const away = spawns.filter(([, p]) => !reached(reach, p.x, p.y));
      expect(away.map(([k]) => k)).toEqual([]);
    },
    REACH.timeout,
  );
});
