import { HOUSE, KOS, KOS_RUMAH, STOREY, VEHICLES } from '../../config/world.ts';
import { pick, VEHICLE_WEIGHTS, type KosItem, type VehicleKey } from './kos-life-plan.ts';
import { seeded, weighted, yardWalls } from './variety.ts';

export type RumahKosRoof = (typeof KOS_RUMAH.roofs)[number];
export type RumahKosWindow = (typeof KOS_RUMAH.windows)[number];

export interface RumahKosSpec {
  w: number;
  d: number;
  floors: number;
  roof: RumahKosRoof;
  wall: string;
  roofColor: string;
  door: string;
  window: RumahKosWindow;
  mirror: boolean;
  seed: number;
  sign: string;
}

export const DEFAULT_RUMAH_KOS: RumahKosSpec = {
  w: 8.4,
  d: 7.2,
  floors: 2,
  roof: 'gable',
  wall: KOS_RUMAH.walls[0],
  roofColor: KOS_RUMAH.roofColors[0],
  door: KOS.doors[0],
  window: 'kupu',
  mirror: false,
  seed: 1,
  sign: '',
};

export interface RumahSlot {
  item: KosItem | 'motor';
  vehicle?: VehicleKey;
  x: number;
  y: number;
  z: number;
  turn: number;
  wall: boolean;
}

export interface RumahBlock {
  x: number;
  z: number;
  w: number;
  d: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function rumahKosShape(spec: Pick<RumahKosSpec, 'w' | 'd' | 'floors' | 'mirror'>) {
  const w = clamp(spec.w, KOS_RUMAH.w.min, KOS_RUMAH.w.max);
  const d = clamp(spec.d, KOS_RUMAH.d.min, KOS_RUMAH.d.max);
  const floors = (KOS_RUMAH.floors as readonly number[]).includes(spec.floors) ? spec.floors : KOS_RUMAH.floors[0];
  const top = STOREY.base + floors * STOREY.floor;
  const carport = spec.mirror ? -1 : 1;
  const side = -carport;
  const front = d / 2;
  const line = front + KOS_RUMAH.yard;
  const tower = top + KOS_RUMAH.tower.lift;
  const span = tower * KOS_RUMAH.tower.ratio;
  return {
    w,
    d,
    floors,
    top,
    carport,
    side,
    front,
    line,
    rooms: floors * KOS_RUMAH.roomsPerFloor,
    tower: { h: tower, span, x: side * (w / 2 - span / 2), z: -d / 2 - KOS_RUMAH.tower.back - span / 2 },
    sideDoor: front - KOS_RUMAH.sideDoor,
  };
}

function spots(w: number, carport: number): number[] {
  const { gap, edge } = KOS_RUMAH.motors;
  const inner = HOUSE.yard.gate / 2 + gap / 2;
  const out: number[] = [];
  for (const dir of [carport, -carport]) for (let x = w / 2 - edge; x >= inner; x -= gap) out.push(dir * x);
  return out;
}

export function rumahKosPlan(spec: Pick<RumahKosSpec, 'w' | 'd' | 'floors' | 'mirror' | 'seed'>): RumahSlot[] {
  const rand = seeded(spec.seed * 104729 + 7);
  const s = rumahKosShape(spec);
  const { motors, meters, hose } = KOS_RUMAH;
  const slots: RumahSlot[] = [];
  const free = spots(s.w, s.carport);
  const count = Math.min(free.length, motors.min + Math.floor(rand() * (motors.max - motors.min + 1)));
  const nose = s.front + motors.back + Math.max(...Object.values(VEHICLES).map((v) => v.length)) / 2;
  for (let i = 0; i < count; i++) {
    const x = free[i] ?? 0;
    const turn = (rand() < 0.5 ? 1 : -1) * (Math.PI / 2) + (rand() - 0.5) * motors.jitter;
    slots.push({ item: 'motor', vehicle: weighted(VEHICLE_WEIGHTS, rand()), x, y: 0, z: nose, turn, wall: false });
  }
  const wallX = s.side * (s.w / 2);
  const outward = s.side * (Math.PI / 2);
  const perRow = 3;
  for (let i = 0; i < Math.min(s.rooms, perRow * 2); i++) {
    const row = Math.floor(i / perRow);
    const z = s.sideDoor - meters.from - (i % perRow) * meters.gap;
    slots.push({ item: 'meter', x: wallX, y: STOREY.base + meters.y + row * 0.42, z, turn: outward, wall: true });
  }
  slots.push({ item: 'lamp', x: wallX, y: STOREY.base + 2.2, z: s.sideDoor, turn: outward, wall: true });
  slots.push({
    item: 'hose',
    x: s.carport * (s.w / 2),
    y: STOREY.base + hose.y,
    z: s.front - hose.from,
    turn: s.carport * (Math.PI / 2),
    wall: true,
  });
  for (let floor = 1; floor < s.floors; floor++)
    if (rand() < KOS.ac + 0.3)
      slots.push({ item: 'ac', x: wallX, y: STOREY.base + floor * STOREY.floor + 1.55, z: -s.d / 4, turn: outward, wall: true });
  const benchX = -s.carport * (s.w / 4 + HOUSE.yard.gate / 4);
  slots.push({ item: 'bench', x: benchX, y: 0, z: s.line - KOS_RUMAH.bench, turn: Math.PI, wall: false });
  for (const dir of [-1, 1])
    if (rand() < 0.8)
      slots.push({
        item: pick(['potA', 'potB'] as const, rand()),
        x: dir * (HOUSE.yard.gate / 2 + 0.3),
        y: 0,
        z: s.line - 0.35,
        turn: rand() * Math.PI * 2,
        wall: false,
      });
  return slots;
}

export function rumahKosBlocks(spec: Pick<RumahKosSpec, 'w' | 'd' | 'floors' | 'mirror'>): RumahBlock[] {
  const s = rumahKosShape(spec);
  const legs = s.tower.span * KOS_RUMAH.tower.block;
  return [
    { x: 0, z: 0, w: s.w, d: s.d },
    ...yardWalls(s.w, s.d, 0, 0.3, KOS_RUMAH.yard).map((r) => ({ x: r.x + r.w / 2, z: r.z + r.h / 2, w: r.w, d: r.h })),
    { x: s.tower.x, z: s.tower.z, w: legs, d: legs },
  ];
}
