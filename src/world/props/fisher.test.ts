import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { FISHER_STALL } from '../../config/world';
import { fisherGoods } from './fisher';
import { fisherBlocks, turnPoint } from './fisher-plan';
import { assetsFor } from './logic';

const overlap = (a: { x: number; z: number; w: number; d: number }, b: typeof a) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;

describe('lapak nelayan (P1B-18c)', () => {
  it('gubuk, dua tiang depan, alat pancing & dagangan tidak saling tumpang dan berada di tapak lapak', () => {
    const blocks = fisherBlocks();
    expect(blocks).toHaveLength(5);
    blocks.forEach((a, i) => {
      for (const b of blocks.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    });
    for (const b of blocks) expect(Math.abs(b.x) + b.w / 2).toBeLessThanOrEqual(FISHER_STALL.width / 2 + 0.05);
    const [shack, ...rest] = blocks;
    for (const b of rest) expect(b.z).toBeGreaterThan(shack?.z ?? 0);
  });

  it('tempat berdiri NPC di dalam gubuk, dagangan di depan tiang agar terlihat dari kamera atas', () => {
    const { shack, anchor, display, posts } = FISHER_STALL;
    expect(anchor[0]).toBeGreaterThan(shack.x0);
    expect(anchor[0]).toBeLessThan(shack.x1);
    expect(anchor[1]).toBeGreaterThan(shack.z0);
    expect(anchor[1]).toBeLessThan(shack.z1);
    expect(display.z).toBeGreaterThan(Math.max(...posts.map(([, z]) => z)));
  });

  it('titik lokal diputar sama seperti tapak prop berputar', () => {
    const [x, z] = turnPoint(10, 20, 90, [1, 0]);
    expect(x).toBeCloseTo(10, 6);
    expect(z).toBeCloseTo(21, 6);
    expect(turnPoint(10, 20, 0, [1, 2])).toEqual([11, 22]);
  });

  it('menghitung kotak ikan, ikan, alat pancing & pelampung', () => {
    const g = new Group();
    const box = new Group();
    box.name = 'kotak-ikan-mackerel';
    for (const name of ['ikan', 'ikan']) box.add(Object.assign(new Group(), { name }));
    g.add(box, Object.assign(new Group(), { name: 'alat-pancing' }), Object.assign(new Group(), { name: 'pelampung' }));
    expect(fisherGoods(g)).toEqual({ boxes: 1, fish: 2, gear: 1, buoys: 1 });
  });

  it('memuat model lapak, kotak styrofoam, krat, ikan, alat pancing & pelampung', () => {
    const { file, box, display, fish, gear, buoy } = FISHER_STALL;
    expect(assetsFor(['fisher_stall'])).toEqual(
      [file, box.file, display.crate.file, fish.mackerel.file, fish.bream.file, gear.file, buoy.file].sort(),
    );
  });
});
