import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { TENDA } from '../../config/world';
import { warungTenda } from './tenda';
import { tendaBlocks, type TendaSpec } from './tenda-plan';

const VARIANTS: Partial<TendaSpec>[] = TENDA.terpal.map((terpal, i) => ({ terpal, mirror: i % 2 === 1, seed: i + 3 }));

const named = (root: Object3D, name: string): Box3[] => {
  root.updateMatrixWorld(true);
  const out: Box3[] = [];
  root.traverse((n) => {
    if (n instanceof Mesh && n.name === name) out.push(new Box3().setFromObject(n));
  });
  return out;
};

describe('denah warung tenda (P1B-25b2c)', () => {
  it.each([false, true])('gerobak & meja berada di dalam tenda tanpa saling tumpang (cermin %s)', (mirror) => {
    const [cart, seats] = tendaBlocks({ mirror });
    for (const b of [cart, seats]) {
      expect(Math.abs(b?.x ?? 99) + (b?.w ?? 0) / 2).toBeLessThanOrEqual(TENDA.w / 2);
      expect(Math.abs(b?.z ?? 99) + (b?.d ?? 0) / 2).toBeLessThanOrEqual(TENDA.d / 2);
    }
    const apart = (cart?.z ?? 0) - (cart?.d ?? 0) / 2 - ((seats?.z ?? 0) + (seats?.d ?? 0) / 2);
    expect(apart).toBeGreaterThan(0.3);
  });
});

describe('model warung tenda (P1B-25b2c)', () => {
  beforeAll(stubCanvas);

  it.each(VARIANTS)('tanpa z-fighting: %j', (v) => {
    expect(fightingPairs(solidBoxes(warungTenda(v, 'Pecel Lele')))).toEqual([]);
  });

  it('enam tiang baja menapak tanah & menopang terpal miring ke belakang', () => {
    const root = warungTenda();
    const posts = named(root, 'tiang-baja');
    expect(posts).toHaveLength(6);
    for (const p of posts) expect(p.min.y).toBeLessThan(0.01);
    const front = Math.max(...posts.map((p) => p.max.y));
    const back = Math.min(...posts.map((p) => p.max.y));
    expect(front - back).toBeGreaterThan(0.2);
    const [roof] = named(root, 'terpal');
    expect(roof?.max.y).toBeGreaterThan(front);
  });

  it('isi warung: gerobak berkaca dengan lauk & wajan, meja panjang, dua bangku, kaleng kerupuk, bohlam', () => {
    const root = warungTenda({}, 'Nasi Goreng');
    expect(named(root, 'etalase')).toHaveLength(1);
    expect(named(root, 'lauk').length).toBeGreaterThan(0);
    expect(named(root, 'wajan')).toHaveLength(1);
    expect(named(root, 'meja-panjang')).toHaveLength(1);
    expect(named(root, 'bangku-panjang')).toHaveLength(2);
    expect(named(root, 'kaleng-kerupuk')).toHaveLength(TENDA.tins);
    expect(named(root, 'bohlam')).toHaveLength(1);
    expect(named(root, 'spanduk')).toHaveLength(1);
    expect(named(warungTenda(), 'spanduk')).toHaveLength(0);
  });
});
