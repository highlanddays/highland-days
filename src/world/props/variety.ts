import { HOUSE } from '../../config/world.ts';

export const PLANS = ['box', 'ell', 'twin'] as const;
export const FRONTS = ['', 'teras', 'carport', 'balkon'] as const;
export const GATES = ['', 'besi', 'tembok'] as const;
export const WINDOW_STYLES = ['nako', 'kupu', 'lebar', 'krepyak'] as const;

export type Plan = (typeof PLANS)[number];
export type Front = (typeof FRONTS)[number];
export type Gate = (typeof GATES)[number];
export type WindowStyle = (typeof WINDOW_STYLES)[number];
export type HouseRoof = keyof typeof HOUSE.looks.roof;

export interface HouseLook {
  plan: Plan;
  mirror: boolean;
  floors: number;
  roof: HouseRoof;
  wall: 'plaster' | 'brick';
  wallColor: string;
  roofColor: string;
  trim: string;
  doorColor: string;
  front: Front;
  gate: Gate;
  window: WindowStyle;
  canopy: boolean;
  windows: number;
  doorX: number;
}

export const weighted = <K extends string>(table: Readonly<Record<K, number>>, roll: number): K => {
  const entries = Object.entries(table) as [K, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let left = Math.min(Math.max(roll, 0), 0.999999) * total;
  let chosen = entries[0]?.[0];
  for (const [key, w] of entries) {
    chosen = key;
    if (left < w) break;
    left -= w;
  }
  if (chosen === undefined) throw new Error('tabel bobot kosong');
  return chosen;
};

const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))] as T;

export function allowedPlan(plan: Plan, w: number): Plan {
  if (plan === 'twin' && w < HOUSE.twin.minW) return w >= HOUSE.ell.minW ? 'ell' : 'box';
  if (plan === 'ell' && w < HOUSE.ell.minW) return 'box';
  return plan;
}

export function allowedFront(front: Front, look: Pick<HouseLook, 'plan' | 'floors' | 'gate'>, w: number): Front {
  if (front === 'balkon' && (look.floors < 2 || look.plan === 'ell')) return 'teras';
  if (front === 'carport' && (look.gate === '' || w < HOUSE.carport.minW || look.plan !== 'box')) return look.plan === 'ell' ? '' : 'teras';
  if (front === 'teras' && look.plan === 'ell') return '';
  return front;
}

export const carportDoor = (w: number, mirror: boolean): number => (mirror ? 1 : -1) * Math.round(((w - HOUSE.carport.w) / 2) * 4) / 4;

export const carportX = (w: number, mirror: boolean): number => (mirror ? -1 : 1) * (w / 2 - HOUSE.carport.w / 2);

export function houseLook(rand: () => number, w: number): HouseLook {
  const L = HOUSE.looks;
  const plan = allowedPlan(weighted(L.plans, rand()), w);
  const floors = plan === 'twin' || rand() < L.floors2 ? 2 : 1;
  const gate = weighted(L.gate, rand());
  const look = { plan, floors, gate };
  const front = allowedFront(weighted(L.front, rand()), look, w);
  const roof = weighted(L.roof, rand());
  const windowStyle = weighted(L.window, rand());
  const mirror = rand() < 0.5;
  const shift = Math.round((rand() - 0.5) * (w - 3) * 2) / 4;
  return {
    ...look,
    mirror,
    roof: plan !== 'box' && roof === 'flat' ? 'hip' : roof,
    wall: rand() < L.brick ? 'brick' : 'plaster',
    wallColor: pick(L.walls, rand()),
    roofColor: pick(L.roofs, rand()),
    trim: pick(L.trims, rand()),
    doorColor: pick(L.doors, rand()),
    front,
    window: windowStyle,
    canopy: rand() < L.canopy,
    windows: windowStyle === 'lebar' ? 1 : 2,
    doorX: plan !== 'box' ? 0 : front === 'carport' ? carportDoor(w, mirror) : front === 'balkon' ? 0 : shift,
  };
}

export const lookKey = (l: Pick<HouseLook, 'plan' | 'roof' | 'wallColor' | 'front' | 'window'>): string =>
  [l.plan, l.roof, l.wallColor, l.front, l.window].join('|');

export function distinctLook(rand: () => number, w: number, neighbours: readonly HouseLook[], tries = 12): HouseLook {
  const clash = (a: HouseLook) =>
    neighbours.some((b) => lookKey(a) === lookKey(b) || (a.plan === b.plan && a.roof === b.roof) || a.wallColor === b.wallColor);
  let look = houseLook(rand, w);
  for (let i = 0; i < tries && clash(look); i++) look = houseLook(rand, w);
  return look;
}

export interface Rect {
  x: number;
  z: number;
  w: number;
  h: number;
}

export function yardWalls(w: number, d: number, doorX: number, thick = 0.3): Rect[] {
  const { d: depth, gate } = HOUSE.yard;
  const line = d / 2 + depth;
  const left = doorX - gate / 2;
  const right = doorX + gate / 2;
  const out: Rect[] = [];
  if (left > -w / 2 + 0.05) out.push({ x: -w / 2, z: line - thick / 2, w: left + w / 2, h: thick });
  if (right < w / 2 - 0.05) out.push({ x: right, z: line - thick / 2, w: w / 2 - right, h: thick });
  for (const side of [-1, 1]) out.push({ x: side * (w / 2) - thick / 2, z: d / 2, w: thick, h: depth });
  return out;
}

export interface Layout {
  plan: Plan;
  flip: 1 | -1;
  doorX: number;
  wing: number;
  inset: number;
  split: number;
}

export function layoutOf(spec: { plan: Plan; mirror: boolean; w: number; d: number; doorX: number }): Layout {
  const plan = allowedPlan(spec.plan, spec.w);
  const flip = spec.mirror ? -1 : 1;
  const wing = spec.w * HOUSE.ell.wing;
  const inset = Math.min(HOUSE.ell.inset, spec.d * 0.45);
  const split = spec.w * HOUSE.twin.split;
  const doorX = plan === 'ell' ? (-flip * wing) / 2 : plan === 'twin' ? -flip * (spec.w / 2 - split / 2) : spec.doorX;
  return { plan, flip, doorX, wing, inset, split };
}

type PropsLike = Readonly<Record<string, unknown>>;

const planOf = (p: PropsLike): Plan => {
  const shop = (typeof p.awning === 'string' && p.awning !== '') || (typeof p.sign === 'string' && p.sign !== '');
  return shop ? 'box' : (PLANS.find((x) => x === p.plan) ?? 'box');
};

const numberOf = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export const buildingDoorX = (p: PropsLike): number =>
  layoutOf({ plan: planOf(p), mirror: p.mirror === true, w: numberOf(p.w, 5), d: numberOf(p.d, 4), doorX: numberOf(p.doorX, 0) }).doorX;

export function buildingDeck(p: PropsLike): { w: number; d: number } | null {
  if (allowedPlan(planOf(p), numberOf(p.w, 5)) === 'ell') return null;
  if (p.front === 'balkon' && numberOf(p.floors, 1) > 1) return { w: HOUSE.balcony.w, d: HOUSE.balcony.d };
  if (p.front === 'teras' || p.front === 'balkon') return { w: HOUSE.teras.w, d: HOUSE.teras.d };
  return null;
}
