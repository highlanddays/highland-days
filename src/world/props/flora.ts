import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector2,
  type Object3D,
  type Texture,
} from 'three';
import { FLOWERS, POT } from '../../config/world';
import { flowerAtlasTexture } from '../../render/foliage';
import { keep } from '../../render/material';
import { filterTexture } from '../../render/look';
import { color } from './kit';
import { flowerCell, nearestFlowerCell } from './logic';

const textures = new Map<string, Texture>();
const materials = new Map<string, MeshLambertMaterial>();

function canvasTexture(key: string, size: number, paint: (g: CanvasRenderingContext2D, size: number) => void): Texture {
  const cached = textures.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas 2d tidak tersedia');
  paint(g, size);
  const texture = filterTexture(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

export function petalShades(hex: string): { light: string; base: string; dark: string } {
  const c = new Color(hex);
  const light = c.clone().lerp(new Color('#ffffff'), 0.35);
  const dark = c.clone().multiplyScalar(0.62);
  return { light: `#${light.getHexString()}`, base: `#${c.getHexString()}`, dark: `#${dark.getHexString()}` };
}

function flowerTexture(hex: string): Texture {
  return canvasTexture(`flower:${hex}`, 128, (g, size) => {
    const { light, base, dark } = petalShades(hex);
    const mid = size / 2;
    const petals = 5;
    for (let i = 0; i < petals; i++) {
      g.save();
      g.translate(mid, mid);
      g.rotate((i / petals) * Math.PI * 2);
      const grad = g.createLinearGradient(0, 0, 0, -mid * 0.95);
      grad.addColorStop(0, dark);
      grad.addColorStop(0.35, base);
      grad.addColorStop(1, light);
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(0, -mid * 0.48, mid * 0.26, mid * 0.46, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = dark;
      g.globalAlpha = 0.35;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, -mid * 0.1);
      g.lineTo(0, -mid * 0.8);
      g.stroke();
      g.restore();
    }
    const heart = g.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.2);
    heart.addColorStop(0, '#f6d35b');
    heart.addColorStop(1, '#b8862a');
    g.globalAlpha = 1;
    g.fillStyle = heart;
    g.beginPath();
    g.arc(mid, mid, mid * 0.18, 0, Math.PI * 2);
    g.fill();
  });
}

function clayTexture(): Texture {
  return canvasTexture('pot:clay', 128, (g, size) => {
    const [base, dark, light] = POT.clay;
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    let seed = 17;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() > 0.5 ? dark : light;
      g.globalAlpha = 0.08 + rnd() * 0.12;
      g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    g.globalAlpha = 0.25;
    g.fillStyle = dark;
    g.fillRect(0, size * 0.86, size, size * 0.14);
    g.globalAlpha = 1;
  });
}

export function flowerMaterial(hex: string): MeshLambertMaterial {
  const atlas = flowerAtlasTexture();
  const key = atlas ? 'photo' : hex;
  const cached = materials.get(key);
  if (cached) return cached;
  if (atlas) {
    const photo = keep(new MeshLambertMaterial({ map: atlas, alphaTest: FLOWERS.alphaTest, side: DoubleSide }));
    photo.name = 'flower:photo';
    materials.set(key, photo);
    return photo;
  }
  const cachedHex = materials.get(hex);
  if (cachedHex) return cachedHex;
  const created = keep(new MeshLambertMaterial({ map: flowerTexture(hex), alphaTest: 0.5, side: DoubleSide }));
  created.name = `flower:${hex}`;
  materials.set(hex, created);
  return created;
}

export function flowerHead(hex: string, size: number, stem: number, tilt: number, turn: number, stalk = true): Group {
  const g = new Group();
  const plane = new PlaneGeometry(size, size);
  if (flowerAtlasTexture()) {
    const [u0, v0] = flowerCell(nearestFlowerCell(hex));
    const uv = plane.getAttribute('uv');
    const cell = 1 / FLOWERS.atlas.grid;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * cell, v0 + uv.getY(i) * cell);
  }
  const head = new Mesh(plane, flowerMaterial(hex));
  head.rotation.set(-Math.PI / 2 + tilt, 0, turn);
  head.position.y = stem;
  g.add(head);
  if (stalk) {
    const stem3 = new Mesh(new CylinderGeometry(0.006, 0.008, stem, 3, 1, true), color('#4f7a34'));
    stem3.position.y = stem / 2;
    g.add(stem3);
  }
  noShadow(g);
  return g;
}

export function noShadow(root: Object3D): void {
  root.traverse((n) => (n.userData.shadow = false));
}

export function potProfile(): Vector2[] {
  const { height, bottom, top, lip } = POT;
  return [
    new Vector2(0, 0),
    new Vector2(bottom, 0),
    new Vector2(bottom + (top - bottom) * 0.55, height * 0.55),
    new Vector2(top - lip * 0.4, height - lip * 1.6),
    new Vector2(top + lip, height - lip * 1.4),
    new Vector2(top + lip, height),
    new Vector2(top - lip * 0.5, height),
    new Vector2(top - lip * 0.6, height - lip * 1.2),
  ];
}

export function potBody(): Group {
  const g = new Group();
  const clay = new MeshStandardMaterial({ map: clayTexture(), roughness: 0.88, metalness: 0 });
  clay.name = 'pot:clay';
  g.add(new Mesh(new LatheGeometry(potProfile(), POT.segments), clay));
  const soil = new Mesh(new CircleGeometry(POT.top - POT.lip * 0.6, POT.segments), color(POT.soil));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = POT.height - POT.lip * 1.5;
  g.add(soil);
  return g;
}
