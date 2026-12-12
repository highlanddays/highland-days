import { Group, Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { freezeStatic } from './freeze';

const tree = () => {
  const root = new Group();
  const house = new Group();
  const wall = new Mesh();
  const arrow = new Mesh();
  const tip = new Object3D();
  root.position.set(10, 0, 0);
  wall.position.set(1, 2, 3);
  arrow.position.y = 1;
  arrow.userData.dynamic = true;
  arrow.add(tip);
  house.add(wall, arrow);
  root.add(house);
  return { root, house, wall, arrow, tip };
};

describe('freezeStatic', () => {
  it('membekukan node diam dan menyisakan node dinamis', () => {
    const { root, house, wall, arrow, tip } = tree();
    expect(freezeStatic(root)).toBe(false);
    expect([root, house, wall].every((n) => !n.matrixAutoUpdate)).toBe(true);
    expect(arrow.matrixAutoUpdate && tip.matrixAutoUpdate).toBe(true);
    expect(wall.userData.frozen).toBe(true);
    expect(house.userData.frozen).toBeUndefined();
  });

  it('matriks dunia dihitung sekali dan tetap benar', () => {
    const { root, wall } = tree();
    freezeStatic(root);
    expect(wall.matrixWorld.elements.slice(12, 15)).toEqual([11, 2, 3]);
    wall.position.x = 99;
    root.updateMatrixWorld();
    expect(wall.matrixWorld.elements[12]).toBe(11);
  });

  it('node dinamis tetap mengikuti posisinya tiap frame', () => {
    const { root, arrow } = tree();
    freezeStatic(root);
    arrow.position.y = 5;
    root.updateMatrixWorld();
    expect(arrow.matrixWorld.elements[13]).toBe(5);
  });

  it('subtree tanpa objek dinamis seluruhnya beku', () => {
    const root = new Group();
    root.add(new Mesh(), new Group().add(new Mesh()));
    expect(freezeStatic(root)).toBe(true);
    expect(root.userData.frozen).toBe(true);
  });
});

describe('freezeStatic melewati subtree beku', () => {
  it('tanpa paksaan tidak menelusuri anak, dengan paksaan tetap dihitung', () => {
    const root = new Group();
    const still = new Group();
    const leaf = new Mesh();
    still.add(leaf);
    root.add(still);
    freezeStatic(root);
    let visits = 0;
    const original = leaf.updateMatrixWorld.bind(leaf);
    leaf.updateMatrixWorld = (force?: boolean) => {
      visits += 1;
      original(force);
    };
    root.updateMatrixWorld();
    expect(visits).toBe(0);
    root.position.x = 4;
    root.updateMatrix();
    root.updateMatrixWorld(true);
    expect(visits).toBe(1);
    expect(leaf.matrixWorld.elements[12]).toBe(4);
  });
});
