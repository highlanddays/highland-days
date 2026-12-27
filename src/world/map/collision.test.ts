import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../config/balance';
import { stepMotion, type PlayerMotion } from '../../entities/player/logic';
import { bakeVector } from '../vector/bake';
import { readBaked } from '../vector/load';
import { DOOR_STEP, HOUSE } from '../../config/world';
import { buildingDoorX } from '../props/variety';
import {
  bodyBlocked,
  onStructure,
  rampAt,
  rampProgress,
  stepsOf,
  rampsOf,
  shoreDistance,
  standHeight,
  deepWater,
  walkLevel,
  waterAt,
  type AreaData,
  type MapObject,
} from './logic';

const STRIDE = { ...PLAYER, walkSpeed: 3.2, runSpeed: 5 };
const W = 10;
const H = 6;
const body = { radius: 0.28, maxStep: 0.35, shallowTiles: 1, ledge: 0.6, ledgeProbe: 0.6 };
const lake = Array.from({ length: 5 }, (_, y) => [4, 5, 6, 7, 8].map((x) => [x, y] as [number, number])).flat();

function makeArea(
  opts: { water?: [number, number][]; high?: [number, number][]; collisions?: AreaData['collisions']; objects?: MapObject[] } = {},
): AreaData {
  const terrain = new Array<string>(W * H).fill('grass');
  const heights = new Array<number>(W * H).fill(0);
  for (const [x, y] of opts.water ?? []) terrain[y * W + x] = 'water';
  for (const [x, y] of opts.high ?? []) heights[y * W + x] = 1;
  return {
    id: 't',
    width: W,
    height: H,
    terrain,
    heights,
    farmable: new Array<boolean>(W * H).fill(false),
    collisions: opts.collisions ?? [],
    objects: opts.objects ?? [],
    spawns: { start: { x: 1, y: 1 } },
    settings: { relief: 0 },
  };
}

const plateau = Array.from({ length: H }, (_, y) => [7, 8, 9].map((x) => [x, y] as [number, number])).flat();
const stairs: MapObject = {
  id: 1,
  kind: 'prop',
  name: '',
  x: 6,
  y: 3,
  w: 0,
  h: 0,
  props: { model: 'stairs', w: 2, d: 2, dir: 'e', rise: 1 },
};

describe('bodyBlocked', () => {
  it('kotak tabrakan & tepi peta menghalangi; air dangkal maupun dalam & tanah lapang bebas (P1B-06c)', () => {
    const area = makeArea({ water: lake, collisions: [{ x: 2, y: 3, w: 1, h: 1 }] });
    expect(bodyBlocked(area, 1, 1, 0, body)).toBe(false);
    expect(bodyBlocked(area, 2.5, 3.5, 0, body)).toBe(true);
    expect(bodyBlocked(area, 1.8, 3.5, 0, body)).toBe(true);
    expect(bodyBlocked(area, 1.6, 3.5, 0, body)).toBe(false);
    expect(bodyBlocked(area, 6.5, 2.5, 0, body)).toBe(false);
    expect(bodyBlocked(area, 5.9, 2.5, 0, body)).toBe(false);
    expect(bodyBlocked(area, 4.5, 2.5, 0, body)).toBe(false);
    expect(bodyBlocked(area, 5.5, 4.5, 0, body)).toBe(false);
    expect(bodyBlocked(area, 0.2, 1, 0, body)).toBe(true);
  });

  it('pagar tipis tidak bisa ditembus walau lebih tipis dari badan', () => {
    const area = makeArea({ collisions: [{ x: 3, y: 0, w: 0.1, h: H }] });
    expect(bodyBlocked(area, 3.05, 2, 0, body)).toBe(true);
    expect(bodyBlocked(area, 3.3, 2, 0, body)).toBe(true);
    expect(bodyBlocked(area, 3.4, 2, 0, body)).toBe(false);
  });

  it('tebing 1 m tidak bisa dipanjat maupun dilompati, naik atau turun', () => {
    const area = makeArea({ high: plateau });
    expect(bodyBlocked(area, 7.5, 2, 0, body)).toBe(true);
    expect(bodyBlocked(area, 6.5, 2, 1, body)).toBe(true);
    expect(bodyBlocked(area, 6.8, 2, 0, body)).toBe(true);
    expect(bodyBlocked(area, 8.5, 2, 1, body)).toBe(false);
    expect(bodyBlocked(area, 6.8, 2, 0, body, 0.6)).toBe(true);
    expect(bodyBlocked(area, 7.05, 2, 1, body, 0.6)).toBe(true);
  });
});

