import { beyondSea, bodyBlocked, walkLevel, type AreaData, type Body } from './logic';

export interface Reach {
  step: number;
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  open: Uint8Array;
  seen: Uint8Array;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Pocket {
  x: number;
  y: number;
  size: number;
  level: number;
}

const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

function landBox(area: AreaData, step: number, within?: Box): Box {
  const w = within ?? { x0: 0, y0: 0, x1: area.width, y1: area.height };
  let [x0, y0, x1, y1] = [w.x1, w.y1, w.x0, w.y0];
  for (let y = Math.max(0, Math.floor(w.y0)); y < Math.min(area.height, w.y1); y++)
    for (let x = Math.max(0, Math.floor(w.x0)); x < Math.min(area.width, w.x1); x++) {
      if (beyondSea(area, x + 0.5, y + 0.5)) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + 1);
      y1 = Math.max(y1, y + 1);
    }
  if (x1 <= x0) return w;
  const snap = (v: number) => Math.floor(v / step) * step;
  return {
    x0: snap(Math.max(w.x0, x0 - 1)),
    y0: snap(Math.max(w.y0, y0 - 1)),
    x1: Math.min(w.x1, x1 + 1),
    y1: Math.min(w.y1, y1 + 1),
  };
}

export const reached = (r: Reach, x: number, y: number): boolean => {
  const i = Math.floor((x - r.x0) / r.step);
  const j = Math.floor((y - r.y0) / r.step);
  return i >= 0 && j >= 0 && i < r.cols && j < r.rows && r.seen[j * r.cols + i] === 1;
};

export function reachFrom(area: AreaData, start: { x: number; y: number }, body: Body, step: number, lift = 0, within?: Box): Reach {
  const { x0, y0, x1, y1 } = landBox(area, step, within);
  const cols = Math.floor((x1 - x0) / step);
  const rows = Math.floor((y1 - y0) / step);
  const at = (i: number) => [x0 + ((i % cols) + 0.5) * step, y0 + (Math.floor(i / cols) + 0.5) * step] as const;
  const open = new Uint8Array(cols * rows);
  for (let i = 0; i < open.length; i++) {
    const [x, y] = at(i);
    open[i] = bodyBlocked(area, x, y, walkLevel(area, x, y), body, lift) ? 0 : 1;
  }
  const seen = new Uint8Array(cols * rows);
  const first =
    Math.min(rows - 1, Math.max(0, Math.floor((start.y - y0) / step))) * cols +
    Math.min(cols - 1, Math.max(0, Math.floor((start.x - x0) / step)));
  if (open[first] !== 1) return { step, x0, y0, cols, rows, open, seen };
  seen[first] = 1;
  const queue = [first];
  for (const i of queue) {
    const [x, y] = at(i);
    const from = walkLevel(area, x, y);
    const ci = i % cols;
    const cj = Math.floor(i / cols);
    for (const [di, dj] of AROUND) {
      const ni = ci + di;
      const nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const n = nj * cols + ni;
      if (seen[n] === 1 || open[n] !== 1) continue;
      const [nx, ny] = at(n);
      if (bodyBlocked(area, nx, ny, from, body, lift)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return { step, x0, y0, cols, rows, open, seen };
}

export function pockets(area: AreaData, reach: Reach): Pocket[] {
  const { cols, rows, step, x0, y0, open, seen } = reach;
  const done = seen.slice();
  const out: Pocket[] = [];
  for (let s = 0; s < open.length; s++) {
    if (open[s] !== 1 || done[s] === 1) continue;
    done[s] = 1;
    const queue = [s];
    for (const i of queue) {
      const ci = i % cols;
      const cj = Math.floor(i / cols);
      for (const [di, dj] of AROUND) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const n = nj * cols + ni;
        if (open[n] !== 1 || done[n] === 1) continue;
        done[n] = 1;
        queue.push(n);
      }
    }
    const mid = queue[Math.floor(queue.length / 2)] ?? s;
    const x = x0 + ((mid % cols) + 0.5) * step;
    const y = y0 + (Math.floor(mid / cols) + 0.5) * step;
    out.push({ x, y, size: queue.length * step * step, level: walkLevel(area, x, y) });
  }
  return out.sort((a, b) => b.size - a.size);
}
