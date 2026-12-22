import { CART, FLOWERS, FURNITURE, PROP_ASSETS, type PropModel } from '../../config/world';

export const pickIndex = (count: number, seed: number): number => (count <= 0 ? 0 : Math.min(count - 1, Math.floor(seed * count)));

export const varied = (seed: number, amount: number): number => 1 + amount * (2 * ((seed * 7.31) % 1) - 1);

export const fitScale = (size: number, target: number): number => (size > 0 ? target / size : 1);

export function fenceLayout(length: number, segment: number): { count: number; stretch: number; offsets: number[] } {
  const count = Math.max(1, Math.round(length / Math.max(segment, 0.01)));
  const step = length / count;
  return { count, stretch: step / segment, offsets: Array.from({ length: count }, (_, i) => -length / 2 + (i + 0.5) * step) };
}

export const assetFile = (ref: string): string => ref.split('#')[0] ?? ref;

export const assetNode = (ref: string): string | undefined => ref.split('#')[1];

export const lodNodes = (node: string, has: (name: string) => boolean): string[] => {
  const names: string[] = [];
  for (let level = 1; has(`${node}_lod${String(level)}`); level++) names.push(`${node}_lod${String(level)}`);
  return names;
};

export const assetsFor = (models: Iterable<unknown>): string[] => {
  const files = new Set<string>();
  for (const model of models) {
    if (typeof model !== 'string') continue;
    if (Object.hasOwn(PROP_ASSETS, model))
      for (const file of (PROP_ASSETS as Partial<Record<PropModel, readonly string[]>>)[model as PropModel] ?? [])
        files.add(assetFile(file));
    if (Object.hasOwn(FURNITURE, model)) for (const part of FURNITURE[model as keyof typeof FURNITURE].parts) files.add(part.file);
  }
  return [...files].sort();
};

export function projectUVs(position: ArrayLike<number>, normal: ArrayLike<number>, density: number): Float32Array {
  const count = Math.floor(position.length / 3);
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [position[i * 3] ?? 0, position[i * 3 + 1] ?? 0, position[i * 3 + 2] ?? 0];
    const [nx, ny, nz] = [Math.abs(normal[i * 3] ?? 0), Math.abs(normal[i * 3 + 1] ?? 0), Math.abs(normal[i * 3 + 2] ?? 0)];
    const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y];
    uv[i * 2] = u * density;
    uv[i * 2 + 1] = v * density;
  }
  return uv;
}

export function fencePosts(length: number, span: number): number[] {
  const { count } = fenceLayout(length, span);
  const step = length / count;
  return Array.from({ length: count + 1 }, (_, i) => -length / 2 + i * step);
}

export function wirePoints(length: number, height: number, sag: number, segments: number): [number, number][] {
  const n = Math.max(1, Math.round(segments));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [-length / 2 + t * length, height - sag * 4 * t * (1 - t)];
  });
}

export const flowerCell = (index: number, grid: number = FLOWERS.atlas.grid): [number, number] => [
  (index % grid) / grid,
  Math.floor(index / grid) / grid,
];

const rgbOf = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function nearestFlowerCell(hex: string): number {
  const target = rgbOf(hex);
  const heads: [string, number][] = [
    ...Object.values(FLOWERS.colors).map((c, i): [string, number] => [c, i]),
    ...Object.values(FLOWERS.extra).map((e): [string, number] => [e.color, e.cell]),
  ];
  let best = 0;
  let gap = Infinity;
  for (const [color, cell] of heads) {
    const c = rgbOf(color);
    const d = (c[0] - target[0]) ** 2 + (c[1] - target[1]) ** 2 + (c[2] - target[2]) ** 2;
    if (d < gap) {
      gap = d;
      best = cell;
    }
  }
  return best;
}

export interface FacadeParts {
  doorHalf: number;
  windowHalf: number;
  shutterHalf: number;
  meter: { offset: number; half: number };
  gap: number;
  edge: number;
}

export function frontWindowXs(
  width: number,
  slots: number,
  doorX: number,
  parts: FacadeParts,
  opts: { shutters: boolean; meter: boolean; door: boolean },
): number[] {
  const n = Math.max(0, Math.floor(slots));
  const usable = width - 1.2;
  const half = opts.shutters ? parts.shutterHalf : parts.windowHalf;
  const edge = width / 2 - parts.edge;
  const left = doorX - parts.doorHalf - parts.gap - half;
  const right = doorX + (opts.meter ? parts.meter.offset + parts.meter.half : parts.doorHalf) + parts.gap + half;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let x = -usable / 2 + (usable * (i + 0.5)) / n;
    if (opts.door && x > left && x < right) x = x - left <= right - x ? left : right;
    if (Math.abs(x) + half > edge + 1e-9) continue;
    if (out.some((o) => Math.abs(o - x) < 2 * half + parts.gap - 1e-9)) continue;
    out.push(x);
  }
  return out;
}

export const menuFontSize = (widthPerPx: number, along: number, across: number, fill: number, room: number): number =>
  widthPerPx > 0 ? Math.min(across * fill, (along * room) / widthPerPx) : across * fill;

export type CartPart = 'body' | 'detail';

export const cartShown = (part: CartPart, tier: string, distance: number): boolean => {
  const reach = (CART.reach as Readonly<Record<string, number>>)[tier] ?? Infinity;
  return distance <= reach && (part === 'body' || (CART.detail.tiers as readonly string[]).includes(tier));
};

export interface Bob {
  lift: number;
  roll: number;
  pitch: number;
  speed: number;
}

export function bobAt(time: number, phase: number, bob: Bob): { y: number; roll: number; pitch: number } {
  const t = time * bob.speed + phase * Math.PI * 2;
  return { y: bob.lift * Math.sin(t), roll: bob.roll * Math.sin(t * 0.83 + 1.3), pitch: bob.pitch * Math.sin(t * 1.21 + 0.4) };
}
