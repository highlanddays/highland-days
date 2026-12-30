import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { POS_RONDA, WARUNG } from '../../config/world';
import { keep } from '../../render/material';
import { glass } from './buildings';
import { box, color, textured, texturedBox } from './kit';
import { TEX } from './textures';
import { lettering } from './signs';

const WOOD = '#6b4223';
const IRON = '#3b3f45';
let cardMaterial: MeshLambertMaterial | null = null;

export interface Card {
  hex: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tilt?: number;
}

export function colorCards(list: readonly Card[], depth: number): Mesh {
  const parts = list.map(({ hex, x, y, w, h, tilt = 0 }) => {
    const geometry = new BoxGeometry(w, h, depth).toNonIndexed();
    geometry.rotateZ(tilt);
    geometry.translate(x, y, 0);
    const c = new Color(hex);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
    return geometry;
  });
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  cardMaterial ??= keep(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  cardMaterial.name = 'color-cards';
  return new Mesh(merged, cardMaterial);
}

const strips = (colors: readonly string[], w: number, h: number, span: number): Mesh =>
  colorCards(
    colors.map((hex, i) => ({ hex, x: -span / 2 + (i * span) / Math.max(1, colors.length - 1), y: 0, w, h })),
    0.012,
  );

function pole(radius: number, length: number, material: Material, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y'): Mesh {
  const mesh = new Mesh(new CylinderGeometry(radius, radius * 1.08, length, 8), material);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, axis === 'y' ? y + length / 2 : y, z);
  return mesh;
}

function gableRoof(g: Group, w: number, d: number, rise: number, y: number, tint: string, ridge: Material): void {
  const half = d / 2;
  const slope = Math.hypot(half, rise);
  const angle = Math.atan2(rise, half);
  for (const sign of [1, -1]) {
    const slab = texturedBox(w, 0.1, slope, TEX.roofGray(), 0.6, 0, y + rise / 2, (sign * half) / 2, tint);
    slab.rotation.x = sign * angle;
    g.add(slab);
  }
  const top = pole(0.09, w + 0.06, ridge, 0, y + rise + 0.03, 0, 'x');
  top.name = 'bubungan-bambu';
  g.add(top);
}

export function posRonda(): Group {
  const { w, d, floor, post, plinth, roof } = POS_RONDA;
  const g = new Group();
  g.name = 'pos-ronda';
  const culm = textured(TEX.bambooCulm(), 1, 3);
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * (w / 2 - 0.1), sz * (d / 2 - 0.1)] as const));
  for (const [x, z] of corners)
    g.add(texturedBox(0.28, plinth, 0.28, TEX.andesite(), 1.6, x, plinth / 2, z), pole(0.065, post, culm, x, plinth, z));
  for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) g.add(pole(0.05, w - 0.1, culm, 0, floor - 0.06, z, 'x'));
  g.add(texturedBox(w - 0.1, 0.06, d - 0.1, TEX.planks(), 1.4, 0, floor, 0));
  for (const y of POS_RONDA.rails) {
    g.add(pole(0.04, w - 0.2, culm, 0, floor + y, -d / 2 + 0.1, 'x'));
    for (const side of [-1, 1]) g.add(pole(0.04, d - 0.2, culm, side * (w / 2 - 0.1), floor + y, 0, 'z'));
  }
  const eave = plinth + post;
  gableRoof(g, w + roof.over * 2, d + roof.over * 2, roof.rise, eave, roof.color, culm);
  const x = w / 2 - 0.45;
  const drum = new Mesh(new CylinderGeometry(0.08, 0.08, 0.55, 8), culm);
  drum.position.set(x, eave - 0.55, d / 2 - 0.05);
  drum.name = 'kentongan';
  g.add(
    drum,
    box(0.02, 0.36, 0.03, color(WOOD), x, eave - 0.55, d / 2 + 0.03),
    box(0.015, 0.25, 0.015, color(WOOD), x, eave - 0.15, d / 2 - 0.05),
  );
  return g;
}

export function warung(label = ''): Group {
  const { w, d, h, base, counter, roof, sachets, sign } = WARUNG;
  const g = new Group();
  g.name = 'warung';
  const frame = color(WOOD);
  g.add(texturedBox(w + 0.2, base, d + 0.2, TEX.stone(), 1.2, 0, base / 2, 0));
  g.add(texturedBox(w, h, 0.06, TEX.bamboo(), 1.1, 0, base + h / 2, -d / 2));
  for (const side of [-1, 1]) g.add(texturedBox(0.06, h, d - 0.07, TEX.bamboo(), 1.1, side * (w / 2), base + h / 2, -0.005));
  const shelf = base + counter;
  const z = d / 2 - 0.2;
  g.add(texturedBox(w, counter, 0.4, TEX.planks(), 1.4, 0, base + counter / 2, z));
  g.add(texturedBox(w + 0.1, 0.05, 0.55, TEX.planks(), 1.4, 0, shelf + 0.025, z));
  const display = box(w * 0.45, 0.42, 0.4, glass(), -w * 0.2, shelf + 0.26, z);
  display.name = 'etalase';
  g.add(display, box(w * 0.45 + 0.04, 0.03, 0.42, color('#d9d3c6'), -w * 0.2, shelf + 0.48, z));
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) g.add(box(0.08, h - 0.08, 0.08, frame, x, base + (h - 0.08) / 2, d / 2));
  for (const side of [-1, 1]) g.add(box(0.06, roof.rise, 0.06, frame, side * (w / 2), base + h + roof.rise / 2, -d / 2));
  g.add(box(w, 0.08, 0.08, frame, 0, base + h - 0.04, d / 2));
  const front = base + h + 0.05;
  const run = d + roof.over;
  const sheet = texturedBox(w + roof.over, 0.05, Math.hypot(run, roof.rise), TEX.zinc(), 0.8, 0, front + roof.rise / 2, roof.over / 2);
  sheet.rotation.x = Math.atan2(roof.rise, run);
  sheet.name = 'atap-seng';
  g.add(sheet);
  const hanging = strips(sachets, 0.14, 0.62, w - 0.7);
  hanging.position.set(0, base + h - 0.4, d / 2 + 0.06);
  hanging.name = 'renteng';
  g.add(hanging);
  g.add(texturedBox(w * 0.8, 0.06, 0.32, TEX.planks(), 1.4, 0, 0.45, d / 2 + 0.55));
  for (const x of [-w * 0.35, w * 0.35]) g.add(box(0.06, 0.42, 0.28, color(IRON), x, 0.21, d / 2 + 0.55));
  if (label) {
    const words = lettering(label, { background: sign.background, ink: sign.ink, border: sign.ink }, sign.height, w * 0.8);
    const y = front - words.height / 2 - 0.03;
    const z = d / 2 + roof.over + 0.04;
    const board = box(words.width, words.height, 0.04, color(sign.background), 0, y, z);
    board.name = 'papan-warung';
    words.mesh.position.set(0, y, z + 0.022);
    g.add(board, words.mesh);
  }
  return g;
}
