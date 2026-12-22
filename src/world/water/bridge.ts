import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  MeshBasicMaterial,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRIDGE, WATER_DEPTH } from '../../config/world';
import type { Bridge } from '../map/logic';
import { box, color, textured } from '../props/kit';
import { TEX } from '../props/textures';
import { projectUVs } from '../props/logic';
import { SHADOW_LAYER } from '../../render/merge';

const { colors: C, rail: RAIL, thickness: T, timber: W } = BRIDGE;

type Piece = [BufferGeometry, Matrix4, string];

const hash = (i: number, salt: number): number => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

const place = (x: number, y: number, z: number, roll = 0, pitch = 0, yaw = 0): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(roll, yaw, pitch)), new Vector3(1, 1, 1));

type V3 = readonly [number, number, number];

export function bevelBeam(w: number, h: number, d: number, bevel: number): BufferGeometry {
  const size = [w, h, d];
  const long = size.indexOf(Math.max(w, h, d));
  const [ax, bx] = [0, 1, 2].filter((k) => k !== long) as [number, number];
  const [hl, ha, hb] = [(size[long] ?? 0) / 2, (size[ax] ?? 0) / 2, (size[bx] ?? 0) / 2];
  const c = Math.min(bevel, ha / 1.5, hb / 1.5);
  const up = long === 1 ? -1 : ax === 1 ? 0 : 1;
  const ring: [number, number][] = [];
  (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).forEach(([sa, sb], i) => {
    if (up !== -1 && (up === 0 ? sa : sb) < 0) {
      ring.push([sa * ha, sb * hb]);
      return;
    }
    const pa: [number, number] = [sa * ha, sb * (hb - c)];
    const pb: [number, number] = [sa * (ha - c), sb * hb];
    ring.push(...(i % 2 === 0 ? [pa, pb] : [pb, pa]));
  });
  const at = (side: number, [p, q]: [number, number]): V3 => {
    const v = [0, 0, 0];
    v[long] = side * hl;
    v[ax] = p;
    v[bx] = q;
    return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
  };
  const out: number[] = [];
  const tri = (p: V3, q: V3, r: V3) => {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    ];
    const outward = (n[0] ?? 0) * (p[0] + q[0] + r[0]) + (n[1] ?? 0) * (p[1] + q[1] + r[1]) + (n[2] ?? 0) * (p[2] + q[2] + r[2]) >= 0;
    out.push(...p, ...(outward ? q : r), ...(outward ? r : q));
  };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    tri(at(-1, p), at(1, p), at(1, q));
    tri(at(-1, p), at(1, q), at(-1, q));
  });
  const first = ring[0] ?? [0, 0];
  for (const side of [-1, 1])
    for (let i = 1; i < ring.length - 1; i++) tri(at(side, first), at(side, ring[i] ?? first), at(side, ring[i + 1] ?? first));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const bevel = (w: number, h: number, d: number): BufferGeometry => bevelBeam(w, h, d, W.bevel);
const block = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);

let timberMaterial: Material | null = null;

function timberSurface(): Material {
  if (timberMaterial) return timberMaterial;
  const material = textured(TEX.woodFine(), 1, 1);
  material.vertexColors = true;
  material.name = 'bridge:timber';
  timberMaterial = material;
  return material;
}

