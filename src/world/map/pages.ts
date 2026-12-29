type Store = Float32Array | Uint8Array;

export interface PageShape {
  cols: number;
  rows: number;
  per: number;
  depth: number;
  vertex: boolean;
}

export class CellPages<T extends Store = Store> {
  readonly cols: number;
  readonly rows: number;
  readonly per: number;
  readonly depth: number;
  readonly vertex: boolean;
  private readonly span: number;
  private readonly across: number;
  private readonly down: number;
  private readonly pages = new Map<number, T>();
  private readonly make: (n: number) => T;

  constructor(shape: PageShape, make: (n: number) => T) {
    this.cols = shape.cols;
    this.rows = shape.rows;
    this.per = shape.per;
    this.depth = shape.depth;
    this.vertex = shape.vertex;
    this.make = make;
    this.span = shape.per + (shape.vertex ? 1 : 0);
    this.across = Math.max(1, Math.ceil(shape.cols / shape.per));
    this.down = Math.max(1, Math.ceil(shape.rows / shape.per));
  }

  get size(): number {
    return this.pages.size;
  }

  get bytes(): number {
    let sum = 0;
    for (const p of this.pages.values()) sum += p.byteLength;
    return sum;
  }

  has(cx: number, cz: number): boolean {
    return this.pages.has(this.key(cx, cz));
  }

  get(i: number, j: number, k = 0): number {
    const px = Math.min(this.across - 1, Math.floor(i / this.per));
    const pz = Math.min(this.down - 1, Math.floor(j / this.per));
    const page = this.pages.get(this.key(px, pz));
    if (page) return page[((j - pz * this.per) * this.span + (i - px * this.per)) * this.depth + k] ?? 0;
    if (!this.vertex) return 0;
    const qx = i === px * this.per && px > 0 ? px - 1 : px;
    const qz = j === pz * this.per && pz > 0 ? pz - 1 : pz;
    if (qx === px && qz === pz) return 0;
    const near = this.pages.get(this.key(qx, qz));
    return near ? (near[((j - qz * this.per) * this.span + (i - qx * this.per)) * this.depth + k] ?? 0) : 0;
  }

  write(cx: number, cz: number, src: ArrayLike<number>, w: number, h: number): void {
    const page = this.make(this.span * this.span * this.depth);
    const row = w * this.depth;
    for (let j = 0; j < h && j < this.span; j++)
      for (let n = 0; n < row && n < this.span * this.depth; n++) page[j * this.span * this.depth + n] = src[j * row + n] ?? 0;
    this.pages.set(this.key(cx, cz), page);
  }

  drop(cx: number, cz: number): void {
    this.pages.delete(this.key(cx, cz));
  }

  private key(cx: number, cz: number): number {
    return cz * this.across + cx;
  }
}

export type Cells<T extends Store> = T | CellPages<T>;

export function flat<T extends Store>(src: Cells<T>): T {
  if (src instanceof CellPages) throw new Error('data per halaman tidak bisa dibaca utuh');
  return src;
}

export const cellOf = <T extends Store>(src: Cells<T>, stride: number, depth: number, i: number, j: number, k = 0): number =>
  src instanceof CellPages ? src.get(i, j, k) : (src[(j * stride + i) * depth + k] ?? 0);
