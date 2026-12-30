import { Group, type Material, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Bridge } from './map/logic';
import { disposeTree } from './build';
import { teaRow } from './props/hedge';
import { decal } from './props/kos-life';
import { box, color, metal } from './props/kit';
import { lampLens, lampPool } from './props/utility';
import { bridgeMesh } from './water/bridge';

const bridge = (style: string): Bridge => ({
  x: 0,
  y: 0,
  w: 8,
  h: 2,
  cx: 4,
  cy: 1,
  length: 8,
  width: 2,
  angle: 0,
  ux: 1,
  uy: 0,
  rails: true,
  deck: 0.4,
  arch: 0.3,
  style,
});

const materialsOf = (root: Object3D): Set<Material> => {
  const out = new Set<Material>();
  root.traverse((n) => {
    if (n instanceof Mesh) for (const m of [n.material].flat() as Material[]) out.add(m);
  });
  return out;
};

const MAKERS: [string, () => Object3D][] = [
  ['jembatan kayu', () => bridgeMesh(bridge('wood'))],
  ['dermaga', () => bridgeMesh(bridge('pier'))],
  ['jembatan beton', () => bridgeMesh(bridge('concrete'))],
  ['baris teh', () => teaRow(4)],
  ['noda dinding', () => decal('streak', 2, 1, 0, 0, 0)],
  ['cat polos & logam', () => new Group().add(box(1, 1, 1, color('#123456')), box(1, 1, 1, metal('#7d8388')))],
  ['lampu jalan', () => new Group().add(box(1, 1, 1, lampLens()), box(1, 1, 1, lampPool()))],
];

describe('material bersama bertahan saat potongan peta lama dibuang (P1B-37b2b2b2a)', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      fillRect: () => undefined,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: () => undefined,
      createRadialGradient: () => ({ addColorStop: () => undefined }),
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it.each(MAKERS)('%s: membuang satu tidak membuang material yang masih dipakai lainnya', (_, make) => {
    const old = make();
    const kept = materialsOf(make());
    expect([...materialsOf(old)].some((m) => kept.has(m))).toBe(true);
    const lost: string[] = [];
    for (const m of kept)
      m.addEventListener('dispose', () => {
        lost.push(m.name || m.type);
      });
    disposeTree(old);
    expect(lost).toEqual([]);
  });

  it('material milik satu benda tetap dibuang bersamanya', () => {
    const old = bridgeMesh(bridge('concrete'));
    let freed = 0;
    for (const m of materialsOf(old))
      m.addEventListener('dispose', () => {
        freed++;
      });
    disposeTree(old);
    expect(freed).toBeGreaterThan(0);
  });
});