function assemble(pieces: Piece[]): Mesh {
  const geometries = pieces.map(([source, matrix, hex], i) => {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    const position = geometry.getAttribute('position');
    const uv = projectUVs(position.array, geometry.getAttribute('normal').array, W.density);
    const du = hash(i, 5) * 3;
    const dv = hash(i, 6) * 3;
    for (let k = 0; k < uv.length; k += 2) {
      uv[k] = (uv[k] ?? 0) + du;
      uv[k + 1] = (uv[k + 1] ?? 0) + dv;
    }
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.applyMatrix4(matrix);
    const tint = new Color(hex);
    const colors = new Float32Array(position.count * 3);
    for (let k = 0; k < position.count; k++) colors.set([tint.r * W.lift, tint.g * W.lift, tint.b * W.lift], k * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
  });
  const merged = mergeGeometries(geometries, false);
  for (const g of geometries) g.dispose();
  return new Mesh(merged, timberSurface());
}

function wood(length: number, width: number, deck: number, arch: number, near: boolean): Group {
  const beam = near ? bevel : block;
  const pieces: Piece[] = [];
  const hidden: Piece[] = [];
  const height = (x: number) => deck + arch * Math.sin(Math.PI * (x / length + 0.5));
  const slope = (x: number) => Math.atan((arch * Math.PI * Math.cos(Math.PI * (x / length + 0.5))) / length);
  const n = Math.max(2, Math.round(length / BRIDGE.plank));
  const step = length / n;
  const { jitter } = W;
  for (let i = 0; near && i < n; i++) {
    const x = -length / 2 + step * (i + 0.5) + hash(i, 1) * jitter.shift;
    const span = width + hash(i, 2) * jitter.width;
    const y = height(x) - T / 2 - Math.abs(hash(i, 3)) * jitter.drop;
    const tone = W.deck[Math.floor(((hash(i, 4) + 1) / 2) * W.deck.length) % W.deck.length] ?? W.frame;
    pieces.push([beam(step - W.gap * step, T, span), place(x, y, hash(i, 7) * jitter.shift, hash(i, 8) * jitter.tilt, slope(x)), tone]);
  }
  const side = width / 2 - BRIDGE.railInset;
  const under = width / 2 - W.stringer.inset;
  const posts = Math.max(2, Math.round(length / BRIDGE.postEvery) + 1);
  const at = (i: number) => -length / 2 + (length * i) / (posts - 1);
  const sill = (x: number) => height(x) - T - W.stringer.height;
  for (let i = 0; i < posts - 1; i++) {
    const a = at(i);
    const b = at(i + 1);
    const mid = (a + b) / 2;
    const span = Math.hypot(b - a, height(b) - height(a));
    const angle = Math.atan2(height(b) - height(a), b - a);
    const y = (height(a) + height(b)) / 2;
    if (!near) pieces.push([block(span, T, width), place(mid, y - T / 2, 0, 0, angle), W.frame]);
    for (const z of near ? [-under, under] : [])
      hidden.push([
        block(span + 0.02, W.stringer.height, W.stringer.depth),
        place(mid, y - T - W.stringer.height / 2, z, 0, angle),
        W.frameDark,
      ]);
    for (const z of [-side, side]) {
      pieces.push([beam(span + 0.04, W.rail.top[1], W.rail.top[0]), place(mid, y + RAIL, z, 0, angle), W.frame]);
      if (near) pieces.push([beam(span, W.rail.mid[1], W.rail.mid[0]), place(mid, y + RAIL * 0.5, z, 0, angle), W.frameDark]);
    }
  }
  for (let i = 0; i < posts; i++) {
    const x = at(i);
    const top = height(x);
    for (const z of [-side, side]) {
      const h = RAIL + 0.06 + T;
      pieces.push([beam(W.post, h, W.post), place(x, top - T + h / 2, z), W.frameDark]);
      if (near)
        pieces.push([new ConeGeometry(W.post * 0.72, W.cap, 4, 1, true), place(x, top - T + h + W.cap / 2, z, 0, 0, Math.PI / 4), W.frame]);
    }
    if (!near || i === 0 || i === posts - 1) continue;
    const s = sill(x);
    hidden.push([block(W.post, W.post, under * 2 + W.post * 2), place(x, s - W.post / 2, 0), W.frameDark]);
    const bottom = -WATER_DEPTH - 0.2;
    const top2 = s - W.post;
    for (const z of [-under, under])
      hidden.push([
        new CylinderGeometry(W.pile.radius, W.pile.radius * 1.08, top2 - bottom, W.pile.sides, 1, true),
        place(x, (top2 + bottom) / 2, z),
        W.frameDark,
      ]);
    const lo = Math.max(top2 - 0.7, -0.15);
    const dy = top2 - 0.05 - lo;
    const dir = i % 2 === 0 ? 1 : -1;
    const len = Math.hypot(dy, under * 2);
    hidden.push([
      block(W.brace, W.brace, len),
      place(x + W.pile.radius + W.brace / 2, (top2 - 0.05 + lo) / 2, 0, dir * Math.atan2(dy, under * 2)),
      W.frameDark,
    ]);
  }
  const g = new Group();
  g.add(assemble(pieces));
  if (hidden.length > 0) g.add(assemble(hidden));
  return g;
}

function concrete(length: number, width: number, deck: number): Group {
  const g = new Group();
  g.add(box(length + 0.1, T * 1.6, width, textured(TEX.plasterWhite(), length, width, C.concrete), 0, deck - T * 0.8, 0));
  g.add(box(length, 0.05, width - 0.5, color('#6d6a66'), 0, deck + 0.005, 0));
  const side = width / 2 - 0.08;
  for (const z of [-side, side]) {
    g.add(box(length, 0.42, 0.16, textured(TEX.plasterWhite(), length, 0.42, C.concrete), 0, deck + 0.21, z));
    g.add(box(length + 0.06, 0.06, 0.22, color(C.concreteDark), 0, deck + 0.44, z));
    for (const x of [-length / 2, length / 2]) g.add(box(0.24, 0.6, 0.24, textured(TEX.curb(), 1, 1), x, deck + 0.3, z));
  }
  const leg = deck + WATER_DEPTH;
  for (const x of [-length / 4, length / 4]) g.add(box(0.5, leg, width * 0.7, color(C.concreteDark), x, deck - T * 1.6 - leg / 2 + 0.1, 0));
  return g;
}

let shadowMaterial: Material | null = null;

function shadowOnly(source: Group): Group {
  shadowMaterial ??= new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  source.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    n.material = shadowMaterial;
    n.layers.set(SHADOW_LAYER);
    n.userData.shadowOnly = true;
  });
  return source;
}

function timber(b: Bridge): Group {
  const g = new Group();
  const shown = wood(b.length, b.width, b.deck, b.arch, true);
  shown.traverse((n) => {
    n.userData.noShadow = true;
  });
  g.add(shown, shadowOnly(wood(b.length, b.width, b.deck, b.arch, false)));
  return g;
}

export function bridgeMesh(b: Bridge): Group {
  const g = b.style === 'concrete' ? concrete(b.length, b.width, b.deck) : timber(b);
  g.position.set(b.cx, 0, b.cy);
  g.rotation.y = -b.angle;
  g.name = `bridge:${b.style}`;
  g.traverse((n) => {
    n.castShadow = n.userData.noShadow !== true;
    n.receiveShadow = n.userData.shadowOnly !== true;
  });
  return g;
}
