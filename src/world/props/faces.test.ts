import type { Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fightingPairs, solidBoxes, stubCanvas } from '../../../tests/support/faces';
import { PROP_MODELS, type PropModel } from '../../config/world';
import { ROOFS, building } from './buildings';
import { FRONTS, GATES, PLANS, WINDOW_STYLES } from './variety';
import { PROP_FACTORIES } from './registry';
import { minimarket, ruko } from './commerce';

const FROM_FILES: ReadonlySet<PropModel> = new Set([
  'tree',
  'pine',
  'bamboo',
  'banana',
  'bush',
  'rock',
  'pot',
  'bed',
  'wardrobe',
  'desk',
  'chair',
  'sofa',
  'tv',
  'coffee_table',
  'rug',
  'bookshelf',
  'kitchen',
  'fridge',
  'dining_table',
  'vanity',
]);

const report = (root: Object3D) =>
  fightingPairs(solidBoxes(root)).map(
    ([a, b]) => `${JSON.stringify(a.min)}..${JSON.stringify(a.max)} ~ ${JSON.stringify(b.min)}..${JSON.stringify(b.max)}`,
  );

describe('tanpa permukaan sebidang yang saling menimpa (z-fighting / kedip)', () => {
  beforeAll(stubCanvas);

  it.each(PROP_MODELS.filter((m) => !FROM_FILES.has(m)))('%s', (model) => {
    const root = PROP_FACTORIES[model]({}, 1);
    expect(report(root)).toEqual([]);
  });

  it.each(ROOFS.flatMap((roof) => [1, 2, 3].map((floors) => [roof, floors] as const)))(
    'gedung atap %s %i lantai, semua kelengkapan',
    (roof, floors) => {
      for (const extra of [
        {},
        { porch: true, ac: true, bars: true, awning: '#c33', sign: 'Toko', shutters: '#4f8a5a' },
        { zinc: true, wall: 'brick' as const },
      ])
        expect(report(building({ roof, floors, ...extra }))).toEqual([]);
    },
  );

  it.each(PLANS.flatMap((plan) => (['gable', 'hip', 'shed', 'flat'] as const).map((roof) => [plan, roof] as const)))(
    'rumah denah %s atap %s: semua bagian depan, pagar, gaya jendela, cermin & kanopi (P1B-25a)',
    (plan, roof) => {
      let i = 0;
      for (const front of FRONTS)
        for (const gate of GATES) {
          i++;
          const look = {
            plan,
            roof,
            front,
            gate,
            window: WINDOW_STYLES[i % WINDOW_STYLES.length],
            floors: 1 + (i % 2),
            mirror: i % 3 === 0,
            canopy: i % 2 === 0,
          };
          expect(report(building({ w: 6.5, d: 4.5, ...look })), JSON.stringify(look)).toEqual([]);
        }
    },
  );

  it.each([1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => [2, 3].map((floors) => [seed, floors] as const)))(
    'ruko benih %i, %i lantai: semua jenis depan, papan & kelengkapan (P1B-25b1)',
    (seed, floors) => {
      const signs = ['Fotokopi', 'Apotek', 'Bakso', 'Optik', 'Toko Kain'];
      expect(report(ruko({ units: 5, floors, d: 9, signs, seed }))).toEqual([]);
    },
  );

  it.each([1, 2, 3])('minimarket benih %i (P1B-25b1)', (seed) => {
    expect(report(minimarket('WargaMart', seed))).toEqual([]);
  });
});
