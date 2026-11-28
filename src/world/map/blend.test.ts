import { describe, expect, it } from 'vitest';
import { GROUND_LAYERS } from '../../config/ground';
import { HEIGHT_STEP } from '../../config/world';
import { cornerMix, layerIndex, quadBlend, solidBlend } from './blend';

const area = (rows: string[][], levels?: number[][]) => ({
  width: rows[0]?.length ?? 0,
  height: rows.length,
  terrain: rows.flat(),
  level: (x: number, y: number) => levels?.[y]?.[x] ?? 0,
});

describe('perpaduan jenis tanah', () => {
  it('layerIndex mengikuti urutan GROUND_LAYERS, tak dikenal = rumput', () => {
    expect(layerIndex('grass')).toBe(0);
    expect(layerIndex('carpet')).toBe(GROUND_LAYERS.indexOf('carpet'));
    expect(layerIndex('lava')).toBe(0);
    expect(layerIndex(undefined)).toBe(0);
  });

  it('sudut di antara rumput & jalan setapak bercampur rata', () => {
    const a = area([
      ['grass', 'path'],
      ['grass', 'path'],
    ]);
    const mix = cornerMix(a, 0, 0, 1, 1);
    expect(mix.get(layerIndex('grass'))).toBeCloseTo(0.5);
    expect(mix.get(layerIndex('path'))).toBeCloseTo(0.5);
  });

  it('permukaan buatan (aspal, paving) tetap bertepi tegas & tidak ikut tercampur', () => {
    const a = area([['grass', 'asphalt']]);
    expect([...cornerMix(a, 1, 0, 1, 0)]).toEqual([[layerIndex('asphalt'), 1]]);
    expect(cornerMix(a, 0, 0, 1, 0).has(layerIndex('asphalt'))).toBe(false);
  });

  it('tidak bercampur melewati tebing (beda ketinggian)', () => {
    const a = area([['grass', 'dirt']], [[0, HEIGHT_STEP]]);
    expect(cornerMix(a, 0, 0, 1, 0).has(layerIndex('dirt'))).toBe(false);
  });

  it('quadBlend: maks 4 lapisan, bobot tiap sudut berjumlah 1, sudut dalam penuh milik petak sendiri', () => {
    const a = area([
      ['grass', 'path'],
      ['sand', 'dirt'],
    ]);
    const corners = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ].map(([cx, cy]) => cornerMix(a, 0, 0, cx ?? 0, cy ?? 0));
    const q = quadBlend(corners, layerIndex('grass'));
    expect(q.layers).toHaveLength(4);
    for (const w of q.weights) expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    const at = (layer: string, corner: number) => {
      const i = q.layers.indexOf(layerIndex(layer));
      return i < 0 ? 0 : (q.weights[corner]?.[i] ?? 0);
    };
    expect(at('grass', 0)).toBeCloseTo(1);
    expect(at('grass', 2)).toBeCloseTo(0.25);
  });

  it('solidBlend: satu lapisan penuh', () => {
    expect(solidBlend(3, 2)).toEqual({
      layers: [3, 3, 3, 3],
      weights: [
        [1, 0, 0, 0],
        [1, 0, 0, 0],
      ],
    });
  });
});
