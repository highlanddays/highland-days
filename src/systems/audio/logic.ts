import { AUDIO, type AudioSettings, type ChannelSetting } from '../../config/audio';
import type { Channel, Mood, Surface } from './schema';
import { terrainSize, wetTile, type TerrainTiles } from '../../world/map/tiles';

type Key = keyof AudioSettings;
const KEYS: readonly Key[] = ['master', 'music', 'sfx', 'ambience'];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function readChannel(value: unknown, fallback: ChannelSetting): ChannelSetting {
  if (typeof value !== 'object' || value === null) return { ...fallback };
  const { on, volume } = value as Record<string, unknown>;
  return {
    on: typeof on === 'boolean' ? on : fallback.on,
    volume: typeof volume === 'number' && Number.isFinite(volume) ? clamp01(volume) : fallback.volume,
  };
}

export function defaultAudio(): AudioSettings {
  return {
    master: { ...AUDIO.defaults.master },
    music: { ...AUDIO.defaults.music },
    sfx: { ...AUDIO.defaults.sfx },
    ambience: { ...AUDIO.defaults.ambience },
  };
}

export function parseAudio(raw: string | null): AudioSettings {
  const base = defaultAudio();
  if (raw === null) return base;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return base;
    const record = data as Record<string, unknown>;
    return Object.fromEntries(KEYS.map((k) => [k, readChannel(record[k], base[k])])) as AudioSettings;
  } catch {
    return base;
  }
}

export function moodAt(hour: number): Exclude<Mood, 'title'> {
  const h = ((hour % 24) + 24) % 24;
  const { morning, evening, night } = AUDIO.music;
  if (h >= morning && h < evening) return 'day';
  if (h >= evening && h < night) return 'evening';
  return 'night';
}

export function nextTrack(list: readonly string[], current: string | null, roll: number): string | null {
  if (list.length === 0) return null;
  const others = list.length > 1 ? list.filter((id) => id !== current) : list;
  return others[Math.min(others.length - 1, Math.floor(clamp01(roll) * others.length))] ?? null;
}

export const serializeAudio = (settings: AudioSettings): string => JSON.stringify(settings);

export const levelOf = (c: ChannelSetting): number => (c.on ? c.volume : 0);

export const channelGain = (settings: AudioSettings, channel: Channel): number => levelOf(settings.master) * levelOf(settings[channel]);

export function surfaceOf(
  terrain: string | undefined,
  map: Readonly<Record<string, Surface>>,
  ctx: { bridge: boolean; wading: boolean },
): Surface {
  if (ctx.bridge) return 'wood';
  if (ctx.wading) return 'water';
  return (terrain !== undefined ? map[terrain] : undefined) ?? 'grass';
}

export interface StepClock {
  left: number;
}

export function stepClock(clock: StepClock, dt: number, speed: number, running: boolean): { clock: StepClock; step: boolean } {
  if (speed < AUDIO.step.minSpeed) return { clock: { left: 0 }, step: false };
  const left = clock.left - dt;
  if (left > 0) return { clock: { left }, step: false };
  return { clock: { left: left + (running ? AUDIO.step.run : AUDIO.step.walk) }, step: true };
}

export function pickVariant(count: number, last: number, roll: number): number {
  if (count <= 1) return 0;
  const i = Math.min(count - 2, Math.floor(clamp01(roll) * (count - 1)));
  return i >= last ? i + 1 : i;
}

export function proximity(distance: number, near: number, far: number): number {
  if (distance <= near) return 1;
  if (distance >= far) return 0;
  const t = (far - distance) / (far - near);
  return t * t;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function distanceToBox(x: number, y: number, b: Box): number {
  const dx = Math.max(b.x - x, 0, x - (b.x + b.w));
  const dy = Math.max(b.y - y, 0, y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

export function nearest(x: number, y: number, boxes: readonly Box[]): number {
  let best = Infinity;
  for (const b of boxes) best = Math.min(best, distanceToBox(x, y, b));
  return best;
}

export class BoxIndex {
  readonly size: number;
  private readonly cell: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Box[][];

  constructor(boxes: readonly Box[], cell: number) {
    this.size = boxes.length;
    this.cell = cell;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const b of boxes) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    this.x0 = boxes.length > 0 ? x0 : 0;
    this.y0 = boxes.length > 0 ? y0 : 0;
    this.cols = boxes.length > 0 ? Math.max(1, Math.ceil((x1 - x0) / cell)) : 1;
    this.rows = boxes.length > 0 ? Math.max(1, Math.ceil((y1 - y0) / cell)) : 1;
    this.cells = Array.from({ length: this.cols * this.rows }, (): Box[] => []);
    for (const b of boxes) {
      const i0 = this.col(b.x);
      const i1 = this.col(b.x + b.w);
      const j0 = this.row(b.y);
      const j1 = this.row(b.y + b.h);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.cells[j * this.cols + i]?.push(b);
    }
  }

  private col(x: number): number {
    return Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)));
  }

  private row(y: number): number {
    return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.y0) / this.cell)));
  }

  nearest(x: number, y: number): number {
    if (this.size === 0) return Infinity;
    const ci = this.col(x);
    const cj = this.row(y);
    let best = Infinity;
    const reach = Math.max(this.cols, this.rows);
    for (let r = 0; r <= reach; r++) {
      for (let j = cj - r; j <= cj + r; j++) {
        if (j < 0 || j >= this.rows) continue;
        const edge = j === cj - r || j === cj + r;
        for (let i = ci - r; i <= ci + r; i += edge ? 1 : 2 * r) {
          if (i >= 0 && i < this.cols) for (const b of this.cells[j * this.cols + i] ?? []) best = Math.min(best, distanceToBox(x, y, b));
          if (r === 0) break;
        }
      }
      if (best <= r * this.cell) break;
    }
    return best;
  }
}

