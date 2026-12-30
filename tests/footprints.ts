import { DOOR_STEP, HOUSE } from '../src/config/world';
import { rockBlock } from '../src/world/props/rock-plan';

export interface Placed {
  kind: string;
  x: number;
  y: number;
  props: Record<string, unknown>;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Footprint extends Rect {
  model: string;
}

const SIZE: Readonly<Record<string, readonly [number, number]>> = {
  haystack: [2.7, 2.7],
  bench: [1.35, 0.7],
  sign: [1.1, 0.2],
  bulletin_board: [2.1, 0.4],
  power_pole: [0.3, 0.3],
  street_lamp: [0.3, 0.3],
  pot: [0.5, 0.5],
  tree: [0.6, 0.6],
  pine: [0.6, 0.6],
  bamboo: [0.9, 0.9],
  banana: [0.6, 0.6],
};
const BLOCKED: readonly string[] = [
  'warung',
  'food_cart',
  'pos_ronda',
  'farmhouse',
  'rumah_panggung',
  'kos',
  'kos_gang',
  'kos_rumah',
  'kos_minimalis',
  'warung_tenda',
  'fisher_stall',
  'minimarket',
  'boat',
];

const around = (x: number, y: number, w: number, h: number): Rect => ({ x: x - w / 2, y: y - h / 2, w, h });
const holds = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function footprintOf(o: Placed, collisions: readonly Rect[]): Footprint | null {
  if (o.kind !== 'prop') return null;
  const model = String(o.props.model);
  const turned = Math.abs(Number(o.props.rotation ?? 0)) % 180 === 90;
  const size = SIZE[model];
  if (size) return { model, ...around(o.x, o.y, turned ? size[1] : size[0], turned ? size[0] : size[1]) };
  if (model === 'rock') return { model, ...rockBlock(o.x, o.y, Number(o.props.scale ?? 1), o.props.shape as number | undefined) };
  if (model === 'fence') {
    const length = Number(o.props.length);
    return { model, ...around(o.x, o.y, turned ? 0.2 : length, turned ? length : 0.2) };
  }
  if (model === 'building') {
    const [w, d] = [Number(o.props.w), Number(o.props.d)];
    const gated = typeof o.props.gate === 'string' && o.props.gate !== '';
    const front = gated ? HOUSE.yard.d : o.props.porch === true ? DOOR_STEP.porch.d : 0;
    return { model, x: o.x - w / 2, y: o.y - d / 2, w, h: d + front };
  }
  if (!BLOCKED.includes(model)) return null;
  const hit = collisions.filter((r) => holds(r, o.x, o.y)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return hit ? { model, ...hit } : null;
}

export const gapOf = (a: Rect, b: Rect): number => {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
};
