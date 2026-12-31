import { type Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { SPRING, SPRING_TYPES, WATER } from '../../config/world';
import { setWaterSprings, waterMaterial, waterSprings } from '../../render/water';
import type { AreaData, MapObject } from '../map/logic';
import { nearestSprings, plumesOf, springAt, springsOf } from './spring';
import { SteamView } from './steam';

const spring = (x: number, y: number, props: MapObject['props']): MapObject => ({
  id: x,
  kind: 'spring',
  name: '',
  x,
  y,
  w: 0,
  h: 0,
  props,
});

function meadow(objects: MapObject[]): AreaData {
  const [width, height] = [24, 12];
  const wet = (x: number, y: number) => y >= 3 && y < 9 && ((x >= 2 && x < 9) || (x >= 11 && x < 20));
  const cells = Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)] as const);
  return {
    id: 'uji',
    width,
    height,
    terrain: cells.map(([x, y]) => (wet(x, y) ? 'water' : 'grass')),
    heights: cells.map(([x]) => (x < 10 ? 3 : 1)),
    objects,
  } as unknown as AreaData;
}

describe('mata air panas (P1B-37b2b2b2b1)', () => {
  const hot = { type: 'hot', radius: 4 };
  const area = meadow([
    spring(5, 6, hot),
    spring(15, 6, { ...hot, radius: 8 }),
    spring(22, 1, hot),
    spring(5, 6, { type: 'es', radius: 4 }),
  ]);
  const springs = springsOf(area);

  it('hanya terbaca di petak berair dengan jenis yang dikenal, permukaannya mengikuti tinggi teras', () => {
    expect(springs.map((s) => [s.x, s.type])).toEqual([
      [5, 'hot'],
      [15, 'hot'],
    ]);
    expect(springs[0]?.surface).toBeCloseTo(3 + WATER.surface);
    expect(springs[1]?.surface).toBeCloseTo(1 + WATER.surface);
  });

  it('berendam hanya di air kolamnya sendiri: bukan di darat, bukan di kolam beda teras', () => {
    expect(springAt(area, springs, 4.5, 5.5)).toBe(springs[0]);
    expect(springAt(area, springs, 1, 6)).toBeNull();
    expect(springAt(area, springs.slice(1), 8.5, 6)).toBeNull();
    expect(springAt(area, springs, 12.5, 6)).toBe(springs[1]);
  });

  it('uap tersebar di atas kolam, tetap sama tiap kali dibangun, dan merata bila jumlahnya dikurangi', () => {
    const plumes = plumesOf(springs);
    expect(plumes).toEqual(plumesOf(springs));
    expect(plumes.length).toBeGreaterThan(15);
    for (const p of plumes) expect(springs.some((s) => Math.hypot(p.x - s.x, p.z - s.z) <= s.radius && p.y === s.surface)).toBe(true);
    const some = plumes.slice(0, Math.ceil(plumes.length * 0.4));
    for (const s of springs) expect(some.some((p) => p.y === s.surface)).toBe(true);
  });

  it('kawah berasap lebih besar & lebih tinggi daripada kolam air panas (P1B-37b2b2b2b2)', () => {
    const [hotPool] = springs;
    if (!hotPool) throw new Error('kolam tidak terbaca');
    const crater = plumesOf([{ ...hotPool, type: 'crater' }]);
    const pool = plumesOf([hotPool]);
    const mean = (list: readonly { size: number }[]) => list.reduce((sum, p) => sum + p.size, 0) / list.length;
    expect(mean(crater)).toBeGreaterThan(mean(pool) * 1.5);
    expect(crater.every((p) => p.rise > 1)).toBe(true);
    expect(pool.every((p) => p.rise === 1)).toBe(true);
  });

  it('uap satu gambar saja: dibangun sekali, hilang bila jauh atau kolamnya dilepas', () => {
    const view = new SteamView();
    expect(view.build([])).toBe(false);
    view.update(0, { x: 5, z: 6 }, 1);
    expect(view.count()).toBe(0);
    expect(view.build(plumesOf(springs))).toBe(true);
    expect(view.build(plumesOf(springs))).toBe(false);
    view.update(1, { x: 5, z: 6 }, 1);
    const full = view.count();
    expect(full).toBe(plumesOf(springs).length);
    view.update(1, { x: 5, z: 6 }, 0.4);
    expect(view.count()).toBe(Math.ceil(full * 0.4));
    view.update(1, { x: 5, z: 6 + SPRING.steam.far * 2 }, 1);
    expect(view.count()).toBe(0);
    view.build([]);
    view.update(1, { x: 5, z: 6 }, 1);
    expect(view.count()).toBe(0);
  });

  it('warna air panas dikirim ke shader untuk kolam terdekat saja, dan kosong lagi saat kolam dilepas', () => {
    expect(nearestSprings(springs, 15, 6, 1)).toEqual([springs[1]]);
    setWaterSprings(springs);
    expect(waterSprings()).toBe(2);
    const shader = {
      uniforms: {},
      vertexShader: '#include <uv_vertex>',
      fragmentShader: '#include <map_fragment>',
    } as unknown as WebGLProgramParametersWithUniforms;
    waterMaterial().onBeforeCompile(shader, undefined as never);
    const slots = (shader.uniforms.waterSprings as { value: Vector4[] }).value;
    expect(slots).toHaveLength(SPRING.max);
    expect(slots[0]?.toArray()).toEqual([5, 6, 4 + SPRING.reach, SPRING.water.hot.milk]);
    expect(shader.fragmentShader).toContain('waterSpringShallow[ i ]');
    setWaterSprings([]);
    expect(waterSprings()).toBe(0);
    for (const type of SPRING_TYPES) expect(SPRING.water[type].milk).toBeGreaterThan(WATER.look.clear);
  });
});
