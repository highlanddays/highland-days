export type Vec3 = readonly [number, number, number];

export interface Shot {
  at: Vec3;
  look: Vec3;
}

export interface Track {
  keys: readonly Shot[];
  samples: number;
  table: readonly number[];
  total: number;
}

function spline(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

function wrap(i: number, n: number): number {
  return ((i % n) + n) % n;
}

function curve(points: readonly Vec3[], u: number): Vec3 {
  const n = points.length;
  const seg = Math.floor(u);
  const t = u - seg;
  const p = (k: number): Vec3 => points[wrap(seg + k, n)] ?? [0, 0, 0];
  const [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
  return [spline(a[0], b[0], c[0], d[0], t), spline(a[1], b[1], c[1], d[1], t), spline(a[2], b[2], c[2], d[2], t)];
}

function shotAtParam(keys: readonly Shot[], u: number): Shot {
  const at = curve(
    keys.map((k) => k.at),
    u,
  );
  const offsets = keys.map((k): Vec3 => [k.look[0] - k.at[0], k.look[1] - k.at[1], k.look[2] - k.at[2]]);
  const [dx, dy, dz] = curve(offsets, u);
  const [reach] = curve(
    offsets.map((o): Vec3 => [Math.hypot(o[0], o[2]), 0, 0]),
    u,
  );
  const flat = Math.hypot(dx, dz);
  const k = flat > 0 ? reach / flat : 0;
  return { at, look: [at[0] + dx * k, at[1] + dy, at[2] + dz * k] };
}

export function pitchDeg(shot: Shot): number {
  const flat = Math.hypot(shot.look[0] - shot.at[0], shot.look[2] - shot.at[2]);
  return (Math.atan2(shot.at[1] - shot.look[1], flat) * 180) / Math.PI;
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function track(keys: readonly Shot[], samples: number): Track {
  const steps = keys.length * samples;
  const table = [0];
  let prev = shotAtParam(keys, 0).at;
  for (let i = 1; i <= steps; i++) {
    const next = shotAtParam(keys, i / samples).at;
    table.push((table[i - 1] ?? 0) + dist(prev, next));
    prev = next;
  }
  return { keys, samples, table, total: table[steps] ?? 0 };
}

export function shotAt(tr: Track, distance: number): Shot {
  if (tr.total <= 0) return shotAtParam(tr.keys, 0);
  const s = wrap(distance, tr.total);
  let lo = 0;
  let hi = tr.table.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((tr.table[mid] ?? 0) <= s) lo = mid;
    else hi = mid;
  }
  const a = tr.table[lo] ?? 0;
  const b = tr.table[hi] ?? a;
  const f = b > a ? (s - a) / (b - a) : 0;
  return shotAtParam(tr.keys, (lo + f) / tr.samples);
}

export function streamFocus(shot: Shot, lead: number): { x: number; z: number } {
  const dx = shot.look[0] - shot.at[0];
  const dz = shot.look[2] - shot.at[2];
  const len = Math.hypot(dx, dz);
  if (len === 0) return { x: shot.at[0], z: shot.at[2] };
  return { x: shot.at[0] + (dx / len) * lead, z: shot.at[2] + (dz / len) * lead };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function viewCorners(shot: Shot, fovDeg: number, aspect: number, depth: number): Vec3[] {
  const f = normalize([shot.look[0] - shot.at[0], shot.look[1] - shot.at[1], shot.look[2] - shot.at[2]]);
  const r = normalize(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const v = Math.tan((fovDeg * Math.PI) / 360) * depth;
  const h = v * aspect;
  const corners: Vec3[] = [shot.at];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      corners.push([
        shot.at[0] + f[0] * depth + r[0] * h * sx + u[0] * v * sy,
        shot.at[1] + f[1] * depth + r[1] * h * sx + u[1] * v * sy,
        shot.at[2] + f[2] * depth + r[2] * h * sx + u[2] * v * sy,
      ]);
  return corners;
}

export function viewReach(shot: Shot, focus: { x: number; z: number }, fovDeg: number, aspect: number, depth: number): number {
  return Math.max(...viewCorners(shot, fovDeg, aspect, depth).map(([x, , z]) => Math.hypot(x - focus.x, z - focus.z)));
}
