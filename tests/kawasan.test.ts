import { describe, expect, it } from 'vitest';
import airpanas from '../scripts/world/kawasan/airpanas.ts';
import braga from '../scripts/world/kawasan/braga.ts';
import { jalan } from '../scripts/world/kawasan/buahbatu.ts';
import cihampelas from '../scripts/world/kawasan/cihampelas.ts';
import ciwidey from '../scripts/world/kawasan/ciwidey.ts';
import dago from '../scripts/world/kawasan/dago.ts';
import kos from '../scripts/world/kawasan/kos.ts';
import panggung from '../scripts/world/kawasan/panggung.ts';
import pantai from '../scripts/world/kawasan/pantai.ts';
import mataair from '../scripts/world/kawasan/mataair.ts';
import kawah from '../scripts/world/kawasan/kawah.ts';
import tangkuban from '../scripts/world/kawasan/tangkuban.ts';
import { VectorBuilder } from '../scripts/world/lib.ts';
import { Keepout } from '../scripts/world/scatter.ts';
import { Site, type Anchor, type Kawasan } from '../scripts/world/site.ts';
import bandung from '../scripts/world/areas/bandung.ts';
import { KAWASAN } from '../src/config/world';

interface Out {
  shapes: { kind: string; points?: number[][] }[];
  objects: { kind: string; x: number; y: number; props: Record<string, unknown> }[];
  collisions: { x: number; y: number; w: number; h: number }[];
}

const MODULES: [string, Kawasan, keyof typeof KAWASAN][] = [
  ['airpanas', airpanas, 'air_panas'],
  ['mataair', mataair, 'mata_air'],
  ['braga', braga, 'braga'],
  ['cihampelas', cihampelas, 'cihampelas'],
  ['ciwidey', ciwidey, 'ciwidey'],
  ['dago', dago, 'dago'],
  ['kawah', kawah, 'kawah'],
  ['kos', kos, 'kos'],
  ['panggung', panggung, 'panggung'],
  ['pantai', pantai, 'pantai'],
  ['tangkuban', tangkuban, 'tangkuban'],
];

const draw = (k: Kawasan, at: Anchor): Out => {
  const m = new VectorBuilder('uji', 400, 400);
  const keep = new Keepout();
  k.build?.(new Site(m, keep, at));
  k.finish?.(new Site(m, keep, at));
  return m.toJSON() as Out;
};

describe('kawasan sebagai modul (P1B-37b1)', () => {
  it.each(MODULES)('%s pindah utuh: semua bentuk, benda & tabrakan ikut bergeser sama persis', (_, k, id) => {
    const at = KAWASAN[id];
    const a = draw(k, at);
    const b = draw(k, { x: at.x + 37, z: at.z - 21 });
    expect(b.objects.length).toBeGreaterThan(0);
    expect(b.objects).toHaveLength(a.objects.length);
    a.objects.forEach((o, i) => {
      const p = b.objects[i];
      expect(p?.kind).toBe(o.kind);
      expect(p?.props).toEqual(o.props);
      expect(p?.x).toBeCloseTo(o.x + 37, 9);
      expect(p?.y).toBeCloseTo(o.y - 21, 9);
    });
    const rocks = a.objects.filter((o) => o.props.model === 'rock');
    a.collisions.forEach((c, i) => {
      const d = b.collisions[i] ?? { x: 0, y: 0, w: 0, h: 0 };
      const mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 };
      expect(d.x + d.w / 2).toBeCloseTo(mid.x + 37, 9);
      expect(d.y + d.h / 2).toBeCloseTo(mid.y - 21, 9);
      if (rocks.some((r) => Math.hypot(r.x - mid.x, r.y - mid.y) < 0.01)) return;
      expect(d.w).toBeCloseTo(c.w, 9);
      expect(d.h).toBeCloseTo(c.h, 9);
    });
    a.shapes.forEach((s, i) => {
      (s.points ?? []).forEach(([x = 0, z = 0], j) => {
        const q = b.shapes[i]?.points?.[j] ?? [];
        expect(q[0]).toBeCloseTo(x + 37, 9);
        expect(q[1]).toBeCloseTo(z - 21, 9);
      });
    });
  });

  it.each(MODULES)('%s berada di dalam kotak KAWASAN-nya', (_, k, id) => {
    const box = KAWASAN[id];
    for (const o of draw(k, box).objects) {
      expect(o.x).toBeGreaterThanOrEqual(box.x);
      expect(o.x).toBeLessThanOrEqual(box.x + box.w);
      expect(o.y).toBeGreaterThanOrEqual(box.z);
      expect(o.y).toBeLessThanOrEqual(box.z + box.h);
    }
  });

  it('warung jalan Buahbatu ikut jangkar Buahbatu', () => {
    const at = KAWASAN.buahbatu;
    const tents = draw(jalan, at).objects.filter((o) => o.props.model === 'warung_tenda');
    expect(tents.map((o) => [o.x - at.x, o.y - at.z])).toEqual([
      [expect.closeTo(-12.7, 9), 8],
      [expect.closeTo(-12.7, 9), 20.5],
    ]);
  });

  it('peta Bandung memuat titik muncul tiap kawasan di dalam kotaknya', () => {
    const spawns = (bandung.toJSON() as Out).objects.filter((o) => o.kind === 'spawn');
    const at = (id: string) => spawns.find((s) => s.props.id === id);
    for (const id of ['air_panas', 'braga', 'cihampelas', 'ciwidey', 'dago', 'pantai', 'tangkuban'] as const) {
      const s = at(id);
      const box = KAWASAN[id];
      expect(s, id).toBeDefined();
      expect(s?.x).toBeGreaterThan(box.x);
      expect(s?.x).toBeLessThan(box.x + box.w);
      expect(s?.y).toBeGreaterThan(box.z);
      expect(s?.y).toBeLessThan(box.z + box.h);
    }
    expect(at('start')).toBeDefined();
    expect(at('depan_kos_a')).toBeDefined();
  });
});
