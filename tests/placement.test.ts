import { describe, expect, it } from 'vitest';
import { elevation } from '../src/world/map/logic';
import { readBaked } from '../src/world/vector/load';
import { fallGeometry } from '../src/world/water/fall';
import { placedFalls } from '../src/world/water/mesh';
import { footprintOf, gapOf, type Footprint } from './footprints';
import { loadWorld, worldIds } from './world-files';

const ROOM = 0.29;
const JOINED: readonly string[] = ['rock', 'fence'];
const areas = worldIds.map((id) => readBaked(loadWorld(id)).area).filter((a) => a !== null);

const crowded = (all: readonly Footprint[]): string[] =>
  all.flatMap((a, i) =>
    all
      .slice(i + 1)
      .filter((b) => !(JOINED.includes(a.model) && JOINED.includes(b.model)) && gapOf(a, b) < ROOM)
      .map((b) => `${a.model} (${a.x.toFixed(1)}, ${a.y.toFixed(1)}) ~ ${b.model} (${b.x.toFixed(1)}, ${b.y.toFixed(1)})`),
  );

describe('benda tidak bertumpuk (P1B-47)', () => {
  it('ada celah di antara setiap benda di semua peta', () => {
    expect(areas).toHaveLength(worldIds.length);
    for (const area of areas) {
      const all = area.objects.map((o) => footprintOf(o, area.collisions)).filter((f) => f !== null);
      expect(crowded(all), area.id).toEqual([]);
    }
  });

  it('pengukurnya menangkap benda yang masuk ke teras rumah', () => {
    const house = { kind: 'prop', x: 0, y: 0, props: { model: 'building', w: 6, d: 5, porch: true } };
    const found = ['bench', 'haystack'].map((model) => footprintOf({ kind: 'prop', x: 2.5, y: 4, props: { model } }, []));
    const all = [footprintOf(house, []), ...found].filter((f) => f !== null);
    expect(crowded(all)).toHaveLength(3);
  });
});

describe('air terjun di peta asli tidak menembus tebing (P1B-48)', () => {
  const falls = areas.flatMap((area) => placedFalls(area).map((fall) => ({ area, fall })));

  it('ada air terjun yang diperiksa', () => {
    expect(falls.length).toBeGreaterThan(3);
  });

  it('seluruh tirai air berada di depan tanah', () => {
    for (const { area, fall } of falls) {
      const g = fallGeometry(fall);
      const [position, flow] = [g.getAttribute('position'), g.getAttribute('aFlow')];
      const [c, s] = [Math.cos(fall.turn), Math.sin(fall.turn)];
      for (let i = 0; i < position.count; i++) {
        const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
        if (flow.getW(i) === 1 || flow.getY(i) <= 0 || py < fall.bottom + 0.1 || flow.getX(i) < 0.15) continue;
        const [x, z] = [fall.x + px * c + pz * s, fall.z - px * s + pz * c];
        expect(py - elevation(area, x, z), `${area.id} ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(-0.02);
      }
    }
  });
});
