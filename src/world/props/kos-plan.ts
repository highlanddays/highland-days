import { KOS } from '../../config/world.ts';

export type KosRoof = (typeof KOS.roofs)[number];

export interface KosSpec {
  rooms: number;
  floors: number;
  roof: KosRoof;
  wall: string;
  door: string;
  mirror: boolean;
  seed: number;
  sign: string;
}

export const DEFAULT_KOS: KosSpec = {
  rooms: 4,
  floors: 2,
  roof: 'datar',
  wall: KOS.walls[0],
  door: KOS.doors[0],
  mirror: false,
  seed: 1,
  sign: '',
};

export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

export const kosRooms = (rooms: number): number => Math.min(KOS.rooms.max, Math.max(KOS.rooms.min, Math.round(rooms)));

export const kosFloors = (floors: number): number => Math.min(3, Math.max(2, Math.round(floors)));

export function kosSize(spec: Pick<KosSpec, 'rooms'>) {
  const W = kosRooms(spec.rooms) * KOS.room;
  const D = KOS.d + KOS.selasar;
  return { W, D, front: D / 2 - KOS.selasar };
}

export const levelY = (k: number): number => (k === 0 ? 0 : KOS.base + k * KOS.floor);

export interface Flight {
  lane: 'dalam' | 'luar';
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  steps: number;
}

export function stairLayout(spec: Pick<KosSpec, 'rooms' | 'floors' | 'mirror'>) {
  const { W, D, front } = kosSize(spec);
  const s = KOS.stair;
  const side = spec.mirror ? -1 : 1;
  const zone = s.w * 2 + s.gap;
  const inner = side * (W / 2 + s.w / 2);
  const outer = side * (W / 2 + s.w + s.gap + s.w / 2);
  const flights: Flight[] = [];
  let back = front;
  for (let k = 0; k < kosFloors(spec.floors) - 1; k++) {
    const lo = levelY(k);
    const hi = levelY(k + 1);
    const mid = (lo + hi) / 2;
    const steps = Math.round((mid - lo) / s.rise);
    const length = steps * s.run;
    back = front - length;
    flights.push({ lane: 'dalam', y0: lo, y1: mid, z0: front, z1: back, steps });
    flights.push({ lane: 'luar', y0: mid, y1: hi, z0: back, z1: front, steps });
  }
  const end = back - s.landing;
  return {
    side,
    zone,
    inner,
    outer,
    flights,
    back: { z0: end, z1: back },
    footprint: { x: side * (W / 2 + zone / 2), z: (D / 2 + end) / 2, w: zone, d: D / 2 - end },
  };
}

export function kosBlocks(spec: Pick<KosSpec, 'rooms' | 'floors' | 'mirror'>): Footprint[] {
  const { W, D } = kosSize(spec);
  return [{ x: 0, z: 0, w: W, d: D }, stairLayout(spec).footprint];
}

export function kosExtent(spec: Pick<KosSpec, 'rooms' | 'floors' | 'mirror'>): { x0: number; x1: number } {
  const xs = kosBlocks(spec).flatMap((b) => [b.x - b.w / 2, b.x + b.w / 2]);
  return { x0: Math.min(...xs), x1: Math.max(...xs) };
}
