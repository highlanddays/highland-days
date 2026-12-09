import { ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, SphereGeometry } from 'three';
import { DOOR_STEP, STAIRS, TEA_ROW } from '../../config/world';
import { box, color, textured, texturedBox } from './kit';
import { TEX } from './textures';

function windowUnit(x: number, y: number, z: number, faceZ: number): Group {
  const g = new Group();
  g.add(box(1.1, 1.1, 0.12, textured(TEX.window()), 0, 0, 0));
  g.add(box(1.3, 0.12, 0.2, color(0xf3ead6), 0, 0.6, 0.02), box(1.3, 0.12, 0.2, color(0xf3ead6), 0, -0.6, 0.02));
  g.add(box(0.5, 1.1, 0.08, textured(TEX.shutter()), -0.85, 0, 0.04), box(0.5, 1.1, 0.08, textured(TEX.shutter()), 0.85, 0, 0.04));
  g.add(texturedBox(1.3, 0.3, 0.35, TEX.planks(), 1.5, 0, -0.8, 0.2));
  for (const [fx, c] of [
    [-0.45, 0xe04a5a],
    [-0.15, 0xf2c94c],
    [0.15, 0xf6f0ff],
    [0.45, 0xe04a5a],
  ] as const) {
    g.add(box(0.18, 0.18, 0.18, color(c), fx, -0.55, 0.25), box(0.14, 0.14, 0.14, color(0x3f8f4a), fx, -0.68, 0.32));
  }
  g.position.set(x, y, z);
  g.rotation.y = faceZ < 0 ? Math.PI : 0;
  return g;
}

function gable(depth: number, rise: number): ShapeGeometry {
  const s = new Shape();
  s.moveTo(-depth / 2, 0);
  s.lineTo(depth / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  return new ShapeGeometry(s);
}

export function farmhouse(): Group {
  const g = new Group();
  const W = 6;
  const D = 4.6;
  const base = 0.45;
  const wallH = 2.7;
  const top = base + wallH;
  const rise = 1.6;
  const over = 0.3;
  const slope = rise / (D / 2);
  g.add(texturedBox(W + 0.3, base, D + 0.3, TEX.stone(), 1.2, 0, base / 2, 0));
  g.add(texturedBox(W, wallH, D, TEX.planks(), 1.1, 0, base + wallH / 2, 0));
  const wallMat = textured(TEX.planks(), D * 1.1, rise * 1.1, undefined, DoubleSide);
  for (const x of [-W / 2, W / 2]) {
    const end = new Mesh(gable(D, rise), wallMat);
    end.position.set(x, top, 0);
    end.rotation.y = Math.PI / 2;
    g.add(end);
  }
  const halfSpan = D / 2 + over;
  const eaveDrop = slope * over;
  const length = Math.hypot(halfSpan, rise + eaveDrop);
  const angle = Math.atan(slope);
  for (const sign of [1, -1]) {
    const slab = texturedBox(W + over * 2, 0.16, length, TEX.roofTiles(), 1, 0, top + (rise - eaveDrop) / 2, (sign * halfSpan) / 2);
    slab.rotation.x = sign * angle;
    g.add(slab);
  }
  g.add(box(W + over * 2 + 0.1, 0.22, 0.3, color(0x8e2f2a), 0, top + rise + 0.05, 0));
  g.add(texturedBox(0.7, 1.8, 0.7, TEX.stone(), 1.4, W / 2 - 1.3, top + rise * 0.55 + 0.6, -0.8));
  g.add(box(0.85, 0.15, 0.85, color(0x6a6672), W / 2 - 1.3, top + rise * 0.55 + 1.55, -0.8));
  const front = D / 2 + 0.06;
  g.add(box(1.4, 2.2, 0.16, color(0x5a341b), 0, base + 1.1, front - 0.02));
  g.add(box(1.1, 2, 0.1, textured(TEX.door()), 0, base + 1, front + 0.04));
  const step = DOOR_STEP.farmhouse;
  g.add(texturedBox(step.w, step.h, step.d, TEX.stone(), 1.6, 0, step.h / 2, D / 2 + step.gap + step.d / 2));
  g.add(windowUnit(-1.95, base + 1.5, front, 1), windowUnit(1.95, base + 1.5, front, 1), windowUnit(-1.2, base + 1.5, -front, -1));
  g.add(box(0.22, 0.32, 0.22, new MeshBasicMaterial({ color: 0xffd27a }), -0.95, base + 2.05, front + 0.1));
  g.add(box(0.3, 0.06, 0.3, color(0x3b2a20), -0.95, base + 2.24, front + 0.1));
  const barrel = new Mesh(new CylinderGeometry(0.38, 0.38, 0.8, 8), textured(TEX.planks(), 2, 1));
  barrel.position.set(2.6, base + 0.4 - 0.45, front + 0.7);
  g.add(barrel);
  return g;
}

const STAIR_TURN = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 } as const;

