import { WORLD_VECTOR } from '../../config/world';
import type { Heightfield } from '../map/height';
import { forgetGround, type AreaData, type MapObject } from '../map/logic';
import { fromBase64 } from './codec';
import { bakedAreaSchema, streamChunkSchema, streamIndexSchema, type StreamIndex } from './schema';
import { joinBaked, paste, planes, spanOf } from './stream';

export interface LoadedArea {
  area: AreaData;
  ledges: Uint8Array;
  flow: Float32Array;
  field: Heightfield;
  splat: Uint8Array;
  sea: Uint8Array;
}

export function loadBaked(input: unknown): { loaded: LoadedArea | null; issues: string[] } {
  const parsed = bakedAreaSchema.safeParse(input);
  if (!parsed.success) return { loaded: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const b = parsed.data;
  const cols = Math.round(b.width / b.cell);
  const rows = Math.round(b.height / b.cell);
  const per = Math.round(b.chunk / b.cell);
  const data = new Float32Array((cols + 1) * (rows + 1));
  const splat = new Uint8Array(data.length * 3);
  for (const c of b.chunks) {
    const h = new Float32Array(fromBase64(c.heights).slice().buffer);
    const s = fromBase64(c.splat);
    for (let j = 0; j <= c.rows; j++)
      for (let i = 0; i <= c.cols; i++) {
        const dst = (c.cz * per + j) * (cols + 1) + c.cx * per + i;
        const src = j * (c.cols + 1) + i;
        data[dst] = h[src] ?? 0;
        splat.set(s.subarray(src * 3, src * 3 + 3), dst * 3);
      }
  }
  const terrain = Array.from(fromBase64(b.grid.terrain), (k) => b.layers[k] ?? 'grass');
  const heights = Array.from(new Int8Array(fromBase64(b.grid.levels).buffer));
  const farmable = Array.from(fromBase64(b.grid.farmable), (v) => v === 1);
  const ledges = fromBase64(b.grid.ledges);
  const flow = Float32Array.from(new Int8Array(fromBase64(b.grid.flow).buffer), (v) => v / WORLD_VECTOR.river.flowScale);
  const sea = fromBase64(b.grid.sea);
  const issues: string[] = [];
  if (terrain.length !== b.width * b.height) issues.push(`grid logika harus ${String(b.width * b.height)} petak`);
  if (ledges.length !== cols * rows) issues.push(`pita tebing harus ${String(cols * rows)} sel`);
  if (sea.length !== b.width * b.height) issues.push(`laut harus ${String(b.width * b.height)} petak`);
  if (flow.length !== b.width * b.height * 2) issues.push(`arus air harus ${String(b.width * b.height)} petak × 2`);
  const objects = b.objects as MapObject[];
  const spawns: AreaData['spawns'] = {};
  for (const o of objects.filter((x) => x.kind === 'spawn')) spawns[String(o.props.id)] = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
  const area: AreaData = {
    id: b.id,
    width: b.width,
    height: b.height,
    terrain,
    heights,
    farmable,
    collisions: b.collisions,
    objects,
    spawns,
    settings: b.settings,
    tileset: { image: '', columns: 1, rows: 1, terrainTiles: {} },
  };
  return { loaded: issues.length === 0 ? { area, ledges, flow, sea, field: { cols, rows, cell: b.cell, data }, splat } : null, issues };
}

export function readBaked(input: unknown): { area: AreaData | null; issues: string[] } {
  const { loaded, issues } = loadBaked(input);
  return {
    area: loaded
      ? { ...loaded.area, field: loaded.field, splat: loaded.splat, ledges: loaded.ledges, flow: loaded.flow, sea: loaded.sea }
      : null,
    issues,
  };
}

export interface StreamedArea {
  area: AreaData;
  index: StreamIndex;
  loaded: Set<string>;
}

export function openStream(input: unknown): { stream: StreamedArea | null; issues: string[] } {
  const parsed = streamIndexSchema.safeParse(input);
  if (!parsed.success) return { stream: null, issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const index = parsed.data;
  const grass = Math.max(0, index.layers.indexOf('grass'));
  const { area, issues } = readBaked(joinBaked(index, [], { terrain: grass }));
  return { stream: area ? { area, index, loaded: new Set() } : null, issues };
}

export function applyChunk(stream: StreamedArea, input: unknown): string {
  const c = streamChunkSchema.parse(input);
  const { area, index } = stream;
  const p = planes(index);
  const span = (k: keyof typeof p) => spanOf(p[k], index.chunk, c.cx, c.cz);
  const t = span('terrain');
  const terrain = fromBase64(c.grid.terrain);
  const levels = new Int8Array(fromBase64(c.grid.levels).buffer);
  const farm = fromBase64(c.grid.farmable);
  const flow = new Int8Array(fromBase64(c.grid.flow).buffer);
  for (let j = 0; j < t.h; j++)
    for (let i = 0; i < t.w; i++) {
      const src = j * t.w + i;
      const dst = (t.y0 + j) * index.width + t.x0 + i;
      area.terrain[dst] = index.layers[terrain[src] ?? 0] ?? 'grass';
      area.heights[dst] = levels[src] ?? 0;
      area.farmable[dst] = farm[src] === 1;
      if (area.flow) {
        area.flow[dst * 2] = (flow[src * 2] ?? 0) / WORLD_VECTOR.river.flowScale;
        area.flow[dst * 2 + 1] = (flow[src * 2 + 1] ?? 0) / WORLD_VECTOR.river.flowScale;
      }
    }
  if (area.ledges) paste(area.ledges, p.ledges, span('ledges'), fromBase64(c.grid.ledges));
  if (area.sea) paste(area.sea, p.sea, t, fromBase64(c.grid.sea));
  const field = area.field;
  if (field && area.splat) {
    const per = Math.round(index.chunk / index.cell);
    const h = new Float32Array(fromBase64(c.heights).slice().buffer);
    const s = fromBase64(c.splat);
    for (let j = 0; j <= c.rows; j++)
      for (let i = 0; i <= c.cols; i++) {
        const dst = (c.cz * per + j) * (field.cols + 1) + c.cx * per + i;
        const src = j * (c.cols + 1) + i;
        field.data[dst] = h[src] ?? 0;
        area.splat.set(s.subarray(src * 3, src * 3 + 3), dst * 3);
      }
  }
  forgetGround(area);
  const key = `${String(c.cx)}:${String(c.cz)}`;
  stream.loaded.add(key);
  return key;
}
