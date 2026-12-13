import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { accessoriesSchema, wearable } from '../../systems/outfits/schema';
import { accessoryCatalog, boneLocal, fitMatrix } from './accessories';

describe('aksesori maskot (P1B-08b4)', () => {
  it('katalog aksesori valid & tiap aksesori punya posisi untuk cowok dan cewek', () => {
    const list = accessoryCatalog();
    expect(list.length).toBeGreaterThanOrEqual(6);
    for (const a of list) {
      expect(a.fit.male.scale).toBeGreaterThan(0);
      expect(a.fit.female.scale).toBeGreaterThan(0);
    }
    expect(() => accessoriesSchema.parse({ accessories: [list[0], list[0]] })).toThrow('unik');
  });

  it('satu aksesori per tempat (kepala/wajah/rambut); id tak dikenal dilewati; urutan pilihan dipertahankan', () => {
    const ids = wearable(accessoryCatalog(), ['caping', 'topi-pet', 'tidak-ada', 'kacamata', 'jepit-bunga']).map((a) => a.id);
    expect(ids).toEqual(['caping', 'kacamata', 'jepit-bunga']);
  });

  it('posisi ditulis dalam koordinat Blender (z ke atas, depan = -y) lalu diubah ke koordinat glTF model', () => {
    const p = new Vector3().setFromMatrixPosition(fitMatrix({ at: [0.1, -0.2, 0.79], scale: 1 }));
    expect(p.x).toBeCloseTo(0.1, 6);
    expect(p.y).toBeCloseTo(0.79, 6);
    expect(p.z).toBeCloseTo(0.2, 6);
  });

  it('kemiringan negatif di sumbu X mengangkat pinggiran depan topi; skala seragam', () => {
    const m = fitMatrix({ at: [0, 0, 1], scale: 2, turn: [-0.3, 0, 0] });
    const front = new Vector3(0, 0, 1).applyMatrix4(m);
    expect(front.y).toBeGreaterThan(1);
    const s = new Vector3();
    m.decompose(new Vector3(), new Quaternion(), s);
    expect(s.x).toBeCloseTo(2, 6);
    expect(s.y).toBeCloseTo(2, 6);
  });

  it('dipasang relatif ke tulang kepala: tulang × lokal = posisi yang diminta', () => {
    const bone = new Matrix4().compose(new Vector3(0, 0.7, 0.05), new Quaternion(0.2, 0.1, 0, 1).normalize(), new Vector3(1, 1, 1));
    const fit = { at: [0, -0.2, 0.79] as [number, number, number], scale: 1.05 };
    const world = bone.clone().multiply(boneLocal(fit, bone));
    expect(world.equals(fitMatrix(fit)) || world.elements.every((v, i) => Math.abs(v - (fitMatrix(fit).elements[i] ?? 0)) < 1e-9)).toBe(
      true,
    );
  });
});
