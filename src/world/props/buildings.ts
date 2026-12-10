import { NIGHT_GLOW } from '../../config/lighting';
import { markGlow } from '../../render/glow';
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  Shape,
  ShapeGeometry,
  MeshStandardMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from 'three';
import { DOOR_STEP, SHOP_SIGNS, type ShopSignStyle } from '../../config/world';
import { box, color, metal, textured, texturedBox } from './kit';
import { frontWindowXs, type FacadeParts } from './logic';
import { shopSign } from './signs';
import { TEX, awning, repeated } from './textures';

export const WALLS = ['planks', 'plaster', 'brick', 'bamboo'] as const;
export const ROOFS = ['gable', 'hip', 'flat', 'julang'] as const;
export const JULANG = { pitch: 0.58, wing: 1.05, flare: 0.42, scissors: 0.95, tilt: 0.55 } as const;

export interface BuildingSpec {
  w: number;
  d: number;
  floors: number;
  wall: (typeof WALLS)[number];
  wallColor: string;
  roof: (typeof ROOFS)[number];
  roofColor: string;
  zinc: boolean;
  trim: string;
  doorColor: string;
  doorX: number;
  windows: number;
  shutters: string;
  awning: string;
  sign: string;
  signColor: string;
  signStyle: ShopSignStyle;
  porch: boolean;
  bars: boolean;
  ac: boolean;
}

export const DEFAULT_BUILDING: BuildingSpec = {
  w: 5,
  d: 4,
  floors: 1,
  wall: 'plaster',
  wallColor: '#f3e2bf',
  roof: 'gable',
  roofColor: '#c9473d',
  zinc: false,
  trim: '#f3ead6',
  doorColor: '#7a4a28',
  doorX: 0,
  windows: 2,
  shutters: '',
  awning: '',
  sign: '',
  signColor: '#2f5d50',
  signStyle: 'board',
  porch: false,
  bars: false,
  ac: false,
};

const FLOOR_H = 2.4;
const BASE_H = 0.3;
const WALL_TEX: Record<BuildingSpec['wall'], () => Texture> = {
  planks: TEX.planks,
  plaster: TEX.plasterWhite,
  brick: TEX.brick,
  bamboo: TEX.bamboo,
};

