type Value = string | number | boolean;
type Props = Record<string, Value>;
export type Point = [number, number];

const wobble = (seed: number, i: number) => {
  const h = Math.imul((seed * 374761393 + i * 668265263) | 0, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296 - 0.5;
};

export function ellipse(cx: number, cz: number, rx: number, rz: number, rough = 0, seed = 1, count = 40): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const k = 1 + rough * wobble(seed, i);
    return [cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k];
  });
}

export function roundedRect(x: number, z: number, w: number, d: number, r: number, steps = 4): Point[] {
  const corners: [number, number, number][] = [
    [x + w - r, z + r, -Math.PI / 2],
    [x + w - r, z + d - r, 0],
    [x + r, z + d - r, Math.PI / 2],
    [x + r, z + r, Math.PI],
  ];
  return corners.flatMap(([cx, cz, start]) =>
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const a = start + (i / steps) * (Math.PI / 2);
      return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    }),
  );
}

export class VectorBuilder {
  private readonly shapes: object[] = [];
  private readonly objects: object[] = [];
  private readonly collisions: { x: number; y: number; w: number; h: number }[] = [];
  private nextId = 1;
  private base = 'grass';
  readonly id: string;
  readonly width: number;
  readonly height: number;
  private readonly settings: Props;

  constructor(id: string, width: number, height: number, settings: Props = {}) {
    this.id = id;
    this.width = width;
    this.height = height;
    this.settings = settings;
  }

  floor(material: string): this {
    this.base = material;
    return this;
  }

  patchRect(material: string, x: number, y: number, w: number, h: number, soft?: number): this {
    return this.shape({
      kind: 'patch',
      material,
      soft,
      points: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    });
  }

  shape(shape: object): this {
    this.shapes.push(shape);
    return this;
  }

  object(kind: string, x: number, y: number, props: Props = {}, w = 0, h = 0, name = ''): this {
    this.objects.push({ id: this.nextId++, kind, name, x, y, w, h, props });
    return this;
  }

  prop(model: string, x: number, y: number, props: Props = {}): this {
    return this.object('prop', x, y, { model, ...props });
  }

  decor(type: 'flower' | 'rock' | 'reed' | 'lily', x: number, y: number, props: Props = {}): this {
    return this.object('decor', x, y, { type, ...props });
  }

  block(x: number, y: number, w: number, h: number): this {
    this.collisions.push({ x, y, w, h });
    return this;
  }

  bridge(x: number, y: number, w: number, h: number, style: 'wood' | 'concrete' = 'wood'): this {
    this.object('bridge', x, y, { style }, w, h);
    const t = 0.12;
    return w >= h ? this.block(x, y, w, t).block(x, y + h - t, w, t) : this.block(x, y, t, h).block(x + w - t, y, t, h);
  }

  exit(cx: number, wallY: number, targetArea: string, targetSpawn: string): this {
    return this.object('door', cx - 0.5, wallY - 0.5, { targetArea, targetSpawn }, 1, 0.5).prop('exit_door', cx, wallY);
  }

  building(
    x: number,
    y: number,
    w: number,
    d: number,
    props: Props,
    door?: { targetArea: string; targetSpawn: string; doorX?: number },
  ): this {
    this.prop('building', x, y, { w, d, ...props });
    this.block(x - w / 2, y - d / 2, w, d);
    if (door)
      this.object('door', x - 0.5 + (door.doorX ?? 0), y + d / 2, { targetArea: door.targetArea, targetSpawn: door.targetSpawn }, 1, 0.5);
    return this;
  }

  item(model: string, x: number, y: number, w: number, d: number, props: Props = {}): this {
    this.prop(model, x, y, props);
    return this.block(x - w / 2, y - d / 2, w, d);
  }

  solid(model: string, x: number, y: number, size: number, props: Props = {}): this {
    this.prop(model, x, y, props);
    return this.block(x - size / 2, y - size / 2, size, size);
  }

  tree(model: 'tree' | 'pine' | 'bamboo' | 'banana', x: number, y: number, scale = 1): this {
    this.prop(model, x, y, { scale });
    return this.block(x - 0.3, y - 0.3, 0.6, 0.6);
  }

  fence(x0: number, y0: number, x1: number, y1: number, style = 'wood'): this {
    const vertical = x0 === x1;
    const length = vertical ? y1 - y0 : x1 - x0;
    this.prop('fence', (x0 + x1) / 2, (y0 + y1) / 2, { length, style, rotation: vertical ? 90 : 0 });
    return vertical ? this.block(x0 - 0.15, y0, 0.3, length) : this.block(x0, y0 - 0.15, length, 0.3);
  }

  toJSON(): object {
    return {
      id: this.id,
      width: this.width,
      height: this.height,
      base: this.base,
      settings: this.settings,
      shapes: this.shapes,
      collisions: this.collisions,
      objects: this.objects,
    };
  }
}