describe('tangga (ramp)', () => {
  const area = makeArea({ high: plateau, objects: [stairs] });

  it('tinggi naik bertahap dari dasar ke puncak tangga', () => {
    const [ramp] = rampsOf(area);
    expect(ramp).toMatchObject({ x: 5, y: 2, w: 2, h: 2, dir: 'e', base: 0, rise: 1 });
    if (!ramp) return;
    expect(rampProgress(ramp, 5, 3)).toBe(0);
    expect(rampProgress(ramp, 6, 3)).toBeCloseTo(0.5);
    expect(standHeight(area, 6, 3)).toBeCloseTo(0.5);
    expect(standHeight(area, 4, 3)).toBe(0);
    expect(standHeight(area, 8, 3)).toBe(1);
  });

  it('pemain bisa naik tangga sampai ke dataran tinggi, tapi tidak dari samping tebing', () => {
    let m: PlayerMotion = { x: 3, y: 3, facing: 'e', anim: 'idle', animTime: 0 };
    const blocked = (x: number, y: number, fx: number, fy: number) => bodyBlocked(area, x, y, walkLevel(area, fx, fy), PLAYER);
    for (let i = 0; i < 60; i++) m = stepMotion(m, { x: 1, y: 0 }, false, 1 / 30, area, STRIDE, blocked);
    expect(m.x).toBeGreaterThan(7.5);
    expect(standHeight(area, m.x, m.y)).toBe(1);
    let side: PlayerMotion = { x: 3, y: 0.6, facing: 'e', anim: 'idle', animTime: 0 };
    for (let i = 0; i < 60; i++) side = stepMotion(side, { x: 1, y: 0 }, false, 1 / 30, area, STRIDE, blocked);
    expect(side.x).toBeLessThan(7);
  });
});

describe('tangga & undakan menapak (P1B-07a3a)', () => {
  it('tangga dipasang di kaki tanjakan (dasar ramp), bukan di tinggi titik tengahnya yang sudah setengah naik', () => {
    const area = makeArea({ high: plateau, objects: [stairs] });
    const ramp = rampAt(area, 6, 3);
    expect(ramp?.base).toBe(0);
    expect(standHeight(area, 6, 3)).toBeCloseTo(0.5);
    expect(rampAt(area, 3, 3)).toBeNull();
  });

  it('undakan depan pintu & teras bisa dipijak: tinggi pijakan naik setinggi undakan, di luar undakan tetap tanah', () => {
    const house: MapObject = { id: 2, kind: 'prop', name: '', x: 3, y: 1, w: 0, h: 0, props: { model: 'building', w: 4, d: 2, doorX: 1 } };
    const porch: MapObject = { ...house, id: 3, x: 3, y: 3, props: { model: 'building', w: 4, d: 2, porch: true } };
    const turned: MapObject = { ...house, id: 4, props: { ...house.props, rotation: 90 } };
    const area = makeArea({ objects: [house] });
    const { building } = DOOR_STEP;
    const y = 2 + building.gap + building.d / 2;
    expect(standHeight(area, 4, y)).toBeCloseTo(building.h);
    expect(standHeight(area, 4 + building.w, y)).toBe(0);
    expect(onStructure(area, 4, y)).toBe(true);
    expect(onStructure(area, 1, 5)).toBe(false);
    expect(stepsOf(makeArea({ objects: [porch] }))).toHaveLength(2);
    expect(standHeight(makeArea({ objects: [porch] }), 1.5, 4 + DOOR_STEP.porch.d / 2)).toBeCloseTo(DOOR_STEP.porch.h);
    expect(stepsOf(makeArea({ objects: [turned] }))).toHaveLength(0);
  });

  it('teras/balkon rumah kit jadi pijakan selebar dek, undakan pintu denah L ikut pintu yang bergeser (P1B-25a)', () => {
    const teras: MapObject = {
      id: 2,
      kind: 'prop',
      name: '',
      x: 3,
      y: 1,
      w: 0,
      h: 0,
      props: { model: 'building', w: 4, d: 2, front: 'teras' },
    };
    const area = makeArea({ objects: [teras] });
    expect(stepsOf(area)).toEqual([{ x: 3 - HOUSE.teras.w / 2, y: 2, w: HOUSE.teras.w, h: HOUSE.teras.d, top: DOOR_STEP.porch.h }]);
    expect(standHeight(area, 3, 2 + HOUSE.teras.d / 2)).toBeCloseTo(DOOR_STEP.porch.h);
    const ell: MapObject = { ...teras, props: { model: 'building', w: 6, d: 2, plan: 'ell', front: 'teras' } };
    const [step] = stepsOf(makeArea({ objects: [ell] }));
    expect(step?.x).toBeCloseTo(3 + buildingDoorX({ plan: 'ell', w: 6, d: 2 }) - DOOR_STEP.building.w / 2);
    expect(step?.top).toBeCloseTo(DOOR_STEP.building.h);
  });

  it('pemain berjalan naik ke undakan pintu tanpa tertahan (lebih rendah dari langkah maksimum)', () => {
    const house: MapObject = { id: 2, kind: 'prop', name: '', x: 3, y: 1, w: 0, h: 0, props: { model: 'building', w: 4, d: 2 } };
    const area = makeArea({ objects: [house], collisions: [{ x: 1, y: 0, w: 4, h: 2 }] });
    expect(DOOR_STEP.building.h).toBeLessThan(PLAYER.maxStep);
    let m: PlayerMotion = { x: 3, y: 5, facing: 'n', anim: 'idle', animTime: 0 };
    const blocked = (x: number, y: number, fx: number, fy: number) => bodyBlocked(area, x, y, walkLevel(area, fx, fy), PLAYER);
    for (let i = 0; i < 40; i++) m = stepMotion(m, { x: 0, y: -1 }, false, 1 / 30, area, STRIDE, blocked);
    expect(m.y).toBeLessThan(2.8);
    expect(standHeight(area, m.x, m.y)).toBeCloseTo(DOOR_STEP.building.h);
  });
});

