import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, type Material } from 'three';
import { CART } from '../../config/world';
import { filterTexture } from '../../render/look';
import { asset, assetReady, fit } from './assets';
import { menuFontSize } from './logic';

const menus = new Map<string, MeshStandardMaterial>();

export function menuTexture(label: string, ink: string): CanvasTexture {
  const { size, source, glass, outline, stroke, fill, room, turn, flip, font, regions } = CART.menu;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas 2d tidak tersedia');
  g.fillStyle = glass;
  g.fillRect(0, 0, size, size);
  const k = size / source;
  const face = (px: number) => `${String(font.weight)} ${px.toFixed(1)}px ${font.family}`;
  for (const r of regions) {
    if (!label) continue;
    g.save();
    g.translate((r.x + r.w / 2) * k, (r.y + r.h / 2) * k);
    g.rotate(turn);
    g.scale(flip, 1);
    g.font = face(100);
    const px = menuFontSize(g.measureText(label).width / 100, r.h * k, r.w * k, fill, room);
    g.font = face(px);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = px * stroke;
    g.strokeStyle = outline;
    g.fillStyle = ink;
    g.strokeText(label, 0, 0);
    g.fillText(label, 0, 0);
    g.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.name = 'tulisan-gerobak';
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  filterTexture(texture);
  return texture;
}

function menuGlass(source: Material, label: string, ink: string): Material {
  if (!(source instanceof MeshStandardMaterial)) return source;
  const key = `${label}|${ink}`;
  const cached = menus.get(key);
  if (cached) return cached;
  const glass = source.clone();
  glass.map = menuTexture(label, ink);
  glass.transparent = true;
  glass.depthWrite = false;
  glass.name = 'kaca-gerobak';
  glass.userData.shared = true;
  menus.set(key, glass);
  return glass;
}

export function gerobak(label = '', ink: string = CART.menu.ink, size: number = CART.height, axis: 'y' | 'xz' = 'y'): Group {
  const g = new Group();
  g.name = 'gerobak';
  if (!assetReady(CART.file)) return g;
  const model = fit(asset(CART.file), size, axis);
  model.rotation.y = CART.yaw;
  model.traverse((node) => {
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return;
    const name = (node.material as Material).name;
    if (!(CART.shadow as readonly string[]).includes(name)) node.userData.shadow = false;
    if (name === 'glass') node.material = menuGlass(node.material as Material, label, ink);
    (node.material as Material).userData.cartPart = (CART.detail.parts as readonly string[]).includes(name) ? 'detail' : 'body';
  });
  g.add(model);
  return g;
}