export function waterBoxes(area: { width: number; terrain: TerrainTiles }): Box[] {
  const boxes: Box[] = [];
  for (let i = 0; i < terrainSize(area.terrain); i++)
    if (wetTile(area.terrain, i)) boxes.push({ x: i % area.width, y: Math.floor(i / area.width), w: 1, h: 1 });
  return boxes;
}

export interface WaterBodies {
  flowing: Box[];
  still: Box[];
}

export function waterBodies(
  area: { width: number; height: number; terrain: TerrainTiles },
  falls: readonly Box[],
  reach = 1.5,
): WaterBodies {
  const { width, height, terrain } = area;
  const seen = new Uint8Array(terrainSize(terrain));
  const out: WaterBodies = { flowing: [], still: [] };
  for (let start = 0; start < seen.length; start++) {
    if (!wetTile(terrain, start) || seen[start]) continue;
    const tiles: Box[] = [];
    const queue = [start];
    seen[start] = 1;
    let open = false;
    while (queue.length > 0) {
      const i = queue.pop() ?? 0;
      const x = i % width;
      const y = Math.floor(i / width);
      const tile = { x, y, w: 1, h: 1 };
      tiles.push(tile);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) open = true;
      if (!open && falls.some((f) => distanceToBox(x + 0.5, y + 0.5, f) <= reach)) open = true;
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (!seen[n] && wetTile(terrain, n)) {
          seen[n] = 1;
          queue.push(n);
        }
      }
    }
    const into = open ? out.flowing : out.still;
    for (const t of tiles) into.push(t);
  }
  return out;
}

export interface RegionWater {
  flowing: Box[];
  still: Box[];
  sea: Box[];
}

export function regionWater(
  area: { width: number; height: number; terrain: TerrainTiles; flow?: Int8Array; sea?: Uint8Array },
  region: { x0: number; y0: number; x1: number; y1: number },
): RegionWater {
  const out: RegionWater = { flowing: [], still: [], sea: [] };
  const lists = [null, out.flowing, out.still, out.sea] as const;
  const kind = (i: number): number => {
    if (!wetTile(area.terrain, i)) return 0;
    if ((area.sea?.[i] ?? 0) > 0) return 3;
    return Math.hypot(area.flow?.[i * 2] ?? 0, area.flow?.[i * 2 + 1] ?? 0) > 1e-6 ? 1 : 2;
  };
  const x0 = Math.max(0, region.x0);
  const x1 = Math.min(area.width, region.x1);
  for (let y = Math.max(0, region.y0); y < Math.min(area.height, region.y1); y++) {
    let start = x0;
    let run = 0;
    for (let x = x0; x <= x1; x++) {
      const k = x < x1 ? kind(y * area.width + x) : 0;
      if (k === run) continue;
      if (run > 0) lists[run]?.push({ x: start, y, w: x - start, h: 1 });
      start = x;
      run = k;
    }
  }
  return out;
}

export function splitSea(boxes: readonly Box[], isSea: (x: number, y: number) => boolean): { sea: Box[]; rest: Box[] } {
  const out: { sea: Box[]; rest: Box[] } = { sea: [], rest: [] };
  for (const b of boxes) (isSea(b.x + b.w / 2, b.y + b.h / 2) ? out.sea : out.rest).push(b);
  return out;
}

export function rateFor(range: readonly [number, number] | undefined, roll: number): number {
  if (!range) return 1;
  return range[0] + (range[1] - range[0]) * clamp01(roll);
}
