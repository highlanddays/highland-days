import { HOUSE } from '../../src/config/world.ts';
import { distinctLook, type HouseLook } from '../../src/world/props/variety.ts';
import type { Point, VectorBuilder } from './lib.ts';
import { inDisc, random, scatter, type Keepout } from './scatter.ts';

export type TreeKind = 'tree' | 'pine' | 'bamboo' | 'banana';
export type Grove = [number, number, number, number, TreeKind[]];
export type Lot = [number, number, number, number];

export class Isi {
  readonly m: VectorBuilder;
  readonly keep: Keepout;
  readonly rand: () => number;

  constructor(m: VectorBuilder, keep: Keepout, seed: number) {
    this.m = m;
    this.keep = keep;
    this.rand = random(seed);
  }

  kampung(lots: readonly Lot[]): this {
    const { m, keep, rand } = this;
    const above = new Map<string, HouseLook>();
    for (const [k, [x0, z0, w0, h0]] of lots.entries())
      for (let z = z0 + 3; z < z0 + h0 - 2; z += 9) {
        let left: HouseLook | undefined;
        for (let x = x0 + 3; x < x0 + w0 - 2; x += 8.5) {
          const w = 4.5 + Math.round(rand() * 3) / 2;
          const d = 3.5 + Math.round(rand() * 2) / 2;
          const cx = x + (rand() - 0.5) * 2;
          const cz = z + (rand() - 0.5) * 2;
          if (rand() < 0.2 || !keep.free(cx, cz, Math.max(w, d) / 2 + 2)) continue;
          const seed = (Math.floor(rand() * 2 ** 30) ^ Math.floor(rand() * 2 ** 30)) >>> 0;
          const slot = `${String(k)}:${String(Math.round((x - x0) / 8.5))}`;
          const look = distinctLook(
            random(seed),
            w,
            [left, above.get(slot)].filter((l) => l !== undefined),
          );
          m.building(cx, cz, w, d, { ...look });
          keep.box(cx - w / 2, cz - d / 2, w, d + (look.gate === '' ? 0 : HOUSE.yard.d), 2.5);
          left = look;
          above.set(slot, look);
        }
      }
    return this;
  }

  plant(model: TreeKind, [x, z]: Point, spacing: number): this {
    if (this.keep.take(x, z, spacing / 2)) this.m.tree(model, x, z, 0.85 + this.rand() * 0.35);
    return this;
  }

  groves(groves: readonly Grove[]): this {
    const { keep, rand } = this;
    for (const [x, z, r, n, kinds] of groves)
      for (const p of scatter(rand, n, inDisc(x, z, r), ([px, pz]) => keep.free(px, pz, 2)))
        this.plant(kinds[Math.floor(rand() * kinds.length)] ?? 'tree', p, 4);
    return this;
  }

  undergrowth(bushes: number, rocks: number, sample: (rand: () => number) => Point, largest = 1.4): this {
    const { m, keep, rand } = this;
    for (const [x, z] of scatter(rand, bushes, sample, ([x, z]) => keep.free(x, z, 1.4))) {
      keep.circle(x, z, 1.4);
      m.prop('bush', x, z, { flowers: rand() < 0.35, scale: 0.8 + rand() * 0.5 });
    }
    for (const [x, z] of scatter(rand, rocks, sample, ([x, z]) => keep.free(x, z, 1))) {
      keep.circle(x, z, 1);
      m.rock(x, z, 0.7 + rand() * (largest - 0.7));
    }
    return this;
  }

  teaRows(x0: number, z0: number, length: number, rows: number): this {
    const { m, keep } = this;
    for (let r = 0; r < rows; r++) {
      const z = z0 + r * 2.4;
      let start: number | null = null;
      for (let x = x0; x <= x0 + length; x += 1) {
        const ok = x < x0 + length && keep.free(x, z, 0.6);
        if (ok) start ??= x;
        else if (start !== null) {
          const len = x - start;
          if (len >= 2) m.prop('tea_row', (start + x) / 2 - 0.5, z, { length: len }).block(start - 0.5, z - 0.45, len, 0.9);
          start = null;
        }
      }
    }
    keep.box(x0 - 1, z0 - 1, length + 1, rows * 2.4 + 0.5);
    return this;
  }
}
