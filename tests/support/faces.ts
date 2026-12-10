import { Box3, BoxGeometry, Mesh, type Object3D } from 'three';
import { vi } from 'vitest';

export const AXES = ['x', 'y', 'z'] as const;
export const EPS = 0.004;

export const boxes = (root: Object3D): Box3[] => {
  const out: Box3[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o instanceof Mesh) out.push(new Box3().setFromObject(o));
  });
  return out;
};

export const overlap = (a: Box3, b: Box3, axis: (typeof AXES)[number]): number =>
  Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

export const sharedFaces = (a: Box3, b: Box3): boolean =>
  AXES.some((axis) => {
    const others = AXES.filter((o) => o !== axis);
    if (others.some((o) => overlap(a, b, o) <= EPS)) return false;
    return Math.abs(a.max[axis] - b.max[axis]) < EPS || (axis !== 'y' && Math.abs(a.min[axis] - b.min[axis]) < EPS);
  });

export const inside = (inner: Box3, outer: Box3): boolean =>
  AXES.every((a) => inner.min[a] >= outer.min[a] - EPS && inner.max[a] <= outer.max[a] + EPS);

export const fightingPairs = (parts: readonly Box3[]): [Box3, Box3][] =>
  parts.flatMap((a, i) =>
    parts.slice(i + 1).flatMap((b) => (!inside(a, b) && !inside(b, a) && sharedFaces(a, b) ? [[a, b] as [Box3, Box3]] : [])),
  );

export const stubCanvas = (): void => {
  const context: object = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'measureText'
          ? () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
          : key === 'canvas'
            ? { width: 64, height: 64 }
            : () => undefined,
      set: () => true,
    },
  );
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) });
};

export const straight = (m: Mesh): boolean => {
  const e = m.matrixWorld.elements;
  const cols = [0, 4, 8].map((c) => [e[c] ?? 0, e[c + 1] ?? 0, e[c + 2] ?? 0].map((v) => Math.abs(v)));
  return cols.every((col) => col.filter((v) => v > 1e-5).length === 1);
};

export const solidBoxes = (root: Object3D): Box3[] => {
  const out: Box3[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o instanceof Mesh && (o as Mesh).geometry instanceof BoxGeometry && o.visible && straight(o as Mesh))
      out.push(new Box3().setFromObject(o));
  });
  return out;
};
