import { Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { markGlow } from '../render/glow';
import { NodeIndex } from './nodes';

const head = { x: 0, y: 5, z: 0 };

function chunk(name: string, x: number): Group {
  const g = new Group();
  g.name = name;
  g.position.x = x;
  const house = new Group();
  house.name = 'prop:building';
  house.add(new Mesh(new BoxGeometry(), new MeshLambertMaterial()));
  const lamp = new Group();
  lamp.name = 'prop:street_lamp';
  const bulb = new MeshBasicMaterial();
  markGlow(bulb, { intensity: 1, color: '#ffffff' });
  lamp.add(new Mesh(new BoxGeometry(), bulb));
  const flowers = new Group();
  flowers.name = 'flowers';
  g.add(house, lamp, flowers);
  return g;
}

function world() {
  const root = new Group();
  const stream = new Group();
  const a = chunk('chunk:0:0', 0);
  const b = chunk('chunk:1:0', 64);
  stream.add(a, b);
  const loose = new Group();
  loose.name = 'prop:tree';
  root.add(stream, loose);
  root.updateMatrixWorld(true);
  return { root, stream, a, b };
}

describe('indeks node dunia per chunk (P1B-36b)', () => {
  it('mengumpulkan prop, lampu, bunga & material menyala dari chunk dan dari luar chunk', () => {
    const { root } = world();
    const found = new NodeIndex(head).collect(root);
    expect(found.props.map((p) => p.name).sort()).toEqual([
      'prop:building',
      'prop:building',
      'prop:street_lamp',
      'prop:street_lamp',
      'prop:tree',
    ]);
    expect(found.lamps.map((l) => l.x).sort((p, q) => p - q)).toEqual([0, 64]);
    expect(found.lamps[0]?.y).toBe(5);
    expect(found.flowers).toHaveLength(2);
    expect(found.glowing).toHaveLength(2);
  });

  it('chunk yang sudah dipindai tidak dipindai ulang; chunk baru saja yang dipindai; chunk yang dilepas hilang dari hasil', () => {
    const { root, stream, b } = world();
    const index = new NodeIndex(head);
    index.collect(root);
    expect(index.scanned).toBe(2);
    index.collect(root);
    expect(index.scanned).toBe(2);
    const c = chunk('chunk:2:0', 128);
    stream.add(c);
    c.updateMatrixWorld(true);
    const after = index.collect(root);
    expect(index.scanned).toBe(3);
    expect(after.lamps.map((l) => l.x).sort((p, q) => p - q)).toEqual([0, 64, 128]);
    b.removeFromParent();
    const fewer = index.collect(root);
    expect(index.scanned).toBe(3);
    expect(fewer.lamps.map((l) => l.x).sort((p, q) => p - q)).toEqual([0, 128]);
  });
});
