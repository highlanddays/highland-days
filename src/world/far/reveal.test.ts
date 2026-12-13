import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderMaterial, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { fadeOf } from '../../render/curve';
import { Reveal, revealFade } from './reveal';

const cell = (material: Material = new MeshStandardMaterial()) => {
  const root = new Group();
  const mesh = new Mesh(new BoxGeometry(), material);
  root.add(mesh);
  return { root, mesh, material };
};

describe('transisi muncul benda (P1B-31c2)', () => {
  it('kurva pudar naik mulus dari 0 ke 1 dan dibatasi', () => {
    expect(revealFade(-1)).toBe(0);
    expect(revealFade(0)).toBe(0);
    expect(revealFade(1)).toBe(1);
    expect(revealFade(2)).toBe(1);
    let last = 0;
    for (let t = 0.1; t <= 1; t += 0.1) {
      const v = revealFade(t);
      expect(v).toBeGreaterThan(last);
      last = v;
    }
  });

  it('benda yang baru tampil memakai salinan material yang memudar masuk, material asli tidak disentuh', () => {
    const reveal = new Reveal(0.4);
    const { root, mesh, material } = cell();
    reveal.start(root, '3,4');
    expect(mesh.material).not.toBe(material);
    expect(fadeOf(mesh.material).value).toBe(0);
    expect(fadeOf(material).value).toBe(1);
    expect(reveal.busy('3,4')).toBe(true);
    expect(reveal.update(0.2)).toEqual([]);
    const half = fadeOf(mesh.material).value;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.8);
    expect(reveal.update(0.25)).toEqual(['3,4']);
    expect(mesh.material).toBe(material);
    expect(reveal.busy('3,4')).toBe(false);
    expect(reveal.active).toBe(0);
    expect(reveal.started).toBe(1);
  });

  it('benda yang disembunyikan di tengah transisi langsung kembali ke material asli', () => {
    const reveal = new Reveal(0.4);
    const { root, mesh, material } = cell();
    reveal.start(root, 'a');
    reveal.update(0.1);
    reveal.stop(root);
    expect(mesh.material).toBe(material);
    expect(reveal.active).toBe(0);
  });

  it('salinan material dipakai ulang, tidak membuat material baru tiap kali muncul', () => {
    const reveal = new Reveal(0.4);
    const { root, mesh } = cell();
    reveal.start(root, 'a');
    const first = mesh.material;
    reveal.update(1);
    reveal.start(root, 'a');
    expect(mesh.material).toBe(first);
    expect(fadeOf(mesh.material).value).toBe(0);
  });

  it('material shader khusus tidak dipudarkan', () => {
    const reveal = new Reveal(0.4);
    const { root, mesh, material } = cell(new ShaderMaterial());
    reveal.start(root, 'a');
    expect(mesh.material).toBe(material);
    expect(reveal.active).toBe(0);
  });

  it('material yang diganti sistem lain (pudar oklusi) tidak ditimpa dan salinannya menjadi utuh', () => {
    const reveal = new Reveal(0.4);
    const { root, mesh } = cell();
    reveal.start(root, 'a');
    const clone = mesh.material;
    const other = new MeshStandardMaterial();
    mesh.material = other;
    reveal.update(1);
    expect(mesh.material).toBe(other);
    expect(fadeOf(clone).value).toBe(1);
  });

  it('teleport menghentikan semua transisi sekaligus', () => {
    const reveal = new Reveal(0.4);
    const a = cell();
    const b = cell();
    reveal.start(a.root, 'a');
    reveal.start(b.root, 'b');
    reveal.stopAll();
    expect(a.mesh.material).toBe(a.material);
    expect(b.mesh.material).toBe(b.material);
    expect(reveal.active).toBe(0);
  });
});