function hipGeometry(w: number, d: number, rise: number): BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const ridge = Math.max(0, hw - hd);
  const pos: number[] = [];
  const uv: number[] = [];
  const slope = Math.hypot(hd, rise);
  const tri = (pts: [number, number, number][]) => {
    for (const [x, y, z] of pts) {
      pos.push(x, y, z);
      uv.push(x + z * 0.3, ((rise - y) / rise) * slope);
    }
  };
  const f0: [number, number, number] = [-hw, 0, hd];
  const f1: [number, number, number] = [hw, 0, hd];
  const b0: [number, number, number] = [hw, 0, -hd];
  const b1: [number, number, number] = [-hw, 0, -hd];
  const r0: [number, number, number] = [-ridge, rise, 0];
  const r1: [number, number, number] = [ridge, rise, 0];
  tri([f0, f1, r1]);
  tri([f0, r1, r0]);
  tri([b0, b1, r0]);
  tri([b0, r0, r1]);
  tri([f1, b0, r1]);
  tri([b1, f0, r0]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function gableEnd(d: number, rise: number): ShapeGeometry {
  const s = new Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  return new ShapeGeometry(s);
}

export const WINDOW = { w: 1, h: 1.05, frame: 0.07, depth: 0.16, transom: 0.28, glass: 0.02, bar: 0.05, nako: 3, tilt: 0.45 } as const;
export const DOOR = { w: 0.92, h: 1.95, frame: 0.08, depth: 0.16, panels: [2, 3], handle: '#c9a54a' } as const;
export const SHUTTER = { x: 0.8, w: 0.45 } as const;
export const METER = { offset: 0.78, w: 0.28, h: 0.38, y: 1.45 } as const;
export const FACADE: FacadeParts = {
  doorHalf: DOOR.w / 2 + DOOR.frame,
  windowHalf: WINDOW.w / 2 + WINDOW.frame + 0.06,
  shutterHalf: SHUTTER.x + SHUTTER.w / 2,
  meter: { offset: METER.offset, half: METER.w / 2 },
  gap: 0.12,
  edge: 0.15,
};
export const ROOF_CAP = { radius: 0.13, segments: 10 } as const;
const GUTTER = '#9aa0a6';

let glassShared: MeshStandardMaterial | null = null;

export function glass(): MeshStandardMaterial {
  if (glassShared) return glassShared;
  glassShared = markGlow(new MeshStandardMaterial({ color: new Color('#5d7784'), roughness: 0.08, metalness: 0.45 }), NIGHT_GLOW.window);
  glassShared.name = 'glass';
  return glassShared;
}

export const darker = (hex: string, k: number) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;

export function windowUnit(spec: Pick<BuildingSpec, 'trim' | 'bars' | 'shutters'>): Group {
  const g = new Group();
  g.name = 'window';
  const { w, h, frame: f, depth, transom, bar } = WINDOW;
  const trim = color(spec.trim);
  const ty = h / 2 - transom;
  g.add(box(w, h, 0.02, glass(), 0, 0, WINDOW.glass));
  g.add(box(w + f * 2, f, depth, trim, 0, h / 2 + f / 2, 0));
  for (const side of [-1, 1]) g.add(box(f, h, depth, trim, (side * (w + f)) / 2, 0, 0));
  g.add(box(w + f * 2 + 0.12, 0.06, 0.24, trim, 0, -h / 2 - 0.03, 0.04));
  g.add(box(w + f, bar, 0.06, trim, 0, ty, 0.03));
  g.add(box(bar, ty - bar / 2 + h / 2, 0.06, trim, 0, (ty - bar / 2 - h / 2) / 2, 0.03));
  for (const x of [-w / 6, w / 6]) g.add(box(0.03, transom + f / 2, 0.04, trim, x, h / 2 - transom / 2 + f / 4, 0.034));
  const slat = (transom - bar / 2) / WINDOW.nako;
  for (let i = 0; i < WINDOW.nako; i++) {
    const louvre = box(w - 0.02, slat + 0.02, 0.008, glass(), 0, ty + bar / 2 + slat * (i + 0.5), 0.055);
    louvre.rotation.x = -WINDOW.tilt;
    louvre.name = 'nako';
    g.add(louvre);
  }
  if (spec.bars) {
    for (const x of [-0.3, -0.1, 0.1, 0.3]) g.add(box(0.03, h - 0.04, 0.03, color('#2f2a28'), x, 0, 0.1));
    g.add(box(w - 0.04, 0.03, 0.03, color('#2f2a28'), 0, -0.1, 0.11));
  }
  if (spec.shutters)
    for (const x of [-SHUTTER.x, SHUTTER.x]) g.add(box(SHUTTER.w, h, 0.06, textured(TEX.shutter(), 1, 1, spec.shutters), x, 0, 0.02));
  return g;
}

export function doorUnit(doorColor: string, trimColor: string): Group {
  const g = new Group();
  g.name = 'door';
  const { w, h, frame: f, depth } = DOOR;
  const trim = color(trimColor);
  const [cols, rows] = DOOR.panels;
  g.add(box(w, h, 0.05, color(doorColor), 0, h / 2 + 0.02, 0.03));
  const pw = (w - 0.12 * (cols + 1) + 0.12) / cols - 0.06;
  const ph = (h - 0.14 * (rows + 1)) / rows;
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++)
      g.add(box(pw, ph, 0.025, color(doorColor), (c - (cols - 1) / 2) * (pw + 0.12), 0.02 + 0.14 + ph / 2 + r * (ph + 0.14), 0.065));
  const handle = metal(DOOR.handle, 0.3, 0.9);
  g.add(box(0.045, 0.18, 0.012, handle, w / 2 - 0.1, 1.0, 0.06), box(0.12, 0.028, 0.045, handle, w / 2 - 0.13, 1.03, 0.085));
  for (const side of [-1, 1]) g.add(box(f, h + 0.06, depth, trim, (side * (w + f)) / 2, (h + 0.06) / 2, 0.02));
  g.add(box(w + f * 2, f, depth, trim, 0, h + 0.06 + f / 2, 0.02));
  return g;
}

