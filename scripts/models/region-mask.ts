import type { Document } from '@gltf-transform/core';
import { decodeImage, encodePng, resize } from '../lib/image.ts';
import {
  dilate,
  encodeIds,
  rasterize,
  regionLuma,
  regionMatcher,
  type RegionSpec,
  type Triangle,
  type Vec2,
  type Vec3,
} from './regions.ts';

export interface RegionMask {
  png: Uint8Array;
  regions: readonly string[];
  luma: number[];
}

const blender = ([x, y, z]: Vec3): Vec3 => [x, -z, y];

function triangles(doc: Document): Triangle[] {
  const out: Triangle[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const world = (x: number, y: number, z: number): Vec3 => [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const uv = prim.getAttribute('TEXCOORD_0');
      const idx = prim.getIndices();
      if (!pos || !uv || !idx) continue;
      const p: number[] = [];
      const q: number[] = [];
      const corner = (i: number): { uv: Vec2; pos: Vec3 } => {
        const [x = 0, y = 0, z = 0] = pos.getElement(idx.getScalar(i), p);
        const [u = 0, v = 0] = uv.getElement(idx.getScalar(i), q);
        return { uv: [u, v], pos: blender(world(x, y, z)) };
      };
      for (let t = 0; t + 2 < idx.getCount(); t += 3) {
        const [a, b, c] = [corner(t), corner(t + 1), corner(t + 2)];
        out.push({ uv: [a.uv, b.uv, c.uv], pos: [a.pos, b.pos, c.pos] });
      }
    }
  }
  return out;
}

export function regionMask(doc: Document, spec: RegionSpec): RegionMask {
  const texture = doc.getRoot().listMaterials()[0]?.getBaseColorTexture();
  const image = texture?.getImage();
  if (!texture || !image) throw new Error('model avatar tanpa tekstur warna');
  const size = spec.size;
  const color = resize(decodeImage(image, texture.getMimeType()), size);
  const sample = (x: number, y: number): Vec3 => {
    const o = (y * size + x) * 4;
    return [color.data[o] ?? 0, color.data[o + 1] ?? 0, color.data[o + 2] ?? 0];
  };
  const ids = dilate(rasterize(triangles(doc), size, sample, regionMatcher(spec)), size, 3);
  const encoded = encodeIds(ids);
  const data = new Uint8Array(size * size * 4);
  encoded.forEach((v, i) => {
    data.set([v, v, v, 255], i * 4);
  });
  return {
    png: encodePng({ width: size, height: size, data }),
    regions: spec.regions,
    luma: regionLuma(ids, size, sample, spec.regions.length),
  };
}
