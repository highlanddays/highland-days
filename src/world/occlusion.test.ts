import { BoxGeometry, Group, Mesh, MeshLambertMaterial, PerspectiveCamera, Vector3, type BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic, type OwnedRange } from '../render/merge';
import { collapse, expand, fadeStep, OcclusionFader, ownersOf, slicePart } from './occlusion';

describe('fadeStep', () => {
  it('bergerak menuju target tanpa melewatinya', () => {
    expect(fadeStep(1, 0.3, 0.1, 5)).toBeCloseTo(0.5);
    expect(fadeStep(0.5, 0.3, 0.1, 5)).toBe(0.3);
    expect(fadeStep(0.3, 1, 0.1, 5)).toBeCloseTo(0.8);
    expect(fadeStep(0.9, 1, 0.1, 5)).toBe(1);
  });
});

const town = () => {
  const root = new Group();
  const cell = new Group();
  root.add(cell);
  const material = new MeshLambertMaterial({ color: '#c0a080' });
  const house = new Group();
  house.name = 'prop:building';
  const far = new Group();
  far.name = 'prop:building';
  far.position.x = 20;
  const wall = new Mesh(new BoxGeometry(4, 3, 1), material);
  wall.position.set(0, 1.5, 0);
  const roof = new Mesh(new BoxGeometry(4, 1, 2), new MeshLambertMaterial({ color: '#803020' }));
  roof.position.set(0, 3.5, 0);
  const other = new Mesh(new BoxGeometry(4, 3, 1), material);
  other.position.set(20, 1.5, 0);
  const bench = new Mesh(new BoxGeometry(1, 0.5, 0.5), material);
  bench.position.set(10, 0.25, 0);
  house.add(wall, roof);
  root.add(house, far);
  root.updateMatrixWorld(true);
  const owners = new Map([
    [wall, house],
    [roof, house],
    [other, far],
  ]);
  for (const m of [wall, roof, bench]) cell.attach(m);
  cell.add(other);
  mergeStatic(cell, owners);
  const merged = cell.children.filter((n): n is Mesh => n instanceof Mesh && n.name === 'merged');
  return { root, house, far, merged };
};

describe('rentang pemilik di mesh gabungan (P1B-11b1)', () => {
  it('bangunan beda warna jadi satu mesh; tiap bangunan punya rentang verteks sendiri', () => {
    const { house, far, merged } = town();
    expect(merged).toHaveLength(1);
    const ranges = merged[0]?.userData.owners as OwnedRange[];
    expect(ranges.map((r) => r.owner)).toEqual([house, far]);
    expect(ranges.map((r) => r.count)).toEqual([72, 36]);
    expect(ownersOf(merged).get(house)?.[0]).toMatchObject({ start: 0, count: 72 });
  });

  it('kempis & kembali utuh persis; salinan rentang berisi geometri pemilik saja', () => {
    const { house, merged } = town();
    const part = ownersOf(merged).get(house)?.[0];
    if (!part) throw new Error('tanpa rentang');
    const pos = part.mesh.geometry.getAttribute('position') as BufferAttribute;
    const before = Array.from(pos.array);
    expect(slicePart(part).getAttribute('position').count).toBe(72);
    const saved = collapse(part);
    const xs = new Set(Array.from({ length: 72 }, (_, i) => pos.getX(i)));
    expect(xs.size).toBe(1);
    expect(pos.getX(72)).toBe(before[72 * 3]);
    expand(part, saved);
    expect(Array.from(pos.array)).toEqual(before);
  });

  it('pemudar mengenai bangunan gabungan lewat segitiganya, memudarkan salinan & memulihkan saat bebas', () => {
    const { root, house, far, merged } = town();
    const fader = new OcclusionFader();
    fader.setCandidates([house, far], merged);
    const camera = new PerspectiveCamera();
    camera.position.set(0, 2, 10);
    root.add(camera);
    camera.updateMatrixWorld(true);
    fader.update(camera, [new Vector3(0, 1, -3)], null);
    expect(fader.occluding()).toEqual(['prop:building']);
    const copies = root.getObjectsByProperty('name', 'fading');
    expect(copies).toHaveLength(1);
    fader.update(camera, [new Vector3(0, 1, -3)], null);
    expect(fader.occluding()).toEqual(['prop:building']);
    fader.update(camera, [new Vector3(10, 1, -3)], null);
    expect(fader.occluding()).toEqual([]);
    expect(root.getObjectsByProperty('name', 'fading')).toHaveLength(0);
    const pos = merged[0]?.geometry.getAttribute('position');
    expect(new Set(Array.from({ length: 72 }, (_, i) => pos?.getX(i))).size).toBeGreaterThan(1);
  });
});
