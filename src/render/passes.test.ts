import {
  BoxGeometry,
  DoubleSide,
  FrontSide,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
} from 'three';
import { describe, expect, it } from 'vitest';
import { singlePass, stablePasses } from './passes';

describe('pass gambar stabil', () => {
  it('material transparan dua sisi digambar satu kali (tanpa ganti program tiap frame), yang lain tidak diubah', () => {
    const glass = new MeshBasicMaterial({ transparent: true, side: DoubleSide });
    const solid = new MeshBasicMaterial({ side: DoubleSide });
    const front = new MeshBasicMaterial({ transparent: true, side: FrontSide });
    for (const m of [glass, solid, front]) singlePass(m);
    expect(glass.forceSinglePass).toBe(true);
    expect(solid.forceSinglePass).toBe(false);
    expect(front.forceSinglePass).toBe(false);
  });

  it('mesh instanced & skinned memakai material bayangan sendiri supaya tidak bergantian dengan mesh biasa', () => {
    const geometry = new BoxGeometry();
    const rocks = new InstancedMesh(geometry, new MeshLambertMaterial(), 4);
    const rocks2 = new InstancedMesh(geometry, new MeshLambertMaterial(), 4);
    const body = new SkinnedMesh(geometry, new MeshLambertMaterial());
    body.bind(new Skeleton([]));
    const plain = new Mesh(geometry, new MeshLambertMaterial());
    for (const m of [rocks, rocks2, body, plain]) stablePasses(m);
    expect(rocks.customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(rocks2.customDepthMaterial).toBe(rocks.customDepthMaterial);
    expect(body.customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(body.customDepthMaterial).not.toBe(rocks.customDepthMaterial);
    expect(plain.customDepthMaterial).toBeUndefined();
  });

  it('daun dengan potongan alfa tetap memakai varian bayangan bawaan three yang mengikuti teksturnya', () => {
    const leaves = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial({ alphaTest: 0.5 }), 2);
    stablePasses(leaves);
    expect(leaves.customDepthMaterial).toBeUndefined();
  });
});
