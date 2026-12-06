import { describe, expect, it } from 'vitest';
import { TREE_WIND } from '../../config/world';
import { treeSway } from './trees';

const root = { x: 12, z: 7 };
const top = { bend: 1, flutter: 1 };
const limit = TREE_WIND.amp + TREE_WIND.gust + TREE_WIND.flutter * 2;

describe('treeSway (cermin shader angin pohon)', () => {
  it('pangkal batang diam, pucuk bergerak', () => {
    expect(treeSway(root, [0, 0, 0], { bend: 0, flutter: 0 }, 3.2)).toEqual([0, 0, 0]);
    const moved = treeSway(root, [0.3, 4, -0.2], top, 3.2);
    expect(Math.hypot(...moved)).toBeGreaterThan(0);
  });

  it('simpangan kecil & terbatas: pohon bergoyang pelan, tidak melayang', () => {
    for (let t = 0; t < 30; t += 0.37) {
      const [x, y, z] = treeSway(root, [1, 3, 2], top, t);
      expect(Math.abs(x)).toBeLessThanOrEqual(limit);
      expect(Math.abs(y)).toBeLessThanOrEqual(TREE_WIND.flutter);
      expect(Math.abs(z)).toBeLessThanOrEqual(limit);
    }
  });

  it('berubah menurut waktu, dan pohon di tempat berbeda tidak bergoyang serempak', () => {
    const a = treeSway(root, [0, 4, 0], { bend: 1, flutter: 0 }, 1);
    expect(treeSway(root, [0, 4, 0], { bend: 1, flutter: 0 }, 1.6)).not.toEqual(a);
    expect(treeSway({ x: 40, z: 31 }, [0, 4, 0], { bend: 1, flutter: 0 }, 1)).not.toEqual(a);
  });

  it('daun bergetar lebih banyak daripada batang di ketinggian sama', () => {
    let extra = 0;
    for (let t = 0; t < 10; t += 0.1) {
      const bark = treeSway(root, [0.5, 3, 0.5], { bend: 1, flutter: 0 }, t);
      const leaf = treeSway(root, [0.5, 3, 0.5], { bend: 1, flutter: 1 }, t);
      extra += Math.hypot(leaf[0] - bark[0], leaf[1] - bark[1], leaf[2] - bark[2]);
    }
    expect(extra / 100).toBeGreaterThan(TREE_WIND.flutter * 0.3);
  });
});