describe('stepMotion dengan tabrakan', () => {
  const area = makeArea({ collisions: [{ x: 4, y: 0, w: 1, h: 3 }] });
  const blocked = (x: number, y: number) => bodyBlocked(area, x, y, 0, PLAYER);

  it('berhenti di depan dinding tanpa menembus walau frame lambat', () => {
    let m: PlayerMotion = { x: 2, y: 1, facing: 'e', anim: 'idle', animTime: 0 };
    for (let i = 0; i < 10; i++) m = stepMotion(m, { x: 1, y: 0 }, true, 0.25, area, STRIDE, blocked);
    expect(m.x).toBeLessThanOrEqual(4 - PLAYER.radius + 1e-9);
    expect(m.x).toBeGreaterThan(3.5);
  });

  it('meluncur sepanjang dinding saat bergerak diagonal', () => {
    let m: PlayerMotion = { x: 3.6, y: 1, facing: 'se', anim: 'idle', animTime: 0 };
    for (let i = 0; i < 30; i++) m = stepMotion(m, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, false, 1 / 30, area, STRIDE, blocked);
    expect(m.y).toBeGreaterThan(2);
    expect(m.x).toBeLessThan(4);
  });

  it('kalau sudah terjebak di dalam objek, pemain tetap bisa keluar', () => {
    let m: PlayerMotion = { x: 4.5, y: 1, facing: 'w', anim: 'idle', animTime: 0 };
    for (let i = 0; i < 30; i++) m = stepMotion(m, { x: -1, y: 0 }, false, 1 / 30, area, STRIDE, blocked);
    expect(m.x).toBeLessThan(4);
  });
});

describe('air dangkal & dalam', () => {
  const area = makeArea({ water: lake });

  it('jarak ke tepi menentukan dangkal/dalam', () => {
    expect(shoreDistance(area)[2 * W + 6]).toBe(3);
    expect(waterAt(area, 4.5, 2.5, 1)).toBe('shallow');
    expect(waterAt(area, 6.5, 2.5, 1)).toBe('deep');
    expect(waterAt(area, 2.5, 2.5, 1)).toBe('none');
    expect(waterAt(area, -1, 2, 1)).toBe('none');
  });

  it('pemain melangkah ke air dangkal (terendam lebih rendah dari daratan) lalu terus ke air dalam sampai seberang, tanpa batas sisi', () => {
    expect(walkLevel(area, 4.5, 2.5)).toBe(0);
    expect(standHeight(area, 4.5, 2.5)).toBeLessThan(0);
    let m: PlayerMotion = { x: 2.5, y: 2.5, facing: 'e', anim: 'idle', animTime: 0 };
    const blocked = (x: number, y: number, fx: number, fy: number) => bodyBlocked(area, x, y, walkLevel(area, fx, fy), PLAYER);
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) {
      m = stepMotion(m, { x: 1, y: 0 }, false, 1 / 30, area, STRIDE, blocked);
      seen.add(waterAt(area, m.x, m.y, 1));
    }
    expect([...seen].sort()).toEqual(['deep', 'none', 'shallow']);
    expect(m.x).toBeGreaterThan(9);
    for (let i = 0; i < 60; i++) m = stepMotion(m, { x: 0, y: 1 }, false, 1 / 30, area, STRIDE, blocked);
    expect(m.y).toBeGreaterThan(4.5);
  });
});

