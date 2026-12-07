import { blank, type Rgba } from '../lib/image.ts';
import { bleed } from '../models/foliage/cluster.ts';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type Recolor = { kind: 'keep' } | { kind: 'hue'; hue: number; lift?: number } | { kind: 'white' };

export interface Strip {
  from: [number, number];
  to: [number, number];
  width: number;
  dark?: number;
}

export interface AtlasEntry {
  source: string;
  rect: Rect;
  strip?: Strip;
  cell: number;
  turn?: number;
  fit?: 'contain' | 'fill';
  recolor?: Recolor;
  disc?: { notch: number };
  gain?: number;
}

export interface AtlasRules {
  size: number;
  grid: number;
  pad: number;
}

export const DARK = 40;
export const HOLE = 24;

const at = (image: Rgba, x: number, y: number) => (y * image.width + x) * 4;
const brightness = (image: Rgba, x: number, y: number) => {
  const i = at(image, x, y);
  return Math.max(image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0);
};

export function keyMask(image: Rgba, rect: Rect, dark: number = DARK): Uint8Array {
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  const background = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const k = y * w + x;
    if (background[k] || brightness(image, rect.x0 + x, rect.y0 + y) >= dark) return;
    background[k] = 1;
    stack.push(k);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length > 0) {
    const k = stack.pop() ?? 0;
    const x = k % w;
    const y = Math.floor(k / w);
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (background[k] || brightness(image, rect.x0 + x, rect.y0 + y) < HOLE) continue;
      const near = (ok: boolean, n: number) => ok && background[n] === 1;
      const edge = near(x > 0, k - 1) || near(x < w - 1, k + 1) || near(y > 0, k - w) || near(y < h - 1, k + w);
      mask[k] = edge ? 0 : 1;
    }
  return largest(mask, w);
}

export function largest(mask: Uint8Array, w: number): Uint8Array {
  const label = new Int32Array(mask.length).fill(-1);
  const sizes: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [start];
    label[start] = id;
    while (stack.length > 0) {
      const k = stack.pop() ?? 0;
      size++;
      const x = k % w;
      for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
        if (n >= 0 && n < mask.length && mask[n] && label[n] === -1) {
          label[n] = id;
          stack.push(n);
        }
    }
    sizes.push(size);
  }
  const best = sizes.indexOf(Math.max(0, ...sizes));
  return mask.map((m, k) => (m && label[k] === best ? 1 : 0));
}

export function discMask(w: number, h: number, notch: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w - 0.5;
      const dy = (y + 0.5) / h - 0.5;
      const inside = Math.hypot(dx, dy) <= 0.5;
      const cut = Math.abs(Math.atan2(dx, -dy)) < notch / 2;
      mask[y * w + x] = inside && !cut ? 1 : 0;
    }
  return mask;
}

export function maskBounds(mask: Uint8Array, w: number): Rect {
  const h = mask.length / w;
  const box = { x0: w, y0: h, x1: 0, y1: 0 };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x + 1);
      box.y1 = Math.max(box.y1, y + 1);
    }
  return box;
}

export function hsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function rgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

export function dominantHue(image: Rgba, rect: Rect, mask: Uint8Array): number {
  const w = rect.x1 - rect.x0;
  let sx = 0;
  let sy = 0;
  mask.forEach((m, k) => {
    if (!m) return;
    const i = at(image, rect.x0 + (k % w), rect.y0 + Math.floor(k / w));
    const [h, s] = hsl((image.data[i] ?? 0) / 255, (image.data[i + 1] ?? 0) / 255, (image.data[i + 2] ?? 0) / 255);
    sx += Math.cos((h * Math.PI) / 180) * s;
    sy += Math.sin((h * Math.PI) / 180) * s;
  });
  return ((Math.atan2(sy, sx) * 180) / Math.PI + 360) % 360;
}

export function recolorPixel(r: number, g: number, b: number, rule: Recolor, dominant: number, span = 50): [number, number, number] {
  if (rule.kind === 'keep') return [r, g, b];
  const [h, s, l] = hsl(r, g, b);
  if (s < 0.2 || hueGap(h, dominant) > span) return [r, g, b];
  if (rule.kind === 'hue') {
    const lift = rule.lift ?? 0;
    return rgb((rule.hue + 360) % 360, s * (1 - lift * 0.5), l + (1 - l) * lift);
  }
  const white = Math.min(1, 0.55 + l * 0.6);
  return [white, white * 0.985, white * 0.96];
}

