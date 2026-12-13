import { KOS_MINIMALIS, STOREY, VEHICLES } from '../../config/world.ts';
import { pick, VEHICLE_WEIGHTS, type KosItem, type VehicleKey } from './kos-life-plan.ts';
import { seeded, weighted } from './variety.ts';

export type Cladding = (typeof KOS_MINIMALIS.claddings)[number];

export interface KosMinimalisSpec {
  w: number;
  d: number;
  floors: number;
  wall: string;
  frame: string;
  wood: string;
  cladding: Cladding;
  mirror: boolean;
  seed: number;
  sign: string;
}

export const DEFAULT_KOS_MINIMALIS: KosMinimalisSpec = {
  w: 9.6,
  d: 10.5,
  floors: 3,
  wall: KOS_MINIMALIS.walls[0],
  frame: KOS_MINIMALIS.frames[0],
  wood: KOS_MINIMALIS.woods[0],
  cladding: 'batu',
  mirror: false,
  seed: 1,
  sign: '',
};

export interface MinimalisSlot {
  item: KosItem | 'motor';
  vehicle?: VehicleKey;
  x: number;
  y: number;
  z: number;
  turn: number;
  wall: boolean;
}

export interface MinimalisBlock {
  x: number;
  z: number;
  w: number;
  d: number;
}

interface Span {
  from: number;
  to: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const span = (a: number, b: number): Span => ({ from: Math.min(a, b), to: Math.max(a, b) });
const longest = Math.max(...Object.values(VEHICLES).map((v) => v.length));

export function kosMinimalisShape(spec: Pick<KosMinimalisSpec, 'w' | 'd' | 'floors' | 'mirror'>) {
  const K = KOS_MINIMALIS;
  const w = clamp(spec.w, K.w.min, K.w.max);
  const d = clamp(spec.d, K.d.min, K.d.max);
  const floors = (K.floors as readonly number[]).includes(spec.floors) ? spec.floors : K.floors[0];
  const entry = spec.mirror ? -1 : 1;
  const front = d / 2;
  const line = front + K.yard;
  const top = STOREY.base + floors * STOREY.floor;
  const doorX = entry * (w / 2 - K.feature.w - K.entry.gap - K.entry.w / 2);
  const gateX = entry * (w / 2 - K.gate.edge - K.gate.w / 2);
  const sideRooms = Math.max(1, Math.floor(d / K.room));
  return {
    w,
    d,
    floors,
    entry,
    front,
    line,
    top,
    doorX,
    gateX,
    gate: span(gateX - K.gate.w / 2, gateX + K.gate.w / 2),
    feature: span(entry * (w / 2), entry * (w / 2 - K.feature.w)),
    face: span(-entry * (w / 2), entry * (w / 2 - K.feature.w)),
    park: span(-entry * (w / 2), doorX - entry * (K.entry.w / 2 + K.park.door)),
    sideRooms,
    roomLength: d / sideRooms,
    rooms: floors * sideRooms * 2,
  };
}

export type MinimalisShape = ReturnType<typeof kosMinimalisShape>;

export const floorBase = (floor: number): number => STOREY.base + floor * STOREY.floor;

export const sideRoomZ = (s: Pick<MinimalisShape, 'front' | 'roomLength'>, room: number): number => s.front - s.roomLength * (room + 0.5);

export function motorSpots(s: MinimalisShape): number[] {
  const { gap, edge } = KOS_MINIMALIS.motors;
  const out: number[] = [];
  const start = -s.entry * (s.w / 2 - edge);
  const reach = Math.abs(s.park.to - s.park.from) - edge * 2;
  for (let t = 0; t <= reach + 1e-9; t += gap) out.push(start + s.entry * t);
  return out;
}

export function kosMinimalisPlan(spec: Pick<KosMinimalisSpec, 'w' | 'd' | 'floors' | 'mirror' | 'seed'>): MinimalisSlot[] {
  const K = KOS_MINIMALIS;
  const rand = seeded(spec.seed * 15485863 + 11);
  const s = kosMinimalisShape(spec);
  const slots: MinimalisSlot[] = [];
  const spots = motorSpots(s);
  const count = Math.min(spots.length, K.motors.min + Math.floor(rand() * (K.motors.max - K.motors.min + 1)));
  const z = s.front + K.motors.back + longest / 2;
  for (let i = 0; i < count; i++) {
    const turn = (rand() < 0.5 ? 1 : -1) * (Math.PI / 2) + (rand() - 0.5) * K.motors.jitter;
    slots.push({ item: 'motor', vehicle: weighted(VEHICLE_WEIGHTS, rand()), x: spots[i] ?? 0, y: 0, z, turn, wall: false });
  }
  for (let floor = 0; floor < s.floors; floor++)
    for (const side of [-1, 1])
      for (let room = 0; room < s.sideRooms; room++)
        slots.push({
          item: 'ac',
          x: side * (s.w / 2),
          y: floorBase(floor) + K.side.ac.y,
          z: sideRoomZ(s, room) - K.side.ac.from,
          turn: side * (Math.PI / 2),
          wall: true,
        });
  const doorSide = s.doorX - s.entry * (K.entry.w / 2 + 0.35);
  slots.push({
    item: pick(['potA', 'potB'] as const, rand()),
    x: doorSide,
    y: 0,
    z: s.front + 0.4,
    turn: rand() * Math.PI * 2,
    wall: false,
  });
  slots.push({
    item: pick(['potA', 'potB'] as const, rand()),
    x: s.entry * (s.w / 2 - 0.5),
    y: 0,
    z: s.front + 0.4,
    turn: rand() * Math.PI * 2,
    wall: false,
  });
  slots.push({ item: 'trash', x: -s.entry * (s.w / 2 - 0.45), y: 0, z: s.line - 0.55, turn: rand() * Math.PI * 2, wall: false });
  return slots;
}

export function kosMinimalisBlocks(spec: Pick<KosMinimalisSpec, 'w' | 'd' | 'floors' | 'mirror'>): MinimalisBlock[] {
  const s = kosMinimalisShape(spec);
  const t = KOS_MINIMALIS.fence.thick;
  const out: MinimalisBlock[] = [{ x: 0, z: 0, w: s.w, d: s.d }];
  for (const [a, b] of [
    [-s.w / 2, s.gate.from],
    [s.gate.to, s.w / 2],
  ] as const)
    if (b - a > 0.05) out.push({ x: (a + b) / 2, z: s.line - t / 2, w: b - a, d: t });
  for (const side of [-1, 1]) out.push({ x: side * (s.w / 2 - t / 2), z: s.front + KOS_MINIMALIS.yard / 2, w: t, d: KOS_MINIMALIS.yard });
  return out;
}
