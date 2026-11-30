import { bodyBlocked, walkLevel, type AreaData, type Body } from './logic';

export interface Reach {
  step: number;
  cols: number;
  rows: number;
  open: Uint8Array;
  seen: Uint8Array;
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

export function reachFrom(area: AreaData, start: { x: number; y: number }, body: Body, step: number, lift = 0): Reach {
  const cols = Math.floor(area.width / step);
  const rows = Math.floor(area.height / step);
  const at = (i: number) => [((i % cols) + 0.5) * step, (Math.floor(i / cols) + 0.5) * step] as const;
  const open = new Uint8Array(cols * rows);
  for (let i = 0; i < open.length; i++) {
    const [x, y] = at(i);
    open[i] = bodyBlocked(area, x, y, walkLevel(area, x, y), body, lift) ? 0 : 1;
  }
  const seen = new Uint8Array(cols * rows);
  const first = Math.min(rows - 1, Math.floor(start.y / step)) * cols + Math.min(cols - 1, Math.floor(start.x / step));
  if (open[first] !== 1) return { step, cols, rows, open, seen };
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
  return { step, cols, rows, open, seen };
}

export function pockets(area: AreaData, reach: Reach): Pocket[] {
  const { cols, rows, step, open, seen } = reach;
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
    const x = ((mid % cols) + 0.5) * step;
    const y = (Math.floor(mid / cols) + 0.5) * step;
    out.push({ x, y, size: queue.length * step * step, level: walkLevel(area, x, y) });
  }
  return out.sort((a, b) => b.size - a.size);
}