function stampStrip(atlas: Rgba, image: Rgba, strip: Strip, ox: number, oy: number, cell: number, inner: number, gain: number): void {
  const [ax, ay] = strip.from;
  const [bx, by] = strip.to;
  const length = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / length;
  const ny = (bx - ax) / length;
  const margin = Math.round((cell - inner) / 2);
  const span = cell - margin * 2;
  for (let y = oy + margin; y < oy + cell - margin; y++)
    for (let x = ox + margin; x < ox + cell - margin; x++) {
      const t = 1 - (y + 0.5 - oy - margin) / span;
      const s = ((x + 0.5 - ox - margin) / span - 0.5) * strip.width;
      const sx = Math.round(ax + (bx - ax) * t + nx * s);
      const sy = Math.round(ay + (by - ay) * t + ny * s);
      if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height || brightness(image, sx, sy) < (strip.dark ?? DARK)) continue;
      const i = at(image, sx, sy);
      const out = (c: number | undefined) => Math.min(255, Math.round((c ?? 0) * gain));
      atlas.data.set([out(image.data[i]), out(image.data[i + 1]), out(image.data[i + 2]), 255], at(atlas, x, y));
    }
}

export function stamp(atlas: Rgba, image: Rgba, entry: AtlasEntry, rules: AtlasRules): void {
  const { rect } = entry;
  const cellSize = rules.size / rules.grid;
  if (entry.strip) {
    stampStrip(
      atlas,
      image,
      entry.strip,
      (entry.cell % rules.grid) * cellSize,
      Math.floor(entry.cell / rules.grid) * cellSize,
      cellSize,
      cellSize * (1 - rules.pad * 2),
      entry.gain ?? 1,
    );
    return;
  }
  const w = rect.x1 - rect.x0;
  const mask = entry.disc ? discMask(w, rect.y1 - rect.y0, entry.disc.notch) : keyMask(image, rect);
  const box = maskBounds(mask, w);
  const rule = entry.recolor ?? { kind: 'keep' };
  const dominant = dominantHue(image, rect, mask);
  const cell = rules.size / rules.grid;
  const ox = (entry.cell % rules.grid) * cell;
  const oy = Math.floor(entry.cell / rules.grid) * cell;
  const inner = cell * (1 - rules.pad * 2);
  const turned = entry.turn === 90;
  const bw = turned ? box.y1 - box.y0 : box.x1 - box.x0;
  const bh = turned ? box.x1 - box.x0 : box.y1 - box.y0;
  const contain = Math.min(inner / bw, inner / bh);
  const fill = entry.fit === 'fill' || entry.disc !== undefined;
  const sx = fill ? inner / bw : contain;
  const sy = fill ? inner / bh : contain;
  const gain = entry.gain ?? 1;
  const left = ox + (cell - bw * sx) / 2;
  const top = oy + (cell - bh * sy) / 2;
  for (let y = oy; y < oy + cell; y++)
    for (let x = ox; x < ox + cell; x++) {
      const u = (x + 0.5 - left) / sx;
      const v = (y + 0.5 - top) / sy;
      if (u < 0 || v < 0 || u >= bw || v >= bh) continue;
      const mx = Math.floor(turned ? box.x1 - 1 - v : box.x0 + u);
      const my = Math.floor(turned ? box.y0 + u : box.y0 + v);
      if (!mask[my * w + mx]) continue;
      const i = at(image, rect.x0 + mx, rect.y0 + my);
      const [r, g, b] = recolorPixel(
        (image.data[i] ?? 0) / 255,
        (image.data[i + 1] ?? 0) / 255,
        (image.data[i + 2] ?? 0) / 255,
        rule,
        dominant,
      );
      const out = (c: number) => Math.min(255, Math.round(c * gain * 255));
      atlas.data.set([out(r), out(g), out(b), 255], at(atlas, x, y));
    }
}

export function flowerAtlas(sources: Readonly<Record<string, Rgba>>, entries: readonly AtlasEntry[], rules: AtlasRules): Rgba {
  const atlas = blank(rules.size, rules.size);
  for (const entry of entries) {
    const image = sources[entry.source];
    if (!image) throw new Error(`sumber ${entry.source} tidak ada`);
    stamp(atlas, image, entry, rules);
  }
  bleed(atlas);
  return atlas;
}
