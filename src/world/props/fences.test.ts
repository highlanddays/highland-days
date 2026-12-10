import { Box3, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FENCE_STYLES, fence } from './fences';

const boxes = (root: Object3D): Box3[] => {
  const out: Box3[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(new Box3().setFromObject(o));
  });
  return out;
};

const AXES = ['x', 'y', 'z'] as const;
const EPS = 0.004;

const overlap = (a: Box3, b: Box3, axis: (typeof AXES)[number]) => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

const sharedFaces = (a: Box3, b: Box3) =>
  AXES.some((axis) => {
    const others = AXES.filter((o) => o !== axis);
    if (others.some((o) => overlap(a, b, o) <= EPS)) return false;
    return Math.abs(a.max[axis] - b.max[axis]) < EPS || (axis !== 'y' && Math.abs(a.min[axis] - b.min[axis]) < EPS);
  });

const inside = (inner: Box3, outer: Box3) => AXES.every((a) => inner.min[a] >= outer.min[a] - EPS && inner.max[a] <= outer.max[a] + EPS);

describe('pagar tanpa bidang bertumpuk', () => {
  beforeAll(() => {
    const context = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      fillRect: () => undefined,
      strokeRect: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      stroke: () => undefined,
      fill: () => undefined,
      arc: () => undefined,
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });

  it('tembok: tutup, tiang & alas tidak punya sisi luar sebidang yang saling menimpa (z-fighting)', () => {
    const parts = boxes(fence(6, 'wall'));
    for (const [i, a] of parts.entries())
      for (const b of parts.slice(i + 1)) if (!inside(a, b) && !inside(b, a)) expect(sharedFaces(a, b)).toBe(false);
  });

  it('tembok: topi tiang duduk tepat di puncak tiang & lebih lebar', () => {
    const parts = boxes(fence(6, 'wall'));
    const piers = parts.filter((p) => p.max.x - p.min.x < 0.5 && p.max.y - p.min.y > 1);
    const caps = parts.filter((p) => p.max.x - p.min.x < 0.5 && p.max.y - p.min.y < 0.1);
    expect(piers.length).toBeGreaterThan(1);
    for (const p of piers) {
      const cap = caps.find((c) => overlap(c, p, 'x') > 0 && Math.abs(c.min.y - p.max.y) < EPS);
      expect(cap).toBeDefined();
      if (cap) for (const a of ['x', 'z'] as const) expect(cap.max[a] - cap.min[a]).toBeGreaterThan(p.max[a] - p.min[a]);
    }
  });

  it.each(FENCE_STYLES)('%s: bisa dibangun', (style) => {
    expect(boxes(fence(4, style)).length).toBeGreaterThan(0);
  });
});
