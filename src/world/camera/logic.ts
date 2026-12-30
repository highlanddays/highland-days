export interface Vec2 {
  x: number;
  y: number;
}

export interface CameraRig {
  yaw: number;
  zoom: number;
  focus: Vec2;
  pan: Vec2;
}

export interface CameraInput {
  rotate: number;
  zoom: number;
  pan: Vec2;
  twist: number;
}

export interface CameraRules {
  minZoom: number;
  maxZoom: number;
  zoomStep: number;
  rotateSpeed: number;
  follow: number;
  recenter: number;
  maxPan: number;
  panPerPixel: number;
  edgeInset: number;
}

export interface CameraContext {
  target: Vec2;
  moving: boolean;
  bounds: { width: number; height: number };
  locked: boolean;
  distance: number;
}

export const NEUTRAL: CameraRig = { yaw: 0, zoom: 1, focus: { x: 0, y: 0 }, pan: { x: 0, y: 0 } };

export function rotateVec(v: Vec2, yaw: number): Vec2 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: v.x * c + v.y * s, y: -v.x * s + v.y * c };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampToBounds(p: Vec2, bounds: CameraContext['bounds'], inset: number): Vec2 {
  const axis = (v: number, size: number) => (size <= inset * 2 ? size / 2 : clamp(v, inset, size - inset));
  return { x: axis(p.x, bounds.width), y: axis(p.y, bounds.height) };
}

export function stepCamera(rig: CameraRig, input: CameraInput, ctx: CameraContext, dt: number | null, rules: CameraRules): CameraRig {
  const zoom = clamp(rig.zoom * Math.exp(input.zoom * rules.zoomStep), rules.minZoom, rules.maxZoom);
  if (ctx.locked) return { yaw: 0, zoom, focus: { ...ctx.target }, pan: { x: 0, y: 0 } };
  const step = dt ?? 0;
  const yaw = rig.yaw + input.rotate * rules.rotateSpeed * step + input.twist;
  const scale = ctx.distance * zoom * rules.panPerPixel;
  const drag = rotateVec({ x: -input.pan.x * scale, y: -input.pan.y * scale }, yaw);
  let pan = { x: rig.pan.x + drag.x, y: rig.pan.y + drag.y };
  if (ctx.moving) {
    const keep = dt === null ? 0 : Math.exp(-rules.recenter * step);
    pan = { x: pan.x * keep, y: pan.y * keep };
  }
  const len = Math.hypot(pan.x, pan.y);
  if (len > rules.maxPan) pan = { x: (pan.x / len) * rules.maxPan, y: (pan.y / len) * rules.maxPan };
  const desired = clampToBounds({ x: ctx.target.x + pan.x, y: ctx.target.y + pan.y }, ctx.bounds, rules.edgeInset);
  const k = dt === null ? 1 : Math.min(1, rules.follow * step);
  const focus = { x: rig.focus.x + (desired.x - rig.focus.x) * k, y: rig.focus.y + (desired.y - rig.focus.y) * k };
  return { yaw, zoom, focus, pan };
}

export function cameraOffset(rig: Pick<CameraRig, 'yaw' | 'zoom'>, distance: number, pitch: number): { x: number; y: number; z: number } {
  const d = distance * rig.zoom;
  const horizontal = Math.cos(pitch) * d;
  return { x: Math.sin(rig.yaw) * horizontal, y: Math.sin(pitch) * d, z: Math.cos(rig.yaw) * horizontal };
}

export interface ViewRules {
  fov: number;
  pitchDeg: number;
  distance: number;
  maxZoom: number;
  maxPan: number;
}

export function viewReach(rules: ViewRules, aspect: number, drop = 0): number {
  const pitch = (rules.pitchDeg * Math.PI) / 180;
  const t = Math.tan((rules.fov * Math.PI) / 360);
  const d = rules.distance * rules.maxZoom;
  const height = Math.sin(pitch) * d + drop;
  const back = Math.cos(pitch) * d;
  const down = Math.sin(pitch) - Math.cos(pitch) * t;
  if (down <= 0) return Infinity;
  const s = height / down;
  const ahead = (Math.cos(pitch) + Math.sin(pitch) * t) * s - back;
  return Math.hypot(ahead, t * aspect * s) + rules.maxPan;
}

export interface LowRules {
  pitchDeg: number;
  pitchFarDeg: number;
  lift: number;
  maxZoom: number;
}

export function lowView(low: LowRules | null, top: { pitchDeg: number }, zoom: number): { pitch: number; lift: number } {
  const rad = (d: number) => (d * Math.PI) / 180;
  if (!low) return { pitch: rad(top.pitchDeg), lift: 0 };
  const t = Math.min(1, Math.max(0, (zoom - 1) / Math.max(1e-6, low.maxZoom - 1)));
  return { pitch: rad(low.pitchDeg + (low.pitchFarDeg - low.pitchDeg) * t), lift: low.lift };
}

export interface Box2 {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function clearReach(from: Vec2, to: Vec2, boxes: readonly Box2[], margin: number): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let reach = 1;
  for (const b of boxes) {
    const x0 = b.x - margin;
    const y0 = b.y - margin;
    const x1 = b.x + b.w + margin;
    const y1 = b.y + b.h + margin;
    if (from.x > x0 && from.x < x1 && from.y > y0 && from.y < y1) continue;
    let enter = 0;
    let leave = 1;
    for (const [o, d, lo, hi] of [
      [from.x, dx, x0, x1],
      [from.y, dy, y0, y1],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (o <= lo || o >= hi) leave = -1;
        continue;
      }
      const a = (lo - o) / d;
      const c = (hi - o) / d;
      enter = Math.max(enter, Math.min(a, c));
      leave = Math.min(leave, Math.max(a, c));
    }
    if (enter < leave && enter < reach) reach = enter;
  }
  return reach;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface Damped {
  value: number;
  speed: number;
}

export function stepSpring(from: Damped, target: number, time: number, dt: number): Damped {
  const omega = 2 / time;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const gap = from.value - target;
  const drift = (from.speed + omega * gap) * dt;
  return { value: target + (gap + drift) * decay, speed: (from.speed - omega * drift) * decay };
}

export function stepHeight(
  from: Damped | null,
  base: number,
  rise: number,
  time: number,
  snap: number,
  dt: number | null,
): Damped & { height: number } {
  const target = base + rise;
  const next = !dt || !from || Math.abs(target - from.value) > snap ? { value: target, speed: 0 } : stepSpring(from, target, time, dt);
  return { ...next, height: Math.max(base, next.value) };
}

export function slopeRise(
  from: Point3,
  offset: Point3,
  along: readonly number[],
  clearance: number,
  groundAt: (x: number, z: number) => number,
): number {
  return along.reduce((most, t) => {
    const need = groundAt(from.x + offset.x * t, from.z + offset.z * t) + clearance * Math.min(1, t) - (from.y + offset.y * t);
    return Math.max(most, need / t);
  }, 0);
}
