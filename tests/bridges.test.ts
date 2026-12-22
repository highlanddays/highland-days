import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BRIDGE } from '../src/config/world';
import { autoBridges } from '../src/world/vector/bake';
import { vectorAreaSchema, type VectorArea } from '../src/world/vector/schema';

const dir = join(import.meta.dirname, '..', 'scripts', 'world', 'areas');
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));

interface Span {
  cx: number;
  cy: number;
  angle: number;
  length: number;
  width: number;
  label: string;
}

const num = (v: unknown) => (typeof v === 'number' ? v : undefined);

function spans(area: VectorArea): Span[] {
  const manual = area.objects
    .filter((o) => o.kind === 'bridge' && o.props.style !== 'pier')
    .map((o) => ({
      cx: o.x + o.w / 2,
      cy: o.y + o.h / 2,
      angle: num(o.props.angle) ?? (o.w >= o.h ? 0 : Math.PI / 2),
      length: num(o.props.length) ?? Math.max(o.w, o.h),
      width: num(o.props.width) ?? Math.min(o.w, o.h),
      label: `manual ${String(o.x)},${String(o.y)}`,
    }));
  const auto = autoBridges(
    area,
    area.objects.filter((o) => o.kind === 'bridge'),
  ).bridges.map((b) => ({
    cx: b.x + b.w / 2,
    cy: b.y + b.h / 2,
    angle: b.angle,
    length: b.length,
    width: b.width,
    label: `auto ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
  }));
  return [...manual, ...auto];
}

function nearestPath(area: VectorArea, x: number, y: number): { distance: number; angle: number; width: number } {
  let best = { distance: Infinity, angle: 0, width: 0 };
  for (const p of area.shapes)
    if (p.kind === 'path')
      for (let k = 0; k < p.points.length - 1; k++) {
        const [ax = 0, ay = 0] = p.points[k] ?? [];
        const [bx = 0, by = 0] = p.points[k + 1] ?? [];
        const len = Math.hypot(bx - ax, by - ay);
        if (len === 0) continue;
        const ux = (bx - ax) / len;
        const uy = (by - ay) / len;
        const s = Math.max(0, Math.min(len, (x - ax) * ux + (y - ay) * uy));
        const distance = Math.hypot(ax + ux * s - x, ay + uy * s - y);
        if (distance < best.distance) best = { distance, angle: Math.atan2(uy, ux), width: p.width };
      }
  return best;
}

const skew = (a: number, b: number) => {
  const d = Math.abs((((a - b) % Math.PI) + Math.PI) % Math.PI);
  return (Math.min(d, Math.PI - d) * 180) / Math.PI;
};

describe('jembatan presisi mengikuti garis jalan (P1B-24)', () => {
  it.each(files)('%s: tiap jembatan sejajar jalannya (≤ 2°) & kedua ujungnya mendarat di jalan', async (file) => {
    const source = ((await import(pathToFileURL(join(dir, file)).href)) as { default: { toJSON(): object } }).default.toJSON();
    const area = vectorAreaSchema.parse(source);
    const bad: string[] = [];
    for (const b of spans(area)) {
      const ux = Math.cos(b.angle);
      const uy = Math.sin(b.angle);
      for (const end of [-1, 1]) {
        const reach = b.length / 2 - BRIDGE.landing / 2;
        const p = nearestPath(area, b.cx + ux * reach * end, b.cy + uy * reach * end);
        if (p.distance > p.width / 2 + 0.05) bad.push(`${b.label}: ujung ${String(end)} ${p.distance.toFixed(2)} m dari jalan`);
        else if (skew(p.angle, b.angle) > 2) bad.push(`${b.label}: miring ${skew(p.angle, b.angle).toFixed(1)}° dari jalan`);
      }
    }
    expect(bad).toEqual([]);
  });
});
