import { describe, expect, it } from 'vitest';
import type { GroundLayer } from '../../config/ground';
import { DOOR_STEP, HOUSE, SEAL } from '../../config/world';
import { lotsOf, sealGaps, type Lot, type SealPatch } from './seal';

const bounds = (p: SealPatch) => {
  const xs = p.points.map(([x]) => x);
  const zs = p.points.map(([, z]) => z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};
const lot: Lot = { x: 10, y: 10, w: 6, h: 4 };
const southPaving =
  (from: number): ((x: number, z: number) => GroundLayer) =>
  (_x, z) =>
    z >= from ? 'paving' : 'grass';

describe('tapak bangunan untuk segel celah (P1B-28)', () => {
  it('rumah biasa = dinding; berpagar ikut halaman; ber-porch ikut porch; yang diputar & bukan bangunan diabaikan', () => {
    const lots = lotsOf(
      [
        { kind: 'prop', x: 20, y: 20, props: { model: 'building', w: 6, d: 4 } },
        { kind: 'prop', x: 40, y: 20, props: { model: 'building', w: 6, d: 4, gate: 'besi' } },
        { kind: 'prop', x: 60, y: 20, props: { model: 'building', w: 6, d: 4, porch: true } },
        { kind: 'prop', x: 80, y: 20, props: { model: 'building', w: 6, d: 4, rotation: 90 } },
        { kind: 'prop', x: 90, y: 20, props: { model: 'tree' } },
        { kind: 'prop', x: 100, y: 20, props: { model: 'warung' } },
      ],
      [{ x: 98.5, y: 18.5, w: 3, h: 3 }],
    );
    expect(lots).toHaveLength(4);
    expect(lots[0]).toMatchObject({ x: 17, y: 18, w: 6, h: 4 });
    expect(lots[1]?.h).toBeCloseTo(4 + HOUSE.yard.d + 0.15);
    expect(lots[2]?.h).toBeCloseTo(4 + DOOR_STEP.porch.d);
    expect(lots[3]).toMatchObject({ x: 98.5, y: 18.5, w: 3, h: 3 });
    expect(lots[0]?.door?.[1]).toBeCloseTo(22 + DOOR_STEP.building.gap + DOOR_STEP.building.d);
  });
});

describe('segel celah tanggung antara bangunan & permukaan keras (P1B-28)', () => {
  it('jalur rumput 1 m ke trotoar diisi paving sampai menempel ke trotoar', () => {
    const patches = sealGaps([lot], southPaving(15));
    expect(patches).toHaveLength(1);
    const [p] = patches;
    if (!p) return;
    expect(p.material).toBe('paving');
    const b = bounds(p);
    expect(b.z0).toBeLessThan(14);
    expect(b.z1).toBeGreaterThan(15);
    expect(b.x0).toBe(10);
    expect(b.x1).toBe(16);
  });

  it('yang sudah menempel, halaman lebar (> jangkauan) & seberang air tidak disentuh', () => {
    expect(sealGaps([lot], southPaving(14.05))).toEqual([]);
    expect(sealGaps([lot], southPaving(14 + SEAL.reach + 0.5))).toEqual([]);
    expect(sealGaps([lot], (_x, z) => (z >= 15 ? 'paving' : z >= 14.4 ? 'water' : 'grass'))).toEqual([]);
  });

  it('aspal diisi paving (trotoar), setapak & tanah diisi sesuai jenisnya', () => {
    expect(sealGaps([lot], (_x, z) => (z >= 15 ? 'asphalt' : 'grass'))[0]?.material).toBe('paving');
    expect(sealGaps([lot], (_x, z) => (z >= 15 ? 'dirt' : 'grass'))[0]?.material).toBe('dirt');
  });

  it('setapak yang hanya menyentuh satu titik sisi tidak menyegel seluruh sisi', () => {
    expect(sealGaps([lot], (x, z) => (z >= 15 && x > 12.8 && x < 13.2 ? 'path' : 'grass'))).toEqual([]);
  });

  it('gang sempit antar rumah jadi paving dari kedua sisi', () => {
    const other: Lot = { x: 17.2, y: 10, w: 6, h: 4 };
    const patches = sealGaps([lot, other], () => 'grass');
    expect(patches.map((p) => p.material)).toEqual(['paving', 'paving']);
    const xs = patches.map(bounds);
    expect(xs.some((b) => b.x0 <= 16 && b.x1 >= 17.2)).toBe(true);
  });

  it('pojok di antara dua sisi yang disegel ikut terisi (tanpa pulau rumput)', () => {
    const patches = sealGaps([lot], (x, z) => (z >= 15 || x >= 17 ? 'paving' : 'grass'));
    expect(patches).toHaveLength(3);
    const corner = patches.map(bounds).find((b) => b.x0 >= 16 && b.z0 >= 14);
    expect(corner).toBeDefined();
  });

  it('pintu disambung jalan setapak ke trotoar sejauh ≤ 4 m, tapi tidak menembus rumah lain', () => {
    const home: Lot = { ...lot, door: [13, 14.8] };
    const walk = sealGaps([home], southPaving(17.5));
    expect(walk).toHaveLength(1);
    const b = walk[0] ? bounds(walk[0]) : null;
    expect(b?.x1 && b.x0 ? b.x1 - b.x0 : 0).toBeCloseTo(DOOR_STEP.building.w);
    expect(b?.z1).toBeGreaterThan(17.5);
    const blocker: Lot = { x: 12, y: 16, w: 2, h: 1 };
    expect(sealGaps([home, blocker], southPaving(17.5)).some((p) => bounds(p).x1 - bounds(p).x0 === DOOR_STEP.building.w)).toBe(false);
  });
});
