import { HOUSE, KOS, KOS_GANG, STOREY, VEHICLES } from '../../config/world.ts';
import { pick, VEHICLE_WEIGHTS, type KosItem, type VehicleKey } from './kos-life-plan.ts';
import { seeded, weighted } from './variety.ts';

export type GangCover = (typeof KOS_GANG.covers)[number];
export type GangRoof = (typeof KOS_GANG.house.roofs)[number];

export interface KosGangSpec {
  d: number;
  rooms: number;
  roof: GangRoof;
  cover: GangCover;
  wall: string;
  roofColor: string;
  door: string;
  mirror: boolean;
  seed: number;
  sign: string;
}

export const DEFAULT_KOS_GANG: KosGangSpec = {
  d: 6,
  rooms: 3,
  roof: 'gable',
  cover: 'fiber',
  wall: KOS_GANG.walls[0],
  roofColor: '#9b3b2f',
  door: KOS.doors[0],
  mirror: false,
  seed: 1,
  sign: '',
};

export interface GangSlot {
  item: KosItem | 'motor';
  vehicle?: VehicleKey;
  x: number;
  y: number;
  z: number;
  turn: number;
  wall: boolean;
}

export interface GangBlock {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface GangRoom {
  row: -1 | 1;
  index: number;
  z: number;
  top: number;
  door: number;
  window: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function kosGangShape(spec: Pick<KosGangSpec, 'd' | 'rooms' | 'mirror'>) {
  const K = KOS_GANG;
  const d = clamp(spec.d, K.house.d.min, K.house.d.max);
  const perRow = clamp(Math.round(spec.rooms), K.rooms.min, K.rooms.max);
  const w = K.room.d * 2 + K.gang;
  const side = spec.mirror ? -1 : 1;
  const houseW = w - K.lorong;
  const houseX = (-side * K.lorong) / 2;
  const front = d / 2;
  const line = front + K.yard;
  const back = -d / 2;
  const court = back - K.court;
  const length = perRow * K.room.w;
  const end = court - length;
  const rear = end - K.bath.d;
  const lorongX = side * (w / 2 - K.lorong / 2);
  const rowX = K.gang / 2 + K.room.d / 2;
  const eave = STOREY.base + K.room.h;
  return {
    w,
    d,
    side,
    perRow,
    rooms: perRow * 2,
    houseW,
    houseX,
    front,
    line,
    back,
    court,
    length,
    end,
    rear,
    lorongX,
    rowX,
    eave,
    ridge: eave + K.roof.fall,
    cover: eave + K.roof.fall + K.cover.lift,
    gateX: lorongX,
  };
}

export type GangShape = ReturnType<typeof kosGangShape>;

export function gangRooms(s: GangShape): GangRoom[] {
  const out: GangRoom[] = [];
  for (const row of [-1, 1] as const)
    for (let index = 0; index < s.perRow; index++) {
      const top = s.court - index * KOS_GANG.room.w;
      out.push({
        row,
        index,
        z: top - KOS_GANG.room.w / 2,
        top,
        door: top - KOS_GANG.door.at,
        window: top - KOS_GANG.window.at,
      });
    }
  return out;
}

export function courtMotorSpots(s: GangShape): number[] {
  const { gap } = KOS_GANG.motors;
  const from = -s.side * (s.w / 2 - 0.5);
  const to = -s.side * (KOS_GANG.gang / 2 + 0.45);
  const out: number[] = [];
  for (let t = 0; t <= Math.abs(to - from) + 1e-9; t += gap) out.push(from + s.side * t);
  return out;
}

export function kosGangPlan(spec: Pick<KosGangSpec, 'd' | 'rooms' | 'mirror' | 'seed'>): GangSlot[] {
  const K = KOS_GANG;
  const rand = seeded(spec.seed * 49979687 + 17);
  const s = kosGangShape(spec);
  const slots: GangSlot[] = [];
  const spots = courtMotorSpots(s);
  const count = Math.min(spots.length, K.motors.min + Math.floor(rand() * (K.motors.max - K.motors.min + 1)));
  const z = (s.back + s.court) / 2;
  const longest = Math.max(...Object.values(VEHICLES).map((v) => v.length));
  const motorZ = Math.min(z, s.back - longest / 2 - 0.1);
  for (let i = 0; i < count; i++)
    slots.push({
      item: 'motor',
      vehicle: weighted(VEHICLE_WEIGHTS, rand()),
      x: spots[i] ?? 0,
      y: 0,
      z: motorZ,
      turn: (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.1,
      wall: false,
    });
  for (const room of gangRooms(s)) {
    const face = room.row * (K.gang / 2);
    const inward = room.row < 0 ? Math.PI / 2 : -Math.PI / 2;
    const step = -room.row * 0.28;
    slots.push({ item: 'meter', x: face, y: STOREY.base + KOS.meter.y, z: room.door - 0.62, turn: inward, wall: true });
    slots.push({ item: 'lamp', x: face, y: STOREY.base + KOS.lamp.y, z: room.door + 0.62, turn: inward, wall: true });
    if (rand() < 0.55)
      slots.push({
        item: pick(['gallon', 'lpg', 'crate'] as const, rand()),
        x: face + step,
        y: 0,
        z: room.window - 0.3 + rand() * 0.2,
        turn: rand() * Math.PI * 2,
        wall: false,
      });
    if (rand() < 0.35)
      slots.push({
        item: pick(['potA', 'potB'] as const, rand()),
        x: face + step,
        y: 0,
        z: room.top - 0.25,
        turn: rand() * Math.PI * 2,
        wall: false,
      });
  }
  slots.push({ item: 'trash', x: s.side * (s.w / 2 - 0.45), y: 0, z: s.court + 0.45, turn: rand() * Math.PI * 2, wall: false });
  slots.push({ item: 'broom', x: -s.side * (K.gang / 2 + 0.25), y: 0, z: s.end + 0.3, turn: rand() * Math.PI * 2, wall: false });
  for (const dir of [-1, 1])
    if (rand() < 0.8)
      slots.push({
        item: pick(['potA', 'potB'] as const, rand()),
        x: s.houseX + dir * (s.houseW / 2 - 0.5),
        y: 0,
        z: s.line - 0.4,
        turn: rand() * Math.PI * 2,
        wall: false,
      });
  return slots;
}

export function kosGangBlocks(spec: Pick<KosGangSpec, 'd' | 'rooms' | 'mirror'>): GangBlock[] {
  const K = KOS_GANG;
  const s = kosGangShape(spec);
  const t = 0.16;
  const gate = { from: s.gateX - HOUSE.yard.gate / 2, to: s.gateX + HOUSE.yard.gate / 2 };
  const out: GangBlock[] = [
    { x: s.houseX, z: 0, w: s.houseW, d: s.d },
    { x: -s.rowX, z: (s.court + s.end) / 2, w: K.room.d, d: s.length },
    { x: s.rowX, z: (s.court + s.end) / 2, w: K.room.d, d: s.length },
    { x: 0, z: (s.end + s.rear) / 2, w: s.w, d: K.bath.d },
  ];
  for (const [a, b] of [
    [-s.w / 2, gate.from],
    [gate.to, s.w / 2],
  ] as const)
    if (b - a > 0.05) out.push({ x: (a + b) / 2, z: s.line - t / 2, w: b - a, d: t });
  for (const run of boundaryRuns(s)) out.push({ x: run.x, z: (run.from + run.to) / 2, w: t, d: run.to - run.from });
  return out;
}

export interface BoundaryRun {
  x: number;
  from: number;
  to: number;
  high: boolean;
}

export function boundaryRuns(s: GangShape): BoundaryRun[] {
  const lorong = s.side * (s.w / 2);
  const house = -lorong;
  return [
    { x: lorong, from: s.front, to: s.line, high: false },
    { x: lorong, from: s.court, to: s.front, high: true },
    { x: house, from: s.front, to: s.line, high: false },
    { x: house, from: s.court, to: s.back, high: true },
  ];
}
