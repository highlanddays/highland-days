import { PAVING } from '../../src/config/world.ts';

export interface PaverCell {
  id: number;
  edge: number;
  dx: number;
  dy: number;
}

const ROOT3 = Math.sqrt(3);
const wrap = (v: number, p: number) => ((v % p) + p) % p;

export const hexGrid = (meters: number) => {
  const rows = Math.round(meters / PAVING.across);
  const pairs = Math.max(1, Math.round(meters / (PAVING.across * ROOT3)));
  return { rows, pairs, stretch: (pairs * PAVING.across * ROOT3) / meters };
};

export function hexCell(u: number, v: number, rows: number, pairs: number): PaverCell {
  const a = v * rows;
  const b = u * pairs * ROOT3;
  const half = ROOT3 / 2;
  let best = { d: Infinity, ca: 0, cb: 0, id: 0 };
  const j0 = Math.floor(b / ROOT3);
  const i0 = Math.floor(a);
  for (let j = j0 - 1; j <= j0 + 1; j++)
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (const odd of [0, 1]) {
        const ca = i + 0.5 + odd * 0.5;
        const cb = j * ROOT3 + odd * half;
        const d = Math.hypot(a - ca, b - cb);
        if (d < best.d) best = { d, ca, cb, id: (wrap(j, pairs) * rows + wrap(i + odd, rows)) * 2 + odd };
      }
  const da = Math.abs(a - best.ca);
  const db = Math.abs(b - best.cb);
  return { id: best.id, edge: 0.5 - Math.max(da, da / 2 + db * half), dx: b - best.cb, dy: a - best.ca };
}

export const hexPaver = (u: number, v: number, meters: number): PaverCell => {
  const { rows, pairs } = hexGrid(meters);
  return hexCell(u, v, rows, pairs);
};
