export interface ChunkKey {
  cx: number;
  cz: number;
}

export interface ChunkGrid {
  size: number;
  cols: number;
  rows: number;
}

export interface StreamRule {
  radius: number;
  preload: number;
  keep: number;
  data?: number;
  parallel?: number;
}

export const keyOf = (c: ChunkKey): string => `${String(c.cx)}:${String(c.cz)}`;

export function parseKey(key: string): ChunkKey {
  const [cx = 0, cz = 0] = key.split(':').map(Number);
  return { cx, cz };
}

export const gridOf = (width: number, height: number, size: number): ChunkGrid => ({
  size,
  cols: Math.ceil(width / size),
  rows: Math.ceil(height / size),
});

export const inside = (g: ChunkGrid, c: ChunkKey): boolean => c.cx >= 0 && c.cz >= 0 && c.cx < g.cols && c.cz < g.rows;

export const chunkAt = (g: ChunkGrid, x: number, z: number): ChunkKey => ({
  cx: Math.min(g.cols - 1, Math.max(0, Math.floor(x / g.size))),
  cz: Math.min(g.rows - 1, Math.max(0, Math.floor(z / g.size))),
});

export function ring(g: ChunkGrid, center: ChunkKey, radius: number): ChunkKey[] {
  const out: ChunkKey[] = [];
  for (let dz = -radius; dz <= radius; dz++)
    for (let dx = -radius; dx <= radius; dx++) {
      const c = { cx: center.cx + dx, cz: center.cz + dz };
      if (inside(g, c)) out.push(c);
    }
  return out;
}

const distanceTo = (g: ChunkGrid, c: ChunkKey, x: number, z: number) => {
  const nx = Math.min((c.cx + 1) * g.size, Math.max(c.cx * g.size, x));
  const nz = Math.min((c.cz + 1) * g.size, Math.max(c.cz * g.size, z));
  return Math.hypot(nx - x, nz - z);
};

export function wanted(g: ChunkGrid, x: number, z: number, vx: number, vz: number, rule: StreamRule): ChunkKey[] {
  const keys = new Map(ring(g, chunkAt(g, x, z), rule.radius).map((c) => [keyOf(c), c]));
  const speed = Math.hypot(vx, vz);
  if (speed > 0 && rule.preload > 0) {
    const ax = x + (vx / speed) * rule.preload;
    const az = z + (vz / speed) * rule.preload;
    for (const c of ring(g, chunkAt(g, ax, az), rule.radius)) keys.set(keyOf(c), c);
  }
  return [...keys.values()].sort((a, b) => distanceTo(g, a, x, z) - distanceTo(g, b, x, z));
}

export function evict(lastUsed: ReadonlyMap<string, number>, keep: number, protect: ReadonlySet<string>): string[] {
  const spare = [...lastUsed].filter(([k]) => !protect.has(k)).sort((a, b) => a[1] - b[1]);
  const over = lastUsed.size - keep;
  return over > 0 ? spare.slice(0, over).map(([k]) => k) : [];
}
