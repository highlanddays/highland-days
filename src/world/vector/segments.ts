export interface SegmentGrid {
  size: number;
  x0: number;
  z0: number;
  cols: number;
  rows: number;
  cells: (number[] | undefined)[];
}

export function segmentGrid(count: number, ends: (j: number) => [number, number, number, number], size: number): SegmentGrid {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let j = 0; j < count; j++) {
    const [ax, az, bx, bz] = ends(j);
    x0 = Math.min(x0, ax, bx);
    z0 = Math.min(z0, az, bz);
    x1 = Math.max(x1, ax, bx);
    z1 = Math.max(z1, az, bz);
  }
  const cols = Math.max(1, Math.floor((x1 - x0) / size) + 1);
  const rows = Math.max(1, Math.floor((z1 - z0) / size) + 1);
  const cells: (number[] | undefined)[] = new Array<number[] | undefined>(cols * rows);
  const col = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / size)));
  const row = (z: number) => Math.min(rows - 1, Math.max(0, Math.floor((z - z0) / size)));
  for (let j = 0; j < count; j++) {
    const [ax, az, bx, bz] = ends(j);
    for (let r = row(Math.min(az, bz)); r <= row(Math.max(az, bz)); r++)
      for (let c = col(Math.min(ax, bx)); c <= col(Math.max(ax, bx)); c++) (cells[r * cols + c] ??= []).push(j);
  }
  return { size, x0, z0, cols, rows, cells };
}

export function nearestSegment(
  g: SegmentGrid,
  x: number,
  z: number,
  distance: (j: number) => number,
  limit = Infinity,
): { j: number; d: number } {
  const { size, x0, z0, cols, rows, cells } = g;
  const ci = Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / size)));
  const cj = Math.min(rows - 1, Math.max(0, Math.floor((z - z0) / size)));
  let best = Infinity;
  let at = -1;
  const visit = (c: number, r: number) => {
    for (const j of cells[r * cols + c] ?? []) {
      const d = distance(j);
      if (d < best || (d === best && j < at)) {
        best = d;
        at = j;
      }
    }
  };
  for (let ring = 0; ; ring++) {
    const [c0, c1, r0, r1] = [ci - ring, ci + ring, cj - ring, cj + ring];
    const [ca, cb, ra, rb] = [Math.max(0, c0), Math.min(cols - 1, c1), Math.max(0, r0), Math.min(rows - 1, r1)];
    for (let c = ca; c <= cb; c++) {
      if (r0 >= 0) visit(c, r0);
      if (r1 < rows && r1 !== r0) visit(c, r1);
    }
    for (let r = Math.max(ra, r0 + 1); r <= Math.min(rb, r1 - 1); r++) {
      if (c0 >= 0) visit(c0, r);
      if (c1 < cols && c1 !== c0) visit(c1, r);
    }
    const sides: number[] = [];
    if (c0 > 0) sides.push(x - (x0 + c0 * size));
    if (c1 < cols - 1) sides.push(x0 + (c1 + 1) * size - x);
    if (r0 > 0) sides.push(z - (z0 + r0 * size));
    if (r1 < rows - 1) sides.push(z0 + (r1 + 1) * size - z);
    const side = Math.min(...sides);
    if (sides.length === 0 || best < side || side >= limit) return { j: at, d: Math.min(best, limit) };
  }
}
