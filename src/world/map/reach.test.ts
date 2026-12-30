import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { bakeVector } from '../vector/bake';
import { readBaked } from '../vector/load';
import type { VectorAreaInput } from '../vector/schema';
import { bodyBlocked, ledgeAt, walkLevel, type AreaData } from './logic';
import { pockets, reachFrom, reached as isReached } from './reach';

const rect = (x: number, z: number, w: number, d: number): [number, number][] => [
  [x, z],
  [x + w, z],
  [x + w, z + d],
  [x, z + d],
];

function world(): AreaData {
  const input: VectorAreaInput = {
    id: 'uji_jangkau',
    width: 40,
    height: 14,
    settings: { relief: 0 },
    shapes: [
      { kind: 'plateau', points: rect(2, 3, 6, 6), height: 1, edge: 'cliff' },
      { kind: 'plateau', points: rect(12, 3, 6, 6), height: 0.7, edge: 'cliff' },
      { kind: 'plateau', points: rect(22, 3, 6, 6), height: 1, edge: 'slope', width: 2 },
      { kind: 'plateau', points: rect(32, 3, 6, 6), height: 1, edge: 'cliff' },
    ],
    objects: [
      { kind: 'spawn', x: 20, y: 12, props: { id: 'start' } },
      { kind: 'prop', x: 35, y: 10, props: { model: 'stairs', w: 2, d: 2, dir: 'n', rise: 1 } },
    ],
  };
  const { baked, issues } = bakeVector(input);
  expect(issues).toEqual([]);
  const { area } = readBaked(baked);
  if (!area) throw new Error('area uji gagal dimuat');
  return area;
}

const area = world();
const start = { x: 20, y: 12 };
const tops = { cliff: [5, 6], low: [15, 6], slope: [25, 6], stairs: [35, 6] } as const;
const reached = (r: ReturnType<typeof reachFrom>, [x, y]: readonly [number, number]) => isReached(r, x, y);

describe('kontur campuran: bisa & tidak bisa dilewati', () => {
  it('pemanggang menandai pita tebing beserta tingginya, tapi tidak di lereng & tangga', () => {
    expect(ledgeAt(area, 1.9, 6)).toBeGreaterThan(0.9);
    expect(ledgeAt(area, 11.9, 6)).toBeGreaterThan(0.6);
    expect(ledgeAt(area, 11.9, 6)).toBeLessThan(PLAYER.ledge);
    expect(ledgeAt(area, 21, 6)).toBe(0);
    expect(ledgeAt(area, 35, 9.2)).toBe(0);
    expect(ledgeAt(area, 20, 12)).toBe(0);
  });

  it('undakan rendah hanya bisa dinaiki sambil melompat; tebing 1 m tidak, walau melompat', () => {
    const at = (x: number, y: number, lift: number) => bodyBlocked(area, x, y, walkLevel(area, x - 0.1, y), PLAYER, lift);
    expect(at(11.9, 6, 0)).toBe(true);
    expect(at(11.9, 6, PLAYER.jumpHeight)).toBe(false);
    expect(at(1.9, 6, 0)).toBe(true);
    expect(at(1.9, 6, PLAYER.jumpHeight)).toBe(true);
    expect(at(21, 6, 0)).toBe(false);
  });

  it('jalan kaki mencapai lereng & tangga; lompat menambah undakan rendah; tebing tanpa akses terkurung', () => {
    const walk = reachFrom(area, start, PLAYER, 0.25);
    expect(reached(walk, tops.slope)).toBe(true);
    expect(reached(walk, tops.stairs)).toBe(true);
    expect(reached(walk, tops.low)).toBe(false);
    expect(reached(walk, tops.cliff)).toBe(false);
    const jump = reachFrom(area, start, PLAYER, 0.25, PLAYER.jumpHeight);
    expect(reached(jump, tops.low)).toBe(true);
    expect(reached(jump, tops.cliff)).toBe(false);
    const lost = pockets(area, jump).filter((p) => p.size >= 1);
    expect(lost).toHaveLength(1);
    expect(lost[0]?.level).toBeCloseTo(1, 1);
    expect(lost[0]?.x).toBeGreaterThan(2);
    expect(lost[0]?.x).toBeLessThan(8);
  });

  it('jangkauan bisa dibatasi ke satu jendela supaya peta luas diuji per kawasan rinci (P1B-37b2b2b1)', () => {
    const box = { x0: 19, y0: 0, x1: 31, y1: area.height };
    const part = reachFrom(area, start, PLAYER, 0.25, 0, box);
    expect(part.x0).toBeGreaterThanOrEqual(box.x0);
    expect(part.x0 + part.cols * part.step).toBeLessThanOrEqual(box.x1);
    expect(reached(part, tops.slope)).toBe(true);
    expect(reached(part, tops.stairs)).toBe(false);
    expect(pockets(area, part).filter((p) => p.size >= 1)).toEqual([]);
  });
});
