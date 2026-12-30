import { BufferGeometry, Float32BufferAttribute, Group, Mesh, type MeshLambertMaterial, type MeshStandardMaterial } from 'three';
import { TEA_ROW } from '../../config/world';
import { keep } from '../../render/material';
import { valueNoise } from '../map/height';
import { textured } from './kit';
import { TEX } from './textures';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface Rim {
  z: number;
  y: number;
  nz: number;
  ny: number;
  arc: number;
  firm: boolean;
}

function rim(): Rim[] {
  const { width, height, ring, bulge, square, belly, foot } = TEA_ROW;
  const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / square);
  const points: Omit<Rim, 'arc'>[] = [{ z: foot, y: 0, nz: 0.6, ny: -0.8, firm: true }];
  for (let k = 0; k <= ring; k++) {
    const phi = -bulge + (k / ring) * (Math.PI + 2 * bulge);
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    points.push({ z: (curve(c) * width) / 2, y: belly + curve(s) * (s > 0 ? height - belly : belly), nz: c, ny: s, firm: false });
  }
  points.push({ z: -foot, y: 0, nz: -0.6, ny: -0.8, firm: true });
  let arc = 0;
  return points.map((p, i) => {
    const prev = points[i - 1];
    if (prev) arc += Math.hypot(p.z - prev.z, p.y - prev.y);
    return { ...p, arc };
  });
}

export function hedgeGeometry(length: number, seed = 0): BufferGeometry {
  const { step, taper, lump, wobble, texel, shade, height, cap, end } = TEA_ROW;
  const ring = rim();
  const n = Math.max(2, Math.ceil(length / step));
  const half = length / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const s = seed * 997;
  const put = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u / texel, v / texel);
    const ao = shade[0] + (shade[1] - shade[0]) * smooth(0, height, y);
    colors.push(ao, ao, ao);
  };
  for (let r = 0; r <= n; r++) {
    const x = -half + (r / n) * length;
    const t = smooth(0, taper, Math.min(x + half, half - x));
    const wide = (end + (1 - end) * t) * (1 + wobble * valueNoise(x / 2.2, 0.5, s + 1));
    const tall = (0.8 + 0.2 * t) * (1 + TEA_ROW.bush * valueNoise(x / TEA_ROW.bushSize, 2.5, s + 7));
    for (const p of ring) {
      const bump = p.firm
        ? 0
        : lump * (0.7 * valueNoise(x / 0.45, (p.y + p.z) / 0.45, s + 3) + 0.3 * valueNoise(x / 0.14, (p.y - p.z) / 0.14, s + 5));
      put(x, p.y * tall + p.ny * bump, p.z * wide + p.nz * bump, x, p.arc);
    }
  }
  const P = ring.length;
  for (let r = 0; r < n; r++)
    for (let k = 0; k + 1 < P; k++) {
      const a = r * P + k;
      const b = a + P;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const belly = TEA_ROW.belly * 0.8;
  for (const [r, out, flip] of [
    [0, -half - cap, true],
    [n, half + cap, false],
  ] as const) {
    const center = positions.length / 3;
    put(out, belly, 0, out, 0);
    for (let k = 0; k + 1 < P; k++) {
      const a = r * P + k;
      if (flip) indices.push(center, a, a + 1);
      else indices.push(center, a + 1, a);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

let material: MeshLambertMaterial | MeshStandardMaterial | null = null;

function hedgeMaterial(): MeshLambertMaterial | MeshStandardMaterial {
  if (!material) {
    material = keep(textured(TEX.foliage(), 1, 1, TEA_ROW.tint));
    material.vertexColors = true;
    material.name = 'tea-hedge';
  }
  return material;
}

export function teaRow(length: number, seed = 0): Group {
  const mesh = new Mesh(hedgeGeometry(length, seed), hedgeMaterial());
  mesh.name = 'tea-row';
  return new Group().add(mesh);
}
