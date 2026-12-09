import { Box3, Mesh } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TEA_ROW } from '../../config/world';
import { teaRow } from './models';

describe('baris kebun teh (P1B-10c3)', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      fillRect: () => undefined,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: () => undefined,
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('satu deret gumpalan daun sepanjang baris, rendah & ringan', () => {
    const row = teaRow(10);
    const blobs: Mesh[] = [];
    row.traverse((o) => {
      if (o instanceof Mesh) blobs.push(o as Mesh);
    });
    expect(blobs).toHaveLength(Math.round(10 / TEA_ROW.blob));
    const box = new Box3().setFromObject(row);
    expect(box.max.x - box.min.x).toBeGreaterThan(10);
    expect(box.max.x - box.min.x).toBeLessThan(10.6);
    expect(box.max.y).toBeLessThan(1);
    const tris = blobs.reduce((n, b) => n + (b.geometry.index?.count ?? 0) / 3, 0);
    expect(tris / 10).toBeLessThan(160);
    expect(new Set(blobs.map((b) => b.material)).size).toBe(1);
  });

  it('baris sangat pendek tetap punya satu gumpalan', () => {
    let n = 0;
    teaRow(0.2).traverse((o) => {
      if (o instanceof Mesh) n++;
    });
    expect(n).toBe(1);
  });
});
