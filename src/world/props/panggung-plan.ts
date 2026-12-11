import { PANGGUNG } from '../../config/world.ts';

export type PanggungRoof = (typeof PANGGUNG.roofs)[number];
export type PanggungStair = (typeof PANGGUNG.stairs)[number];

export interface PanggungSpec {
  w: number;
  d: number;
  roof: PanggungRoof;
  stair: PanggungStair;
  bilik: string;
  mirror: boolean;
}

export const DEFAULT_PANGGUNG: PanggungSpec = {
  w: PANGGUNG.w,
  d: PANGGUNG.d,
  roof: 'ijuk',
  stair: 'depan',
  bilik: PANGGUNG.bilik[0],
  mirror: false,
};

export const floorTop = (): number => PANGGUNG.kolong + PANGGUNG.floor;

export const panggungDepth = (d: number): number => d + PANGGUNG.tepas;

export const stairSteps = (): number => Math.round(floorTop() / PANGGUNG.stair.rise);

export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

export function stairFootprint(spec: Pick<PanggungSpec, 'w' | 'd' | 'stair' | 'mirror'>): Footprint {
  const { w: sw, run } = PANGGUNG.stair;
  const length = stairSteps() * run;
  const D = panggungDepth(spec.d);
  const side = spec.mirror ? -1 : 1;
  if (spec.stair === 'depan') return { x: -side * (spec.w / 2 - sw / 2 - 0.35), z: D / 2 + length / 2, w: sw, d: length };
  return { x: side * (spec.w / 2 + length / 2), z: D / 2 - sw / 2 - 0.1, w: length, d: sw };
}

export function postSpots(w: number, d: number): [number, number][] {
  const D = panggungDepth(d);
  const inset = PANGGUNG.post;
  const axis = (len: number) => {
    const n = Math.max(1, Math.ceil((len - inset * 2) / PANGGUNG.span));
    return Array.from({ length: n + 1 }, (_, i) => -len / 2 + inset + ((len - inset * 2) * i) / n);
  };
  return axis(w).flatMap((x) => axis(D).map((z): [number, number] => [x, z]));
}
