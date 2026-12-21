import { describe, expect, it } from 'vitest';
import { STRAWBERRY_PLOT } from '../../config/world';
import { bedProfile, extrude, mulchProfile, profileNormals, strawberryLayout } from './strawberry-plan';

const rules = STRAWBERRY_PLOT;

describe('tata letak kebun stroberi', () => {
  it('satu bedengan per baris, sepanjang petak dikurangi ujung', () => {
    const layout = strawberryLayout(3, 5);
    expect(layout.beds).toHaveLength(5);
    expect(layout.width).toBeCloseTo(3 * rules.cell);
    expect(layout.depth).toBeCloseTo(5 * rules.cell);
    expect(layout.length).toBeCloseTo(3 * rules.cell - 2 * rules.bed.end);
    expect(layout.beds[0]).toBeCloseTo(-2 * rules.cell);
    expect(layout.beds[4]).toBeCloseTo(2 * rules.cell);
  });

  it('tanaman berselang-seling di atas mulsa, tidak keluar bedengan', () => {
    const layout = strawberryLayout(3, 5);
    expect(layout.plants.length).toBeGreaterThanOrEqual(30);
    expect(layout.plants.length).toBeLessThanOrEqual(40);
    for (const plant of layout.plants) {
      const bed = layout.beds.reduce((best, z) => (Math.abs(z - plant.z) < Math.abs(best - plant.z) ? z : best));
      expect(Math.abs(plant.z - bed) + rules.hole.radius).toBeLessThanOrEqual(rules.bed.top / 2);
      expect(Math.abs(plant.x) + rules.hole.radius).toBeLessThanOrEqual(layout.length / 2);
      expect(plant.seed).toBeGreaterThanOrEqual(0);
      expect(plant.seed).toBeLessThan(1);
    }
    const first = layout.plants.slice(0, 2);
    expect(first[0]?.z).not.toBeCloseTo(first[1]?.z ?? 0);
    expect(new Set(layout.plants.map((p) => p.seed.toFixed(3))).size).toBeGreaterThan(layout.plants.length / 2);
  });

  it('ukuran tak wajar tetap menghasilkan minimal satu bedengan & satu tanaman', () => {
    const layout = strawberryLayout(0, -2);
    expect(layout.beds).toHaveLength(1);
    expect(layout.plants.length).toBeGreaterThan(0);
  });

  it('deterministik: posisi & varian sama setiap kali dibangun', () => {
    expect(strawberryLayout(4, 3)).toEqual(strawberryLayout(4, 3));
  });
});

describe('bentuk bedengan & mulsa', () => {
  it('bedengan trapesium: alas lebih lebar dari puncak, bahu dibulatkan', () => {
    const profile = bedProfile();
    expect(profile[0]).toEqual([-rules.bed.bottom / 2, 0]);
    expect(profile.at(-1)).toEqual([rules.bed.bottom / 2, 0]);
    const top = profile.filter(([, y]) => y === rules.bed.height);
    expect(top).toHaveLength(2);
    expect(Math.abs(top[0]?.[0] ?? 0)).toBeCloseTo(rules.bed.top / 2 - rules.bed.shoulder);
  });

  it('normal profil menghadap keluar & ke atas', () => {
    const profile = bedProfile();
    profileNormals(profile).forEach(([nz, ny], i) => {
      const [z] = profile[i] ?? [0, 0];
      expect(Math.hypot(nz, ny)).toBeCloseTo(1);
      expect(ny).toBeGreaterThan(0);
      if (Math.abs(z) > 1e-6) expect(Math.sign(nz)).toBe(Math.sign(z));
    });
  });

  it('mulsa menutup puncak & sebagian sisi, sedikit di atas tanah bedengan', () => {
    const mulch = mulchProfile();
    const bed = bedProfile();
    const floor = Math.min(...mulch.map(([, y]) => y));
    expect(floor).toBeGreaterThan(0);
    expect(floor).toBeLessThan(rules.bed.height * (1 - rules.bed.cover) + rules.mulch.lip);
    expect(Math.max(...mulch.map(([, y]) => y))).toBeCloseTo(rules.bed.height + rules.mulch.lip);
    expect(Math.max(...mulch.map(([z]) => z))).toBeLessThan(Math.max(...bed.map(([z]) => z)));
  });

  it('ekstrusi: segitiga searah normal (tampak dari luar) & tutup ujung lengkap', () => {
    const shape = extrude(bedProfile(), 2);
    type V = [number, number, number];
    const at = (list: number[], i: number): V => [list[i * 3] ?? 0, list[i * 3 + 1] ?? 0, list[i * 3 + 2] ?? 0];
    const minus = (u: V, v: V): V => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
    const cross = (u: V, v: V): V => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let t = 0; t < shape.indices.length; t += 3) {
      const [ia, ib, ic] = [shape.indices[t] ?? 0, shape.indices[t + 1] ?? 0, shape.indices[t + 2] ?? 0];
      const a = at(shape.positions, ia);
      const face = cross(minus(at(shape.positions, ib), a), minus(at(shape.positions, ic), a));
      const normal = at(shape.normals, ia);
      expect(face[0] * normal[0] + face[1] * normal[1] + face[2] * normal[2]).toBeGreaterThan(0);
    }
    const sides = (bedProfile().length - 1) * 2;
    const caps = (bedProfile().length - 2) * 2;
    expect(shape.indices.length / 3).toBe(sides + caps);
    expect(Math.max(...shape.positions.filter((_, i) => i % 3 === 0))).toBeCloseTo(1);
  });
});
