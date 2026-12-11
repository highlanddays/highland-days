import { Box3, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { stubCanvas } from '../../../tests/support/faces';
import { APRON, MINIMARKET, RUKO } from '../../config/world';
import { applyGlow } from '../../render/glow';
import { minimarket, ruko } from './commerce';
import { ramp } from './kit';
import { rukoUnits, seeded } from './variety';

const meshes = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(o as Mesh);
  });
  return out;
};
const named = (root: Object3D, name: string) => meshes(root).filter((m) => m.name === name);
const byMaterial = (root: Object3D, name: string) =>
  meshes(root).filter((m) => (Array.isArray(m.material) ? m.material : [m.material]).some((x) => x.name === name));
const groups = (root: Object3D, prefix: string) => {
  const out: Object3D[] = [];
  root.traverse((o) => {
    if (o.name.startsWith(prefix)) out.push(o);
  });
  return out;
};

describe('ruko berderet & minimarket (P1B-25b1)', () => {
  beforeAll(stubCanvas);

  it('ruko: satu badan per unit selebar 4 m, tinggi mengikuti jumlah lantai (2–3), selasar & kanopi di depan', () => {
    for (const floors of [2, 3]) {
      const row = ruko({ units: 4, floors, d: RUKO.d, signs: [], seed: 5 });
      const bodies = named(row, 'ruko-unit');
      expect(bodies).toHaveLength(4);
      const box = new Box3().setFromObject(bodies[0] ?? row);
      expect(box.max.x - box.min.x).toBeCloseTo(RUKO.unit, 3);
      expect(box.max.y - box.min.y).toBeCloseTo(RUKO.ground + (floors - 1) * RUKO.upper, 3);
      const all = new Box3().setFromObject(row);
      expect(all.max.z).toBeGreaterThan(RUKO.d / 2 + RUKO.walk);
    }
    expect(named(ruko({ units: 2, floors: 9, d: 9, signs: [], seed: 1 }), 'ruko-unit')).toHaveLength(2);
  });

  it('ruko: papan nama hanya untuk unit yang diberi teks, toko buka berisi rak & menyala malam', () => {
    const row = ruko({ units: 3, floors: 2, d: 9, signs: ['Apotek', '', 'Bakso'], seed: 3 });
    expect(groups(row, 'papan-toko-')).toHaveLength(2);
    const lit = byMaterial(row, 'isi-toko');
    expect(lit.length).toBeGreaterThan(0);
    const material = lit[0]?.material as MeshStandardMaterial;
    applyGlow([material], 0);
    expect(material.emissiveIntensity).toBe(0);
    applyGlow([material], 1);
    expect(material.emissiveIntensity).toBeGreaterThan(0.5);
  });

  it('ruko: pintu gulung tertutup tampil di unit "tutup" saja', () => {
    for (let seed = 1; seed < 12; seed++) {
      const units = rukoUnits(seeded(seed), 5);
      const row = ruko({ units: 5, floors: 2, d: 9, signs: [], seed });
      expect(named(row, 'pintu-gulung')).toHaveLength(units.filter((u) => u.front === 'tutup').length);
    }
  });

  it('variasi unit: tetangga tak sama warna/aksen/parapet, minimal satu toko buka, hasil tetap per benih', () => {
    for (let seed = 1; seed < 40; seed++) {
      const units = rukoUnits(seeded(seed), 6);
      expect(units.some((u) => u.front === 'buka')).toBe(true);
      for (let i = 1; i < units.length; i++) {
        const [a, b] = [units[i - 1], units[i]];
        expect(a?.wall).not.toBe(b?.wall);
        expect(a?.accent).not.toBe(b?.accent);
        expect(a?.parapet).not.toBe(b?.parapet);
      }
      expect(rukoUnits(seeded(seed), 6)).toEqual(units);
    }
    const looks = new Set(Array.from({ length: 20 }, (_, s) => JSON.stringify(rukoUnits(seeded(s + 1), 4))));
    expect(looks.size).toBe(20);
  });

  it('minimarket: etalase kaca tembus pandang, pintu kaca ganda, papan neon, rak di dalam & lampu plafon menyala malam', () => {
    const shop = minimarket('WargaMart', 7);
    const panes = byMaterial(shop, 'kaca-etalase');
    expect(panes.length).toBeGreaterThanOrEqual(4);
    const glassMat = panes[0]?.material as MeshStandardMaterial;
    expect(glassMat.transparent).toBe(true);
    expect(glassMat.opacity).toBeLessThan(0.5);
    expect(groups(shop, 'pintu-kaca')).toHaveLength(2);
    expect(groups(shop, 'papan-toko-neon')).toHaveLength(1);
    expect(groups(minimarket('', 7), 'papan-toko-')).toHaveLength(0);
    const lamps = byMaterial(shop, 'lampu-plafon');
    expect(lamps.length).toBeGreaterThanOrEqual(9);
    const all = new Box3().setFromObject(shop);
    expect(all.max.z).toBeCloseTo(MINIMARKET.d / 2 + MINIMARKET.teras.d + MINIMARKET.parking.d + MINIMARKET.parking.gap + APRON.bite, 1);
    expect(all.max.x - all.min.x).toBeCloseTo(MINIMARKET.w + 0.4, 1);
  });

  it('landasan miring: permukaan atas tepat dari tinggi lantai turun ke bawah aspal, tanpa anak tangga', () => {
    const spec = { width: 2, run: 1.3, top: 0.1, bottom: -0.02, thick: 0.06 };
    const mesh = ramp(spec, new MeshStandardMaterial(), 3);
    mesh.updateMatrixWorld(true);
    const len = Math.hypot(spec.run, spec.top - spec.bottom);
    const near = new Vector3(0, spec.thick / 2, -len / 2).applyMatrix4(mesh.matrixWorld);
    const far = new Vector3(0, spec.thick / 2, len / 2).applyMatrix4(mesh.matrixWorld);
    expect(near.z).toBeCloseTo(3, 5);
    expect(near.y).toBeCloseTo(spec.top, 5);
    expect(far.z).toBeCloseTo(3 + spec.run, 5);
    expect(far.y).toBeCloseTo(spec.bottom, 5);
  });

  it('selasar ruko & parkir minimarket menyambung ke jalan lewat landasan semen miring', () => {
    const sloped = (root: Object3D) => meshes(root).filter((m) => m.rotation.x > 0.01 && m.rotation.x < 0.2);
    const row = ruko({ units: 3, floors: 2, d: RUKO.d, signs: [], seed: 4 });
    const aprons = sloped(row);
    expect(aprons).toHaveLength(1);
    for (const apron of aprons) expect(new Box3().setFromObject(apron).max.z).toBeGreaterThan(RUKO.d / 2 + RUKO.walk + RUKO.curb);
    const shop = minimarket('WargaMart', 2);
    expect(sloped(shop)).toHaveLength(1);
  });

  it('tidak ada bagian ruko yang menggantung di luar selasar (pilaster ujung ikut berpijak)', () => {
    for (const units of [1, 3, 5]) {
      const row = ruko({ units, floors: 3, d: RUKO.d, signs: [], seed: units });
      const floor = meshes(row).find((m) =>
        (Array.isArray(m.material) ? m.material : [m.material]).some((x) => x.name.startsWith('selasar:')),
      );
      expect(floor).toBeDefined();
      const edge = floor ? new Box3().setFromObject(floor).max.x + 0.001 : 0;
      for (const m of meshes(row)) {
        const b = new Box3().setFromObject(m);
        if (b.min.y > RUKO.base + 0.05) continue;
        expect(Math.max(-b.min.x, b.max.x), m.name).toBeLessThanOrEqual(edge);
      }
    }
  });
});
