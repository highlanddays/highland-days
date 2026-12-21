import { BoxGeometry, PlaneGeometry, type BufferGeometry } from 'three';
import { GRAPHICS, SHARED_GEOMETRY } from '../config/graphics';

export const segments = (size: number): number => Math.max(1, Math.ceil(Math.abs(size) / GRAPHICS.curve.step - 1e-6));

export const bendablePlane = (w: number, h: number): PlaneGeometry => new PlaneGeometry(w, h, segments(w), segments(h));

export const bendableBox = (w: number, h: number, d: number): BoxGeometry => new BoxGeometry(w, h, d, segments(w), 1, segments(d));

const boxes = new Map<string, BoxGeometry>();

export function sharedBox(w: number, h: number, d: number): BoxGeometry {
  const key = `${String(w)}|${String(h)}|${String(d)}`;
  const known = boxes.get(key);
  if (known) return known;
  const created = bendableBox(w, h, d);
  if (boxes.size >= SHARED_GEOMETRY.boxes) return created;
  created.userData.shared = true;
  boxes.set(key, created);
  return created;
}

export const sharedBoxes = (): number => boxes.size;

export function release(geometry: BufferGeometry): void {
  if (geometry.userData.shared !== true) geometry.dispose();
}
