export type Rgb = readonly [number, number, number];
type Mat = readonly [Rgb, Rgb, Rgb];

const SRGB_TO_2020: Mat = [
  [0.6274, 0.0691, 0.0164],
  [0.3293, 0.9195, 0.088],
  [0.0433, 0.0113, 0.8956],
];
const REC2020_TO_SRGB: Mat = [
  [1.6605, -0.1246, -0.0182],
  [-0.5876, 1.1329, -0.1006],
  [-0.0728, -0.0083, 1.1187],
];
const INSET: Mat = [
  [0.856627153315983, 0.137318972929847, 0.11189821299995],
  [0.0951212405381588, 0.761241990602591, 0.0767994186031903],
  [0.0482516061458583, 0.101439036467562, 0.811302368396859],
];
const OUTSET: Mat = [
  [1.1271005818144368, -0.1413297634984383, -0.14132976349843826],
  [-0.11060664309660323, 1.157823702216272, -0.11060664309660294],
  [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405],
];
const MIN_EV = -12.47393;
const MAX_EV = 4.026069;

const mul = (m: Mat, [x, y, z]: Rgb): Rgb => [
  m[0][0] * x + m[1][0] * y + m[2][0] * z,
  m[0][1] * x + m[1][1] * y + m[2][1] * z,
  m[0][2] * x + m[1][2] * y + m[2][2] * z,
];
const map = (v: Rgb, f: (x: number) => number): Rgb => [f(v[0]), f(v[1]), f(v[2])];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sigmoid = (x: number) => {
  const x2 = x * x;
  const x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
};

export function agx(color: Rgb, exposure = 1): Rgb {
  let c = mul(
    INSET,
    mul(
      SRGB_TO_2020,
      map(color, (x) => x * exposure),
    ),
  );
  c = map(c, (x) => sigmoid(clamp01((Math.log2(Math.max(x, 1e-10)) - MIN_EV) / (MAX_EV - MIN_EV))));
  c = map(mul(OUTSET, c), (x) => Math.max(0, x) ** 2.2);
  return map(mul(REC2020_TO_SRGB, c), clamp01);
}

const display = (x: number) => Math.max(0, x) ** (1 / 2.2);
const error = (a: Rgb, b: Rgb) => Math.max(...a.map((x, i) => Math.abs(display(x) - display(b[i] ?? 0))));

export function beforeAgx(target: Rgb, exposure = 1, steps = 40, ceiling = 64): Rgb {
  let c: Rgb = map(target, (x) => Math.max(x, 1e-4));
  let best = c;
  let bestError = Infinity;
  for (let i = 0; i <= steps; i++) {
    const out = agx(c, exposure);
    const e = error(out, target);
    if (e < bestError) {
      best = c;
      bestError = e;
    }
    const next = c.map((x, k) => Math.min(ceiling, Math.max(1e-6, (x * Math.max(target[k] ?? 0, 1e-4)) / Math.max(out[k] ?? 0, 1e-4))));
    c = [next[0] ?? 0, next[1] ?? 0, next[2] ?? 0];
  }
  return best;
}
