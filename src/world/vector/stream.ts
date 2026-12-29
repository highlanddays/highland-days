import { fromBase64, toBase64 } from './codec';
import { CHUNK_BUNDLE, FAR_VIEW } from '../../config/world';
import { gridChunks, type BakedArea, type PlacedObject, type PlacedRect, type StreamChunk, type StreamIndex } from './schema';

export const GRID_KEYS = ['terrain', 'levels', 'farmable', 'ledges', 'flow', 'sea'] as const;
export type GridKey = (typeof GRID_KEYS)[number];
type Grid = Record<GridKey, string>;
type Bytes = Record<GridKey, Uint8Array>;

interface Plane {
  w: number;
  h: number;
  size: number;
  bytes: number;
}

interface Span {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

type Dims = Pick<BakedArea, 'width' | 'height' | 'cell' | 'chunk'>;

export function planes(b: Dims): Record<GridKey, Plane> {
  const tile = { w: b.width, h: b.height, size: 1, bytes: 1 };
  return {
    terrain: tile,
    levels: { ...tile, bytes: 2 },
    farmable: tile,
    sea: tile,
    flow: { ...tile, bytes: 2 },
    ledges: { w: Math.round(b.width / b.cell), h: Math.round(b.height / b.cell), size: b.cell, bytes: 1 },
  };
}

export function spanOf(plane: Plane, chunk: number, cx: number, cz: number): Span {
  const per = Math.round(chunk / plane.size);
  const x0 = cx * per;
  const y0 = cz * per;
  return { x0, y0, w: Math.max(0, Math.min(per, plane.w - x0)), h: Math.max(0, Math.min(per, plane.h - y0)) };
}

function cut(src: Uint8Array, p: Plane, s: Span): Uint8Array {
  const row = s.w * p.bytes;
  const out = new Uint8Array(row * s.h);
  for (let j = 0; j < s.h; j++) {
    const from = ((s.y0 + j) * p.w + s.x0) * p.bytes;
    out.set(src.subarray(from, from + row), j * row);
  }
  return out;
}

export function paste(dst: Uint8Array, p: Plane, s: Span, part: Uint8Array): void {
  const row = s.w * p.bytes;
  for (let j = 0; j < s.h; j++) dst.set(part.subarray(j * row, (j + 1) * row), ((s.y0 + j) * p.w + s.x0) * p.bytes);
}

const mapGrid = <A, B>(g: Record<GridKey, A>, f: (v: A, k: GridKey) => B): Record<GridKey, B> => ({
  terrain: f(g.terrain, 'terrain'),
  levels: f(g.levels, 'levels'),
  farmable: f(g.farmable, 'farmable'),
  ledges: f(g.ledges, 'ledges'),
  flow: f(g.flow, 'flow'),
  sea: f(g.sea, 'sea'),
});

export const bundleOf = (cx: number, cz: number): { bx: number; bz: number } => ({
  bx: Math.floor(cx / CHUNK_BUNDLE.side),
  bz: Math.floor(cz / CHUNK_BUNDLE.side),
});

export const bundleFile = (id: string, bx: number, bz: number): string => `${id}/pack-${String(bx)}-${String(bz)}.bin`;

export const farFile = (id: string, rx: number, rz: number): string => `${id}/far-${String(rx)}-${String(rz)}.bin`;

const LANDMARKS = new Set<string>([...FAR_VIEW.shapes.houses, ...Object.keys(FAR_VIEW.shapes.trees)]);

export const isLandmark = (o: PlacedObject): boolean => o.kind === 'prop' && LANDMARKS.has(String(o.props.model));

export const indexFile = (index: StreamIndex): Omit<StreamIndex, 'chunks'> & { chunks?: StreamIndex['chunks'] } => {
  const full = gridChunks(index.width, index.height, index.chunk);
  const same =
    full.length === index.chunks.length &&
    full.every((c, i) => {
      const o = index.chunks[i];
      return o?.cx === c.cx && o.cz === c.cz;
    });
  return same ? { ...index, chunks: undefined } : index;
};

export function splitBaked(b: BakedArea): { index: StreamIndex; chunks: StreamChunk[] } {
  const p = planes(b);
  const full: Bytes = mapGrid(b.grid, (v) => fromBase64(v));
  const keyOf = (cx: number, cz: number) => `${String(cx)}:${String(cz)}`;
  const homes = new Map(b.chunks.map((c) => [keyOf(c.cx, c.cz), { objects: [] as PlacedObject[], collisions: [] as PlacedRect[] }]));
  const home = (r: { x: number; y: number; w: number; h: number }) =>
    homes.get(keyOf(Math.floor((r.x + r.w / 2) / b.chunk), Math.floor((r.y + r.h / 2) / b.chunk)));
  const objects: PlacedObject[] = [];
  const collisions: PlacedRect[] = [];
  for (const o of b.objects) {
    const h = o.kind === 'prop' ? home(o) : undefined;
    (h ? h.objects : objects).push(o);
  }
  for (const r of b.collisions) {
    const h = home(r);
    (h ? h.collisions : collisions).push(r);
  }
  const chunks = b.chunks.map((c): StreamChunk => ({
    ...c,
    grid: mapGrid(full, (v, k) => toBase64(cut(v, p[k], spanOf(p[k], b.chunk, c.cx, c.cz)))),
    objects: homes.get(keyOf(c.cx, c.cz))?.objects ?? [],
    collisions: homes.get(keyOf(c.cx, c.cz))?.collisions ?? [],
  }));
  const props = b.objects.filter((o) => o.kind === 'prop');
  const index: StreamIndex = {
    version: 2,
    id: b.id,
    width: b.width,
    height: b.height,
    cell: b.cell,
    chunk: b.chunk,
    layers: b.layers,
    settings: b.settings,
    chunks: b.chunks.map(({ cx, cz }) => ({ cx, cz })),
    collisions,
    objects,
    models: [...new Set(props.map((o) => String(o.props.model)))].sort(),
  };
  return { index, chunks };
}

export function emptyGrid(index: Dims, fill: Partial<Record<GridKey, number>> = {}, skip: readonly GridKey[] = []): Bytes {
  const p = planes(index);
  return mapGrid(p, (q, k) => (skip.includes(k) ? new Uint8Array(0) : new Uint8Array(q.w * q.h * q.bytes).fill(fill[k] ?? 0)));
}

export function pasteChunk(grid: Bytes, index: Dims, c: StreamChunk): void {
  const p = planes(index);
  for (const k of GRID_KEYS) paste(grid[k], p[k], spanOf(p[k], index.chunk, c.cx, c.cz), fromBase64(c.grid[k]));
}

export function joinBaked(
  index: StreamIndex,
  chunks: readonly StreamChunk[],
  fill: Partial<Record<GridKey, number>> = {},
  skip: readonly GridKey[] = [],
): BakedArea {
  const grid = emptyGrid(index, fill, skip);
  for (const c of chunks) pasteChunk(grid, index, c);
  return {
    version: 1,
    id: index.id,
    width: index.width,
    height: index.height,
    cell: index.cell,
    chunk: index.chunk,
    layers: index.layers,
    settings: index.settings,
    grid: mapGrid(grid, (v): string => toBase64(v)) satisfies Grid,
    chunks: chunks.map((c) => ({ cx: c.cx, cz: c.cz, cols: c.cols, rows: c.rows, heights: c.heights, splat: c.splat })),
    collisions: [...index.collisions, ...chunks.flatMap((c) => c.collisions ?? [])],
    objects: [...index.objects, ...chunks.flatMap((c) => c.objects ?? [])],
  };
}