const AXIS = new Vector3(0, 1, 0);

export function roofCap(from: Vector3, to: Vector3, hex: string): Mesh {
  const dir = to.clone().sub(from);
  const length = dir.length();
  const cap = new Mesh(new CylinderGeometry(ROOF_CAP.radius, ROOF_CAP.radius, length, ROOF_CAP.segments, 1, false), metal(hex, 0.75, 0));
  cap.quaternion.copy(new Quaternion().setFromUnitVectors(AXIS, dir.normalize()));
  cap.position.copy(from).add(to).multiplyScalar(0.5);
  cap.name = 'roof-cap';
  return cap;
}

function pipe(length: number, radius: number, x: number, y: number, z: number, along: 'x' | 'y'): Mesh {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 8), metal(GUTTER, 0.5, 0.3));
  if (along === 'x') mesh.rotation.z = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function eaves(g: Group, spec: BuildingSpec, w: number, d: number, y: number, sides: boolean): void {
  for (const z of [-d / 2, d / 2]) g.add(box(sides ? w + 0.06 : w, 0.2, 0.06, color(spec.trim), 0, y, z));
  if (sides) for (const x of [-w / 2, w / 2]) g.add(box(0.06, 0.2, d - 0.06, color(spec.trim), x, y, 0));
  if (spec.zinc) return;
  g.add(pipe(w, 0.07, 0, y - 0.13, d / 2 + 0.09, 'x'));
  g.add(pipe(y - 0.12, 0.045, w / 2 - 0.2, (y - 0.12) / 2, d / 2 + 0.09, 'y'));
}

