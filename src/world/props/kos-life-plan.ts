import { KOS, VEHICLES } from '../../config/world.ts';
import { kosFloors, kosRooms, kosSize, levelY, type KosSpec } from './kos-plan.ts';
import { seeded, weighted } from './variety.ts';

export type KosItem = keyof typeof KOS.items;
export type VehicleKey = keyof typeof VEHICLES;
type Extra = keyof typeof KOS.extras;

export interface Slot {
  item: KosItem | 'motor';
  vehicle?: VehicleKey;
  x: number;
  y: number;
  z: number;
  turn: number;
  wall: boolean;
  floor: number;
  room: number;
}

export interface Dressing {
  floor: number;
  room: number;
  curtain: string | null;
  mat: string | null;
}

export const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))] as T;

export const VEHICLE_WEIGHTS = Object.fromEntries(Object.entries(VEHICLES).map(([id, v]) => [id, v.weight])) as Record<VehicleKey, number>;

export function kosLifePlan(spec: Pick<KosSpec, 'rooms' | 'floors' | 'seed'>): { slots: Slot[]; dressing: Dressing[] } {
  const rand = seeded(spec.seed * 7919 + 13);
  const { W, D, front } = kosSize(spec);
  const floors = kosFloors(spec.floors);
  const rooms = kosRooms(spec.rooms);
  const life = KOS.life;
  const slots: Slot[] = [];
  const dressing: Dressing[] = [];
  for (let floor = 0; floor < floors; floor++) {
    const y = floor === 0 ? KOS.base : levelY(floor);
    for (let room = 0; room < rooms; room++) {
      const cx = -W / 2 + KOS.room * (room + 0.5);
      const at = (item: Slot['item'], x: number, z: number, wall: boolean, dy = 0, turn = 0): Slot => ({
        item,
        x,
        y: y + dy,
        z,
        turn,
        wall,
        floor,
        room,
      });
      slots.push(at('meter', cx + KOS.meter.x, front, true, KOS.meter.y));
      slots.push(at('lamp', cx + KOS.lamp.x, front, true, KOS.lamp.y));
      if (rand() < KOS.ac) slots.push(at('ac', cx + 0.7, front, true, 2.1));
      dressing.push({
        floor,
        room,
        curtain: rand() < life.curtain ? pick(life.curtains, rand()) : null,
        mat: rand() < life.mat ? pick(life.mats, rand()) : null,
      });
      const parked = floor === 0 && rand() < life.motor;
      if (parked) {
        const vehicle = weighted(VEHICLE_WEIGHTS, rand());
        slots.push({ ...at('motor', cx + 0.42, front + 0.78, false, 0, (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.12), vehicle });
      }
      if (rand() < life.pot)
        slots.push(at(rand() < 0.5 ? 'potA' : 'potB', cx + 1.2, floor === 0 ? front + 0.25 : D / 2 - 0.35, false, 0, rand() * Math.PI * 2));
      if (rand() < life.extras) {
        const extra = weighted(KOS.extras as Readonly<Record<Extra, number>>, rand());
        const spin = (rand() - 0.5) * 0.8;
        if (extra === 'chair') {
          if (!parked) slots.push(at('chair', cx + 0.45, front + 0.55, false, 0, Math.PI + spin));
        } else if (extra === 'broom') slots.push(at('broom', cx - 0.1, front, true));
        else slots.push(at(extra, cx - 0.1, front + 0.22, false, 0, spin));
      }
    }
  }
  return { slots, dressing };
}
