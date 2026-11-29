import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { TERRAIN_SHAPE } from '../../config/world';
import { bakeHeights, climbFactor, gradeAlong, heightAt, undulation, valueNoise, type HeightInput } from './height';
import { flatTiles, heightfieldOf, reliefOf, type AreaData } from './logic';

const input = (over: Partial<HeightInput> = {}): HeightInput => ({
  width: 8,
  height: 8,
  cell: 0.5,
  level: () => 0,
  lift: () => 0,
  override: () => null,
  flat: new Uint8Array(64),
  relief: TERRAIN_SHAPE.relief,
  seed: 3,
  ...over,
});

const outdoor = (over: Partial<AreaData> = {}): AreaData => ({
  id: 'uji',
  width: 20,
  height: 20,
  terrain: new Array<string>(400).fill('grass'),
  heights: new Array<number>(400).fill(0),
  farmable: new Array<boolean>(400).fill(false),
  collisions: [],
  objects: [],
  spawns: { start: { x: 1, y: 1 } },
  tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
  settings: {},
  ...over,
});

describe('noise gelombang alami', () => {
  it('deterministik, kontinu & dalam rentang', () => {
    expect(valueNoise(3.3, 7.1, 5)).toBe(valueNoise(3.3, 7.1, 5));
    expect(valueNoise(3.3, 7.1, 5)).not.toBe(valueNoise(3.3, 7.1, 6));
    for (let i = 0; i < 200; i++) {
      const v = valueNoise(i * 0.37, i * 0.91, 2);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(Math.abs(valueNoise(i * 0.37 + 1e-4, i * 0.91, 2) - v)).toBeLessThan(0.01);
    }
  });
  it('gelombang besar & kecil tidak melebihi amplitudo gabungan', () => {
    const { large, small } = TERRAIN_SHAPE.relief;
    for (let i = 0; i < 200; i++)
      expect(Math.abs(undulation(i * 1.7, i * 0.3, 9, TERRAIN_SHAPE.relief))).toBeLessThanOrEqual(large.amp + small.amp);
  });
});

describe('heightfield', () => {
  it('tanah lapang bergelombang (tidak flat), tapi petak landai (ladang/jalan) tetap persis setinggi tingkatnya', () => {
    const flat = new Uint8Array(64);
    flat[0] = 1;
    const hf = bakeHeights(input({ flat }));
    expect(heightAt(hf, 0.5, 0.5)).toBe(0);
    const far = Array.from({ length: 30 }, (_, i) => heightAt(hf, 4 + (i % 6) * 0.6, 4 + Math.floor(i / 6) * 0.6));
    expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(0.01);
  });
  it('tepi peta tidak bergelombang supaya menyatu dengan pinggiran di luar peta', () => {
    const hf = bakeHeights(input({ seed: 21 }));
    for (let t = 0; t <= 8; t += 0.5) {
      expect(heightAt(hf, t, 0)).toBe(0);
      expect(heightAt(hf, 0, t)).toBe(0);
      expect(heightAt(hf, t, 8)).toBe(0);
      expect(heightAt(hf, 8, t)).toBe(0);
    }
  });
  it('tanpa relief (interior) tetap datar', () => {
    const hf = bakeHeights(input({ relief: null }));
    expect(Array.from(hf.data).every((h) => h === 0)).toBe(true);
  });
  it('tepi dataran tinggi: puncak utuh sampai batas petak, lereng turun ke petak bawah', () => {
    const hf = bakeHeights(input({ level: (tx) => (tx >= 4 ? 1 : 0), relief: null }));
    expect(heightAt(hf, 4, 2)).toBe(1);
    expect(heightAt(hf, 3.5, 2)).toBe(0);
    expect(heightAt(hf, 3.75, 2)).toBeCloseTo(0.5);
  });
  it('override (tangga) & lift (bukit) dipakai', () => {
    const hf = bakeHeights(input({ relief: null, override: (x) => (x <= 2 ? x / 2 : null), lift: (x, z) => (x > 6 && z > 6 ? 0.5 : 0) }));
    expect(heightAt(hf, 1, 1)).toBeCloseTo(0.5);
    expect(heightAt(hf, 7.5, 7.5)).toBeCloseTo(0.5);
  });
  it('tinggi kontinu di dalam & antar sel (cocok dengan dua segitiga mesh)', () => {
    const hf = bakeHeights(input({ seed: 11 }));
    for (let i = 0; i < 100; i++) {
      const x = 0.25 + (i % 10) * 0.73;
      const z = 0.25 + Math.floor(i / 10) * 0.71;
      expect(Math.abs(heightAt(hf, x + 1e-6, z) - heightAt(hf, x, z))).toBeLessThan(1e-3);
    }
  });
});

describe('menanjak', () => {
  const hf = bakeHeights(input({ relief: null, level: () => 0, lift: (x) => x * 0.5 }));
  it('kemiringan searah gerak: naik positif, turun negatif', () => {
    expect(gradeAlong(hf, 4, 4, 1, 0, PLAYER.climbProbe)).toBeCloseTo(0.5);
    expect(gradeAlong(hf, 4, 4, -1, 0, PLAYER.climbProbe)).toBeCloseTo(-0.5);
    expect(gradeAlong(hf, 4, 4, 0, 1, PLAYER.climbProbe)).toBeCloseTo(0);
    expect(gradeAlong(hf, 4, 4, 0, 0, PLAYER.climbProbe)).toBe(0);
  });
  it('menanjak melambat, datar & menurun tidak', () => {
    expect(climbFactor(0.5, PLAYER.climbSlow)).toBeLessThan(1);
    expect(climbFactor(0.9, PLAYER.climbSlow)).toBeLessThan(climbFactor(0.5, PLAYER.climbSlow));
    expect(climbFactor(0, PLAYER.climbSlow)).toBe(1);
    expect(climbFactor(-0.6, PLAYER.climbSlow)).toBe(1);
  });
});

describe('peta: relief & petak landai', () => {
  it('relief: luar ruangan aktif, interior & relief 0 mati, bisa diskalakan', () => {
    expect(reliefOf(outdoor())).not.toBeNull();
    expect(reliefOf(outdoor({ settings: { interior: true } }))).toBeNull();
    expect(reliefOf(outdoor({ settings: { relief: 0 } }))).toBeNull();
    expect(reliefOf(outdoor({ settings: { relief: 0.5 } }))?.large.amp).toBeCloseTo(TERRAIN_SHAPE.relief.large.amp / 2);
  });
  it('ladang, jalan & tapak bangunan (plus margin) dilandaikan', () => {
    const terrain = new Array<string>(400).fill('grass');
    terrain[0] = 'tilled';
    const area = outdoor({ terrain, collisions: [{ x: 10, y: 10, w: 2, h: 2 }] });
    const flat = flatTiles(area);
    expect(flat[0]).toBe(1);
    expect(flat[10 * 20 + 10]).toBe(1);
    expect(flat[9 * 20 + 9]).toBe(1);
    expect(flat[5 * 20 + 15]).toBe(0);
    const hf = heightfieldOf(area);
    expect(heightAt(hf, 11, 11)).toBe(0);
    expect(heightfieldOf(area)).toBe(hf);
  });
});
