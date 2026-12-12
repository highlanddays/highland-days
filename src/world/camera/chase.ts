import type { Vec2 } from './logic';

export interface ChaseRules {
  delay: number;
  response: number;
  maxTurn: number;
  backAngle: number;
  backFactor: number;
  pause: number;
  minSpeed: number;
  relock: number;
  teleport: number;
}

export interface ChaseState {
  moving: number;
  pause: number;
}

export interface SteerLock {
  yaw: number;
  input: Vec2;
}

export const CHASE_IDLE: ChaseState = { moving: 0, pause: 0 };

const TAU = Math.PI * 2;

export function wrapAngle(a: number): number {
  const w = (((a + Math.PI) % TAU) + TAU) % TAU;
  return w - Math.PI;
}

export const behind = (heading: Vec2): number => Math.atan2(-heading.x, -heading.y);

export function stepChase(
  yaw: number,
  state: ChaseState,
  velocity: Vec2 | null,
  manual: boolean,
  dt: number,
  rules: ChaseRules,
): { yaw: number; state: ChaseState } {
  const pause = manual ? rules.pause : Math.max(0, state.pause - dt);
  const speed = velocity ? Math.hypot(velocity.x, velocity.y) : 0;
  if (!velocity || speed < rules.minSpeed) return { yaw, state: { moving: 0, pause } };
  const moving = state.moving + dt;
  if (pause > 0 || moving < rules.delay) return { yaw, state: { moving, pause } };
  const delta = wrapAngle(behind(velocity) - yaw);
  const factor = Math.abs(delta) > rules.backAngle ? rules.backFactor : 1;
  const eased = delta * (1 - Math.exp(-rules.response * factor * dt));
  const limit = rules.maxTurn * factor * dt;
  const turn = Math.max(-limit, Math.min(limit, eased));
  return { yaw: wrapAngle(yaw + turn), state: { moving, pause } };
}

const angleOf = (v: Vec2) => Math.atan2(v.y, v.x);

export function steer(lock: SteerLock | null, input: Vec2, yaw: number, rules: Pick<ChaseRules, 'relock'>): SteerLock | null {
  if (Math.hypot(input.x, input.y) < 1e-3) return null;
  if (lock && Math.abs(wrapAngle(angleOf(input) - angleOf(lock.input))) <= rules.relock) return lock;
  return { yaw, input: { ...input } };
}