function roof(spec: BuildingSpec, top: number): Group {
  const g = new Group();
  const tex = spec.zinc ? TEX.zinc() : TEX.roofGray();
  const tint = spec.zinc ? undefined : spec.roofColor;
  const over = 0.35;
  const W = spec.w + over * 2;
  const D = spec.d + over * 2;
  if (spec.roof === 'flat') {
    g.add(texturedBox(W - 0.4, 0.2, D - 0.4, TEX.plasterWhite(), 1, 0, top + 0.1, 0, spec.wallColor));
    for (const [w, d, x, z] of [
      [W - 0.4, 0.2, 0, (D - 0.6) / 2],
      [W - 0.4, 0.2, 0, -(D - 0.6) / 2],
      [0.2, D - 0.8, (W - 0.6) / 2, 0],
      [0.2, D - 0.8, -(W - 0.6) / 2, 0],
    ] as const)
      g.add(box(w, 0.4, d, color(spec.roofColor), x, top + 0.4, z));
    const tank = new Mesh(new CylinderGeometry(0.45, 0.45, 0.9, 10), color('#3f7fc4'));
    tank.position.set(spec.w / 2 - 1, top + 0.9, -spec.d / 2 + 1);
    g.add(tank, box(1.1, 0.25, 1.1, color('#8a8f94'), spec.w / 2 - 1, top + 0.32, -spec.d / 2 + 1));
    return g;
  }
  const julang = spec.roof === 'julang';
  const rise = julang ? Math.min(3, spec.d * JULANG.pitch) : Math.min(2.2, spec.d * 0.42);
  if (spec.roof === 'hip') {
    const mesh = new Mesh(hipGeometry(W, D, rise), textured(tex, 0.6, 0.6, tint, DoubleSide));
    mesh.position.y = top - 0.05;
    g.add(mesh);
    eaves(g, spec, W, D, top - 0.08, true);
    const ridge = Math.max(0, W / 2 - D / 2);
    const y0 = top - 0.05;
    const peak = y0 + rise + 0.02;
    const capColor = darker(spec.roofColor, 0.9);
    if (ridge > 0.05) g.add(roofCap(new Vector3(-ridge - 0.05, peak, 0), new Vector3(ridge + 0.05, peak, 0), capColor));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        g.add(roofCap(new Vector3((sx * W) / 2, y0 + 0.02, (sz * D) / 2), new Vector3(sx * ridge, peak, 0), capColor));
    return g;
  }
  const half = D / 2;
  const slope = Math.hypot(half, rise);
  const angle = Math.atan2(rise, half);
  for (const sign of [1, -1]) {
    const slab = texturedBox(W, 0.14, slope, tex, 0.6, 0, top + rise / 2, (sign * half) / 2, tint);
    slab.rotation.x = sign * angle;
    g.add(slab);
  }
  if (spec.zinc) g.add(box(W + 0.05, 0.18, 0.26, color('#858c91'), 0, top + rise + 0.02, 0));
  else
    g.add(
      roofCap(
        new Vector3(-W / 2 - 0.03, top + rise + 0.04, 0),
        new Vector3(W / 2 + 0.03, top + rise + 0.04, 0),
        darker(spec.roofColor, 0.9),
      ),
    );
  if (julang) {
    const flare = angle * JULANG.flare;
    const { wing } = JULANG;
    for (const sign of [1, -1]) {
      const slab = texturedBox(
        W,
        0.12,
        wing,
        tex,
        0.6,
        0,
        top - (wing / 2) * Math.sin(flare),
        sign * (half + (wing / 2) * Math.cos(flare) - 0.05),
        tint,
      );
      slab.rotation.x = sign * flare;
      slab.name = 'julang-wing';
      g.add(slab);
    }
    const reach = wing * Math.cos(flare);
    eaves(g, spec, W, D + reach * 2 - 0.1, top - wing * Math.sin(flare) - 0.04, false);
    const wood = color(spec.doorColor);
    for (const x of [-W / 2 - 0.04, W / 2 + 0.04])
      for (const lean of [-1, 1]) {
        const blade = box(0.07, JULANG.scissors, 0.09, wood, x, top + rise + JULANG.scissors * 0.22, lean * 0.12);
        blade.rotation.x = lean * JULANG.tilt;
        blade.name = 'capit-gunting';
        g.add(blade);
      }
  } else eaves(g, spec, W, D, top - 0.04, false);
  const endMat = textured(
    WALL_TEX[spec.wall](),
    spec.d * 0.8,
    rise * 0.8,
    spec.wall === 'plaster' ? spec.wallColor : undefined,
    DoubleSide,
  );
  for (const x of [-spec.w / 2, spec.w / 2]) {
    const end = new Mesh(gableEnd(spec.d, rise * (spec.d / D)), endMat);
    end.position.set(x, top, 0);
    end.rotation.y = Math.PI / 2;
    g.add(end);
  }
  return g;
}

