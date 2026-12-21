import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { disposeTree } from '../world/build';
import { mergeStatic } from './merge';
import { release, sharedBox, sharedBoxes } from './segments';

describe('geometri kotak bersama (P1B-36b)', () => {
  it('ukuran sama memakai geometri yang sama, ukuran beda punya sendiri', () => {
    const a = sharedBox(1.25, 2, 0.5);
    expect(sharedBox(1.25, 2, 0.5)).toBe(a);
    expect(sharedBox(1.25, 2, 0.75)).not.toBe(a);
    expect(a.userData.shared).toBe(true);
    expect(sharedBoxes()).toBeGreaterThanOrEqual(2);
  });

  it('release tidak membuang geometri bersama, tapi membuang geometri milik sendiri', () => {
    const shared = sharedBox(3, 1, 1);
    const own = new BoxGeometry(1, 1, 1);
    const sharedDispose = vi.spyOn(shared, 'dispose');
    const ownDispose = vi.spyOn(own, 'dispose');
    release(shared);
    release(own);
    expect(sharedDispose).not.toHaveBeenCalled();
    expect(ownDispose).toHaveBeenCalledOnce();
  });

  it('digabung & dibongkar tidak merusak geometri bersama yang masih dipakai prop lain', () => {
    const geometry = sharedBox(2, 2, 2);
    const before = Array.from(geometry.getAttribute('position').array);
    const spy = vi.spyOn(geometry, 'dispose');
    const material = new MeshLambertMaterial();
    const cell = new Group();
    const a = new Mesh(geometry, material);
    const b = new Mesh(geometry, material);
    b.position.x = 5;
    cell.add(a, b);
    mergeStatic(cell);
    const keeper = new Group().add(new Mesh(geometry, material));
    disposeTree(keeper);
    expect(spy).not.toHaveBeenCalled();
    expect(Array.from(geometry.getAttribute('position').array)).toEqual(before);
  });
});
