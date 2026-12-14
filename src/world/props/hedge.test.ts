import { Box3, Mesh, Vector3, type BufferAttribute } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TEA_ROW } from '../../config/world';
import { hedgeGeometry, teaRow } from './hedge';

const meshes = (length: number, seed = 0) => {
  const out: Mesh[] = [];
  teaRow(length, seed).traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
};

describe('baris kebun teh menyambung (P1B-34b)', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      fillRect: () => undefined,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: () => undefined,
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('satu pagar tanaman utuh sepanjang baris, bukan deretan bola', () => {
    const list = meshes(10);
    expect(list).toHaveLength(1);
    const box = new Box3().setFromObject(teaRow(10));
    expect(box.max.x - box.min.x).toBeGreaterThan(10);
    expect(box.max.x - box.min.x).toBeLessThan(10.6);
    expect(box.max.y).toBeLessThan(1);
    expect(box.max.y).toBeGreaterThan(TEA_ROW.height * 0.85);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.1);
    const tris = (list[0]?.geometry.index?.count ?? 0) / 3;
    expect(tris / 10).toBeLessThan(160);
  });

  it('semua baris berbagi satu material daun bertekstur dengan warna sudut gelap di pangkal', () => {
    const [a] = meshes(6, 0.1);
    const [b] = meshes(9, 0.7);
    expect(a?.material).toBe(b?.material);
    const g = hedgeGeometry(4, 0.3);
    const y = g.getAttribute('position');
    const c = g.getAttribute('color');
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < y.count; i++) {
      if (y.getY(i) < 0.1) low = Math.min(low, c.getX(i));
      if (y.getY(i) > TEA_ROW.height * 0.9) high = Math.max(high, c.getX(i));
    }
    expect(low).toBeLessThan(high);
  });

  it('permukaan bergelombang tak beraturan & berbeda antar baris', () => {
    const top = (seed: number) => {
      const p = hedgeGeometry(8, seed).getAttribute('position');
      const ys: number[] = [];
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) < 0.05 && p.getY(i) > 0.6) ys.push(p.getY(i));
      return ys;
    };
    const a = top(0.2);
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(0.02);
    expect(top(0.2)).toEqual(a);
    expect(top(0.9)).not.toEqual(a);
  });

  it('sisi menghadap keluar & ujung tertutup membulat', () => {
    const g = hedgeGeometry(5, 0.4);
    const p = g.getAttribute('position');
    const index = g.index?.array ?? [];
    const v = (i: number) => new Vector3(p.getX(i), p.getY(i), p.getZ(i));
    let bad = 0;
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [v(index[t] ?? 0), v(index[t + 1] ?? 0), v(index[t + 2] ?? 0)];
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.lengthSq() < 1e-12) continue;
      const centre = a.clone().add(b).add(c).divideScalar(3);
      const out = centre.clone().sub(new Vector3(Math.sign(centre.x) * Math.max(0, Math.abs(centre.x) - 2), TEA_ROW.belly, 0));
      if (n.dot(out) < 0) bad++;
    }
    expect(bad).toBe(0);
    const box = new Box3().setFromBufferAttribute(p as BufferAttribute);
    expect(box.max.x).toBeCloseTo(2.5 + TEA_ROW.cap, 5);
  });

  it('baris sangat pendek tetap utuh', () => {
    expect(meshes(0.2)).toHaveLength(1);
    expect(hedgeGeometry(0.2).getAttribute('position').count).toBeGreaterThan(0);
  });
});
