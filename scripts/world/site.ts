import { shiftShape, type Point, type VectorBuilder } from './lib.ts';
import type { Keepout } from './scatter.ts';

type P<
  K extends
    | 'building'
    | 'item'
    | 'object'
    | 'turned'
    | 'panggung'
    | 'kos'
    | 'kosGang'
    | 'rumahKos'
    | 'kosMinimalis'
    | 'tenda'
    | 'fisherStall'
    | 'tree',
> = Parameters<VectorBuilder[K]>;
type Facing = 'selatan' | 'utara';

export interface Anchor {
  x: number;
  z: number;
}

export interface Kawasan {
  build?: (s: Site) => void;
  finish?: (s: Site) => void;
}

export class Site {
  readonly m: VectorBuilder;
  readonly keep: Keepout;
  readonly x: number;
  readonly z: number;

  constructor(m: VectorBuilder, keep: Keepout, at: Anchor) {
    this.m = m;
    this.keep = keep;
    this.x = at.x;
    this.z = at.z;
  }

  at(x: number, z: number): Point {
    return [this.x + x, this.z + z];
  }

  shape(shape: object): this {
    this.m.shape(shiftShape(shape, this.x, this.z));
    return this;
  }

  path(material: string, width: number, ...points: Point[]): this {
    return this.shape({ kind: 'path', points, width, material });
  }

  building(x: number, z: number, w: number, d: number, props: P<'building'>[4], door?: P<'building'>[5]): this {
    this.m.building(this.x + x, this.z + z, w, d, props, door);
    return this;
  }

  house(x: number, z: number, w: number, d: number, props: P<'building'>[4], door?: P<'building'>[5]): this {
    return this.building(x, z, w, d, props, door).reserve(x - w / 2, z - d / 2, w, d, 2.5);
  }

  item(model: string, x: number, z: number, w: number, d: number, props?: P<'item'>[5]): this {
    this.m.item(model, this.x + x, this.z + z, w, d, props);
    return this;
  }

  object(kind: string, x: number, z: number, props?: P<'object'>[3]): this {
    this.m.object(kind, this.x + x, this.z + z, props);
    return this;
  }

  prop(model: string, x: number, z: number, props?: P<'object'>[3]): this {
    this.m.prop(model, this.x + x, this.z + z, props);
    return this;
  }

  rock(x: number, z: number, scale = 1, shape?: number): this {
    this.m.rock(this.x + x, this.z + z, scale, shape);
    return this;
  }

  fence(x0: number, z0: number, x1: number, z1: number): this {
    this.m.fence(this.x + x0, this.z + z0, this.x + x1, this.z + z1);
    return this;
  }

  tree(model: P<'tree'>[0], x: number, z: number, scale = 1): this {
    this.m.tree(model, this.x + x, this.z + z, scale);
    return this;
  }

  turned(model: string, x: number, z: number, deg: number, rects: P<'turned'>[4], props?: P<'turned'>[5]): this {
    this.m.turned(model, this.x + x, this.z + z, deg, rects, props);
    return this;
  }

  panggung(x: number, z: number, spec: P<'panggung'>[2]): this {
    this.m.panggung(this.x + x, this.z + z, spec);
    return this;
  }

  kos(x: number, z: number, spec: P<'kos'>[2], facing?: Facing): this {
    this.m.kos(this.x + x, this.z + z, spec, facing);
    return this;
  }

  kosGang(x: number, z: number, spec: P<'kosGang'>[2], facing?: Facing): this {
    this.m.kosGang(this.x + x, this.z + z, spec, facing);
    return this;
  }

  rumahKos(x: number, z: number, spec: P<'rumahKos'>[2], facing?: Facing): this {
    this.m.rumahKos(this.x + x, this.z + z, spec, facing);
    return this;
  }

  kosMinimalis(x: number, z: number, spec: P<'kosMinimalis'>[2], facing?: Facing): this {
    this.m.kosMinimalis(this.x + x, this.z + z, spec, facing);
    return this;
  }

  tenda(x: number, z: number, deg: number, spec: P<'tenda'>[3]): this {
    this.m.tenda(this.x + x, this.z + z, deg, spec);
    return this;
  }

  fisherStall(x: number, z: number, deg: number, anchor: string, props?: P<'fisherStall'>[4]): this {
    this.m.fisherStall(this.x + x, this.z + z, deg, anchor, props);
    return this;
  }

  pier(x: number, z: number, angle: number, length: number, width: number): this {
    this.m.pier(this.x + x, this.z + z, angle, length, width);
    return this;
  }

  clearNature(x: number, z: number, w: number, h: number): this {
    this.m.clearNature(this.x + x, this.z + z, w, h);
    return this;
  }

  reserve(x: number, z: number, w: number, h: number, pad = 0): this {
    this.keep.box(this.x + x, this.z + z, w, h, pad);
    return this;
  }

  place(id: string, text: string, x: number, z: number): this {
    this.keep.circle(this.x + x, this.z + z, 6);
    return this.object('spawn', x, z, { id }).item('sign', x + 2.5, z - 1.5, 1.6, 0.3, { text });
  }
}