export function stairs(w: number, d: number, dir: keyof typeof STAIR_TURN, rise: number): Group {
  const along = dir === 'n' || dir === 's';
  const width = along ? w : d;
  const length = along ? d : w;
  const { footing: sink, perMeter, nosing, slab, jitter, density } = STAIRS;
  const count = Math.max(2, Math.round(rise * perMeter));
  const stepH = rise / count;
  const stepL = length / count;
  const inner = new Group();
  for (let i = 0; i < count; i++) {
    const top = (i + 1) * stepH;
    const front = length / 2 - i * stepL;
    const shift = (((i * 7.31 + 0.37) % 1) * 2 - 1) * jitter;
    inner.add(
      texturedBox(
        width,
        top - slab + sink,
        length - i * stepL,
        TEX.andesite(),
        density,
        0,
        (top - slab - sink) / 2,
        (-i * stepL) / 2,
        '#dcdcd8',
      ),
    );
    const tread = texturedBox(
      width + 0.02,
      slab,
      stepL + nosing,
      TEX.andesite(),
      density,
      shift,
      top - slab / 2 + Math.abs(shift) * 0.3,
      front - (stepL - nosing) / 2,
    );
    tread.rotation.y = shift;
    tread.userData.shadow = false;
    inner.add(tread);
  }
  inner.rotation.y = STAIR_TURN[dir];
  return new Group().add(inner);
}

export function teaRow(length: number): Group {
  const g = new Group();
  const count = Math.max(1, Math.round(length / TEA_ROW.blob));
  const step = length / count;
  const leaves = textured(TEX.leaves(), count, 1, TEA_ROW.tint);
  for (let i = 0; i < count; i++) {
    const blob = new Mesh(new SphereGeometry(0.5, 10, 6), leaves);
    blob.scale.set(step * 1.3, TEA_ROW.height * (1 + (((i * 37) % 5) - 2) * TEA_ROW.jitter), TEA_ROW.width);
    blob.position.set(-length / 2 + step * (i + 0.5), TEA_ROW.lift, 0);
    g.add(blob);
  }
  return g;
}

export function strawberryPlot(cols: number, rows: number): Group {
  const g = new Group();
  g.add(texturedBox(cols * 1.1, 0.22, rows * 1.1, TEX.soil(), 1.2, 0, 0.11, 0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * 1.1;
      const z = (r - (rows - 1) / 2) * 1.1;
      for (const [lx, lz] of [
        [-0.18, 0],
        [0.18, 0.05],
        [0, -0.18],
      ] as const) {
        const leaf = new Mesh(new ConeGeometry(0.2, 0.3, 4), color(0x3f8f4a));
        leaf.position.set(x + lx, 0.38, z + lz);
        g.add(leaf);
      }
      g.add(box(0.2, 0.2, 0.2, color(0xe04a5a), x + 0.12, 0.32, z + 0.16), box(0.16, 0.16, 0.16, color(0xe04a5a), x - 0.14, 0.3, z + 0.1));
    }
  return g;
}
