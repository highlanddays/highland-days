import {
  BoxGeometry,
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  AdditiveBlending,
  PlaneGeometry,
  QuadraticBezierCurve3,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NIGHT_GLOW } from '../../config/lighting';
import { POWER_LINE, POWER_POLE, STREET_LAMP } from '../../config/world';
import { markGlow, poolTexture } from '../../render/glow';
import { keep } from '../../render/material';
import { noShadow } from './flora';
import { box, color, metal, textured } from './kit';
import { wirePoints } from './logic';
import { TEX } from './textures';

let lampMaterial: MeshStandardMaterial | null = null;
let lensMaterial: MeshStandardMaterial | null = null;

let poolMaterial: MeshBasicMaterial | null = null;

export function lampPool(): MeshBasicMaterial {
  if (poolMaterial) return poolMaterial;
  poolMaterial = markGlow(
    new MeshBasicMaterial({
      color: NIGHT_GLOW.pool.color,
      map: poolTexture(NIGHT_GLOW.pool.size),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      visible: false,
    }),
    NIGHT_GLOW.pool,
  );
  poolMaterial.name = 'lamp:pool';
  return keep(poolMaterial);
}

export function lampLens(): MeshStandardMaterial {
  if (lensMaterial) return lensMaterial;
  lensMaterial = markGlow(new MeshStandardMaterial({ color: STREET_LAMP.lens, roughness: 0.3, metalness: 0 }), NIGHT_GLOW.lamp);
  lensMaterial.name = 'lamp:lens';
  return keep(lensMaterial);
}

function lampSteel(): MeshStandardMaterial {
  if (lampMaterial) return lampMaterial;
  lampMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.45 });
  lampMaterial.name = 'lamp:steel';
  return keep(lampMaterial);
}

type Part = [BufferGeometry, Matrix4, string];

const place = (x = 0, y = 0, z = 0, tilt = 0, scale = new Vector3(1, 1, 1)): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(tilt, 0, 0)), scale);

function painted(parts: Part[]): Mesh {
  const geometries = parts.map(([geometry, matrix, hex]) => {
    geometry.applyMatrix4(matrix);
    const tint = new Color(hex);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([tint.r, tint.g, tint.b], i * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
  });
  const merged = mergeGeometries(geometries, false);
  for (const g of geometries) g.dispose();
  return new Mesh(merged, lampSteel());
}

export const lampHead = (): { x: number; y: number; z: number } => {
  const { height, arm, head } = STREET_LAMP;
  return { x: 0, y: height + arm.rise, z: -arm.reach - head.length * 0.42 };
};

export function streetLamp(): Group {
  const { height, base, top, sides, plate, arm, head } = STREET_LAMP;
  const parts: Part[] = [[new BoxGeometry(plate.size, plate.height, plate.size), place(0, plate.height / 2), STREET_LAMP.metal]];
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    parts.push([new BoxGeometry(0.03, 0.05, 0.03), place(x * plate.bolts, plate.height + 0.02, z * plate.bolts), STREET_LAMP.housing]);
  parts.push([new CylinderGeometry(top, base, height, sides, 1), place(0, height / 2), STREET_LAMP.metal]);
  const end = new Vector3(0, height + arm.rise, -arm.reach);
  const tip = lampHead();
  const curve = new QuadraticBezierCurve3(new Vector3(0, height - 0.35, 0), new Vector3(0, height + arm.rise * 1.1, 0), end);
  parts.push([new TubeGeometry(curve, arm.segments, arm.radius, 6), place(), STREET_LAMP.metal]);
  const z = tip.z;
  parts.push([
    new SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    place(0, end.y, z, 0.08, new Vector3(head.width, head.height * 2, head.length)),
    STREET_LAMP.housing,
  ]);
  const lens = new Mesh(
    new PlaneGeometry(head.width * 0.7, head.length * 0.75).applyMatrix4(place(0, end.y - 0.004, z, Math.PI / 2 + 0.08)),
    lampLens(),
  );
  lens.name = 'lamp-lens';
  lens.castShadow = false;
  const r = NIGHT_GLOW.pool.radius;
  const pool = new Mesh(new PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(0, NIGHT_GLOW.pool.lift, z), lampPool());
  pool.name = 'lamp-pool';
  pool.castShadow = false;
  pool.receiveShadow = false;
  pool.renderOrder = 1;
  return new Group().add(painted(parts), lens, pool);
}

function insulator(): Mesh {
  const { height, radius, sheds } = POWER_POLE.insulator;
  const profile: Vector2[] = [];
  for (let i = 0; i < sheds; i++) {
    const y = (height * (i + 0.5)) / (sheds + 0.5);
    profile.push(new Vector2(radius * (1 - i * 0.12), y), new Vector2(radius * 0.4, y + 0.012));
  }
  profile.push(new Vector2(0.001, height));
  const glaze = new MeshStandardMaterial({ color: POWER_POLE.porcelain, roughness: 0.25, metalness: 0 });
  glaze.name = 'pole:insulator';
  const mesh = new Mesh(new LatheGeometry(profile, POWER_POLE.insulator.sides), glaze);
  noShadow(mesh);
  return mesh;
}

export function powerPole(): Group {
  const { height, base, top, sides, arm, insulators, cable } = POWER_POLE;
  const g = new Group();
  const pole = new Mesh(
    new CylinderGeometry(top, base, height, sides, 1),
    textured(TEX.plasterWhite(), 1, height / 1.5, POWER_POLE.concrete),
  );
  pole.position.y = height / 2;
  g.add(pole);
  const steel = metal(POWER_POLE.metal);
  g.add(box(arm.size, arm.size, arm.length, steel, 0, arm.y, 0));
  for (const side of [-1, 1]) {
    const brace = box(0.035, 0.75, 0.035, steel, 0, arm.y - 0.3, side * 0.28);
    brace.rotation.x = side * 0.75;
    noShadow(brace);
    g.add(brace);
  }
  for (const z of insulators) {
    const pin = insulator();
    pin.position.set(0, arm.y + arm.size / 2, z);
    g.add(pin);
  }
  const clamp = new Mesh(new CylinderGeometry(top + 0.02, top + 0.02, cable.clamp, 8, 1, true), color(POWER_LINE.color));
  clamp.position.y = cable.y;
  const panel = POWER_POLE.box;
  const small = new Group().add(
    clamp,
    box(0.06, 0.06, 0.14, color(POWER_LINE.color), 0, cable.y, top + 0.06),
    box(panel.w, panel.h, panel.d, steel, 0, panel.y, top + panel.d / 2 + 0.03),
  );
  noShadow(small);
  return g.add(small);
}

function wire(length: number, y: number, z: number, radius: number, sag: number): Mesh {
  const points = wirePoints(length, y, sag, POWER_LINE.segments).map(([x, h]) => new Vector3(x, h, z));
  const mesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), POWER_LINE.segments, radius, 3), color(POWER_LINE.color));
  mesh.name = 'power:wire';
  noShadow(mesh);
  return mesh;
}

export function powerLine(length: number): Group {
  const { arm, insulators, insulator: pin, cable, top } = POWER_POLE;
  const g = new Group();
  const y = arm.y + arm.size / 2 + pin.height;
  for (const z of insulators) g.add(wire(length, y, z, POWER_LINE.wire, POWER_LINE.sag));
  g.add(wire(length, cable.y, top + 0.1, POWER_LINE.cable, POWER_LINE.sag * 1.3));
  return g;
}
