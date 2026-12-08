import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BULLETIN } from '../../config/world';
import { bulletinBoard } from './boards';

const named = (root: Object3D, name: string): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.name === name) out.push(o as Mesh);
  });
  return out;
};

describe('papan buletin fisik', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      font: '',
      textBaseline: '',
      fillRect: () => undefined,
      fillText: () => undefined,
      strokeRect: () => undefined,
      measureText: () => ({ width: 60 }),
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('dua tiang, papan bertepi, kertas pengumuman berpin & atap kecil di atas tiang', () => {
    const board = bulletinBoard('Kebun Warga');
    const notes = named(board, 'pengumuman')[0];
    expect(notes?.geometry.getAttribute('color').count).toBe(BULLETIN.notes.length * 36);
    expect(named(board, 'papan-gabus')).toHaveLength(1);
    expect(named(board, 'judul-papan')).toHaveLength(1);
    expect(named(bulletinBoard(), 'judul-papan')).toHaveLength(0);
    const box = new Box3().setFromObject(board);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(BULLETIN.post);
    expect(box.max.x - box.min.x).toBeGreaterThan(BULLETIN.w);
  });
});