export function building(input: Partial<BuildingSpec> = {}): Group {
  const spec = { ...DEFAULT_BUILDING, ...input };
  const g = new Group();
  const wallH = spec.floors * FLOOR_H;
  const top = BASE_H + wallH;
  const front = spec.d / 2;
  const wallTint = spec.wall === 'plaster' ? spec.wallColor : undefined;
  g.add(texturedBox(spec.w + 0.2, BASE_H, spec.d + 0.2, TEX.stone(), 1.2, 0, BASE_H / 2, 0));
  g.add(texturedBox(spec.w, wallH, spec.d, WALL_TEX[spec.wall](), 0.9, 0, BASE_H + wallH / 2, 0, wallTint));
  if (spec.floors > 1) g.add(box(spec.w + 0.08, 0.16, spec.d + 0.08, color(spec.trim), 0, BASE_H + FLOOR_H, 0));
  g.add(roof(spec, top));
  const door = doorUnit(spec.doorColor, spec.trim);
  door.position.set(spec.doorX, BASE_H, front);
  g.add(door);
  const step = DOOR_STEP.building;
  g.add(texturedBox(step.w, step.h, step.d, TEX.stone(), 1.5, spec.doorX, step.h / 2, front + step.gap + step.d / 2));
  const house = !spec.awning && (spec.wall === 'plaster' || spec.wall === 'brick');
  const layout = (door: boolean) =>
    frontWindowXs(spec.w, spec.windows, spec.doorX, FACADE, { shutters: spec.shutters !== '', meter: house, door });
  const ground = layout(true);
  for (let floor = 0; floor < spec.floors; floor++)
    for (const x of floor === 0 ? ground : layout(false)) {
      const win = windowUnit(spec);
      win.position.set(x, BASE_H + floor * FLOOR_H + 1.35, front + 0.05);
      g.add(win);
    }
  for (const side of [-1, 1])
    for (let floor = 0; floor < spec.floors; floor++) {
      const win = windowUnit(spec);
      win.position.set(side * (spec.w / 2 + 0.05), BASE_H + floor * FLOOR_H + 1.35, 0);
      win.rotation.y = side * (Math.PI / 2);
      g.add(win);
    }
  if (house) {
    g.add(box(1, 0.22, 0.06, textured(TEX.roster(), 2, 0.5), spec.doorX, BASE_H + 2.22, front + 0.03));
    for (const x of ground) g.add(box(0.9, 0.2, 0.06, textured(TEX.roster(), 2, 0.5), x, BASE_H + 2.12, front + 0.03));
    const meter = box(METER.w, METER.h, 0.12, color('#d9d6cc'), spec.doorX + METER.offset, BASE_H + METER.y, front + 0.06);
    meter.name = 'meter';
    g.add(meter, box(0.18, 0.12, 0.02, color('#2f3a3f'), spec.doorX + METER.offset, BASE_H + METER.y + 0.05, front + 0.13));
  }
  if (house && !spec.porch) {
    g.add(box(1.6, 0.08, 0.75, color('#d8d2c4'), spec.doorX, BASE_H + 2.4, front + 0.38));
    for (const x of [-0.75, 0.75]) g.add(box(0.06, 0.25, 0.06, color('#b5afa2'), spec.doorX + x, BASE_H + 2.3, front + 0.7));
  }
  if (spec.ac) {
    const y = BASE_H + (spec.floors - 1) * FLOOR_H + 1.58;
    g.add(box(0.3, 0.55, 0.8, color('#ecebe6'), spec.w / 2 + 0.16, y, -spec.d / 4));
    const fan = new Mesh(new CylinderGeometry(0.2, 0.2, 0.02, 10), color('#4a4f55'));
    fan.rotation.z = Math.PI / 2;
    fan.position.set(spec.w / 2 + 0.32, y, -spec.d / 4 + 0.1);
    g.add(fan, box(0.05, 0.05, 0.6, color('#ecebe6'), spec.w / 2 + 0.05, y + 0.45, -spec.d / 4 + 0.4));
  }
  if (spec.porch) {
    g.add(
      texturedBox(spec.w, DOOR_STEP.porch.h, DOOR_STEP.porch.d, TEX.planks(), 1, 0, DOOR_STEP.porch.h / 2, front + DOOR_STEP.porch.d / 2),
    );
    for (const x of [-spec.w / 2 + 0.2, spec.w / 2 - 0.2]) g.add(box(0.18, 2.3, 0.18, color(spec.trim), x, 1.25, front + 1.45));
    g.add(
      texturedBox(
        spec.w + 0.3,
        0.12,
        1.9,
        spec.zinc ? TEX.zinc() : TEX.roofGray(),
        0.7,
        0,
        2.45,
        front + 0.85,
        spec.zinc ? undefined : spec.roofColor,
      ),
    );
  }
  if (spec.awning) {
    const shade = box(
      spec.w * 0.9,
      0.08,
      1.3,
      new MeshLambertMaterial({ map: repeated(awning(spec.awning, '#fff7e6'), spec.w * 0.9, 1) }),
      0,
      BASE_H + 2.35,
      front + 0.6,
    );
    shade.rotation.x = 0.28;
    g.add(shade);
  }
  if (spec.sign) {
    const sign = shopSign(spec.sign, spec.signStyle, spec.signColor, spec.w - 0.4);
    const y = spec.awning ? BASE_H + 2.5 : spec.floors > 1 ? BASE_H + FLOOR_H + 0.35 : top + 0.35;
    const z = front + (spec.awning ? 1.22 : spec.floors > 1 ? 0.06 : 0.3);
    sign.position.set(spec.doorX, y, z + 0.12);
    sign.rotation.x = -SHOP_SIGNS.lean;
    g.add(sign);
  }
  return g;
}
