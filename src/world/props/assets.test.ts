import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bounds, seat } from './assets';

describe('model aset berdiri tepat di titik pasangnya (P1B-43)', () => {
  it('bagian set yang punya geser bawaan tetap berpusat di titik pasang', () => {
    const part = new Mesh(new BoxGeometry(1, 0.6, 0.8));
    part.position.set(-2.8, 0.4, -2.12);
    const holder = new Group().add(seat(part));
    holder.position.set(10, 0, 20);
    const box = bounds(holder);
    const center = box.getCenter(new Vector3());
    expect(center.x).toBeCloseTo(10, 6);
    expect(center.z).toBeCloseTo(20, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
  });

  it('model tanpa geser bawaan tetap berpusat', () => {
    const part = new Mesh(new BoxGeometry(2, 1, 2).translate(0.5, 0.5, -0.3));
    const box = bounds(new Group().add(seat(part)));
    expect(box.getCenter(new Vector3()).x).toBeCloseTo(0, 6);
    expect(box.getCenter(new Vector3()).z).toBeCloseTo(0, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
  });
});