describe('air terjun tetap tak bisa direnangi naik (P1B-06c)', () => {
  it('permukaan air atas lebih tinggi dari langkah maksimum → menghalangi dari bawah; turun pun tertahan', () => {
    const area = makeArea({ water: lake, high: lake.filter(([x]) => x >= 7) });
    expect(bodyBlocked(area, 7.5, 2.5, walkLevel(area, 6.5, 2.5), PLAYER)).toBe(true);
    expect(bodyBlocked(area, 6.5, 2.5, walkLevel(area, 7.5, 2.5), PLAYER)).toBe(true);
    expect(bodyBlocked(area, 5.5, 2.5, walkLevel(area, 6.5, 2.5), PLAYER)).toBe(false);
  });
});

describe('kedalaman sungai menentukan bisa diarungi (P1B-05a)', () => {
  const source = (depth: number) => ({
    id: 'uji_arung',
    width: 20,
    height: 12,
    settings: { relief: 0 },
    shapes: [
      {
        kind: 'river' as const,
        points: [
          [-1, 6],
          [21, 6],
        ] as [number, number][],
        width: 7,
        depth,
      },
    ],
    objects: [{ kind: 'spawn' as const, x: 1, y: 1, props: { id: 'start' } }],
  });
  const load = (depth: number) => {
    const area = readBaked(bakeVector(source(depth)).baked).area;
    if (!area) throw new Error('area uji gagal dimuat');
    return area;
  };

  it('area vektor: dalam/dangkal dari kedalaman air sungguhan, bukan jarak ke tepi', () => {
    const shallow = load(0.3);
    const deep = load(0.9);
    expect(shoreDistance(shallow)[6 * 20 + 10]).toBeGreaterThan(PLAYER.shallowTiles);
    expect(deepWater(shallow)[6 * 20 + 10]).toBe(0);
    expect(deepWater(deep)[6 * 20 + 10]).toBe(1);
    expect(waterAt(shallow, 10.5, 6.5, PLAYER.shallowTiles)).toBe('shallow');
    expect(waterAt(deep, 10.5, 6.5, PLAYER.shallowTiles)).toBe('deep');
    expect(bodyBlocked(shallow, 10.5, 6.5, walkLevel(shallow, 10.5, 6.5), PLAYER)).toBe(false);
    expect(bodyBlocked(deep, 10.5, 6.5, walkLevel(deep, 10.5, 6.5), PLAYER)).toBe(false);
    const floor = walkLevel(deep, 10.5, 6.5);
    expect(floor).toBeGreaterThan(standHeight(deep, 10.5, 6.5));
    expect(Math.abs(walkLevel(deep, 10.1, 5.6) - floor)).toBeLessThan(0.02);
    let m: PlayerMotion = { x: 10.5, y: 1.5, facing: 's', anim: 'idle', animTime: 0 };
    const blocked = (x: number, y: number, fx: number, fy: number) => bodyBlocked(deep, x, y, walkLevel(deep, fx, fy), PLAYER);
    for (let i = 0; i < 120; i++) m = stepMotion(m, { x: 0, y: 1 }, false, 1 / 30, deep, STRIDE, blocked);
    expect(m.y).toBeGreaterThan(10.5);
    const narrow = readBaked(
      bakeVector({
        ...source(0.9),
        shapes: [
          {
            kind: 'river',
            points: [
              [-1, 6],
              [21, 6],
            ],
            width: 2.2,
            depth: 0.9,
          },
        ],
      }).baked,
    ).area;
    expect(narrow && waterAt(narrow, 10.5, 6.5, PLAYER.shallowTiles)).toBe('deep');
    expect(waterAt(deep, 10.5, 0.5, PLAYER.shallowTiles)).toBe('none');
  });
});
