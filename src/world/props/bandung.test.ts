import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { POS_RONDA, WARUNG } from '../../config/world';
import { JULANG, building, glass } from './buildings';
import { posRonda, warung } from './bandung';

const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
};

const named = (root: Object3D, name: string) => meshes(root).filter((m) => m.name === name);

describe('model khas Bandung rakitan sendiri', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      font: '',
      fillRect: () => undefined,
      fillText: () => undefined,
      strokeRect: () => undefined,
      measureText: () => ({ width: 40 }),
      textBaseline: '',
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('atap julang ngapak: pelana curam + 2 sayap landai + capit gunting di kedua ujung bubungan', () => {
    const house = building({ roof: 'julang', w: 6, d: 5 });
    expect(named(house, 'julang-wing')).toHaveLength(2);
    expect(named(house, 'capit-gunting')).toHaveLength(4);
    const gable = new Box3().setFromObject(building({ roof: 'gable', w: 6, d: 5 }));
    const julang = new Box3().setFromObject(house);
    expect(julang.max.y).toBeGreaterThan(gable.max.y + 0.3);
    expect(julang.max.z - julang.min.z).toBeGreaterThan(gable.max.z - gable.min.z + JULANG.wing);
  });

  it('pos ronda: 4 tiang bambu di atas umpak, bale papan berpagar bambu, atap genteng berbubungan bambu & kentongan', () => {
    const pos = posRonda();
    expect(named(pos, 'kentongan')).toHaveLength(1);
    expect(named(pos, 'bubungan-bambu')).toHaveLength(1);
    const box = new Box3().setFromObject(pos);
    expect(box.max.x - box.min.x).toBeGreaterThan(POS_RONDA.w);
    expect(box.max.y).toBeGreaterThan(POS_RONDA.plinth + POS_RONDA.post + POS_RONDA.roof.rise);
    expect(box.min.y).toBeCloseTo(0, 2);
  });

  it('warung bilik: etalase kaca, atap seng miring ke depan, renteng jajanan & papan nama opsional', () => {
    const shop = warung('Warung');
    expect(named(shop, 'etalase')[0]?.material).toBe(glass());
    const hanging = named(shop, 'renteng');
    expect(hanging).toHaveLength(1);
    expect(hanging[0]?.geometry.getAttribute('color').count).toBe(WARUNG.sachets.length * 36);
    expect(named(shop, 'papan-warung')).toHaveLength(1);
    expect(named(warung(), 'papan-warung')).toHaveLength(0);
    const roof = new Box3().setFromObject(named(shop, 'atap-seng')[0] ?? shop);
    expect(roof.max.z).toBeGreaterThan(WARUNG.d / 2 + WARUNG.roof.over - 0.1);
  });
});
