import { CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { SHOP_SIGNS, SIGNS, type ShopSignStyle } from '../../config/world';
import { markGlow } from '../../render/glow';
import { filterTexture } from '../../render/look';
import { box, color, metal, textured, texturedBox } from './kit';
import { TEX } from './textures';

export interface Lettering {
  background?: string;
  ink: string;
  border?: string;
  font?: { family: string; weight: number };
  glow?: number;
}

export function letteringTexture(text: string, style: Lettering): { texture: CanvasTexture; aspect: number } {
  const { px, pad } = SIGNS.text;
  const font = style.font ?? SIGNS.text.font;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas 2d tidak tersedia');
  const face = `${String(font.weight)} ${String(px)}px ${font.family}`;
  g.font = face;
  const width = Math.ceil(g.measureText(text).width) + pad * 2;
  const height = Math.round(px * 1.5);
  canvas.width = width;
  canvas.height = height;
  if (style.background) {
    g.fillStyle = style.background;
    g.fillRect(0, 0, width, height);
  }
  if (style.border) {
    const line = Math.max(2, Math.round(px * 0.07));
    g.strokeStyle = style.border;
    g.lineWidth = line;
    g.strokeRect(line * 1.5, line * 1.5, width - line * 3, height - line * 3);
  }
  g.font = face;
  g.fillStyle = style.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, width / 2, height / 2 + px * 0.04);
  const texture = new CanvasTexture(canvas);
  texture.name = 'tulisan';
  texture.colorSpace = SRGBColorSpace;
  filterTexture(texture);
  return { texture, aspect: width / height };
}

export function lettering(text: string, style: Lettering, height: number, maxWidth: number): { mesh: Mesh; width: number; height: number } {
  const { texture, aspect } = letteringTexture(text, style);
  const h = Math.min(height, maxWidth / aspect);
  const material = new MeshStandardMaterial({
    map: texture,
    roughness: SIGNS.text.roughness,
    metalness: 0,
    alphaTest: style.background ? 0 : 0.5,
    ...(style.glow ? { emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0 } : {}),
  });
  if (style.glow) {
    material.name = 'neon';
    markGlow(material, { color: '#ffffff', intensity: style.glow });
  }
  const plane = new Mesh(new PlaneGeometry(h * aspect, h), material);
  plane.name = 'tulisan';
  return { mesh: plane, width: h * aspect, height: h };
}

export function placeSign(text: string): Group {
  const { height, depth, post, margin, ink } = SIGNS.place;
  const g = new Group();
  g.name = 'papan-nama';
  const { mesh: words, width } = lettering(text, { ink }, height * 0.62, SIGNS.place.maxWidth);
  const w = width + margin * 2;
  const top = post + height / 2;
  const plank = texturedBox(w, height, depth, TEX.planks(), 1.3, 0, top, 0, SIGNS.place.stain);
  plank.name = 'papan';
  g.add(plank, box(w + 0.06, 0.05, depth + 0.04, color(SIGNS.place.trim), 0, top + height / 2 + 0.025, 0));
  words.position.set(0, top, depth / 2 + 0.003);
  g.add(words);
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
    const leg = new Mesh(new CylinderGeometry(0.055, 0.06, post + height, 8), textured(TEX.planks(), 1, 2, SIGNS.place.stain));
    leg.position.set(x, (post + height) / 2, -depth / 2 - 0.05);
    g.add(leg);
  }
  return g;
}

export function streetSign(text: string): Group {
  const { pole, plate, green, ink } = SIGNS.street;
  const g = new Group();
  g.name = 'plang-jalan';
  const steel = metal(pole.color, 0.5, 0.6);
  const stem = new Mesh(new CylinderGeometry(pole.radius, pole.radius, pole.height, 10), steel);
  stem.position.y = pole.height / 2;
  g.add(stem);
  const { mesh: words, width, height } = lettering(text, { background: green, ink, border: ink }, plate.height, plate.maxWidth);
  const y = pole.height + height / 2 + 0.02;
  const back = box(width + 0.03, height + 0.03, plate.depth, color(green), 0, y, 0);
  back.name = 'pelat';
  g.add(back, box(pole.radius * 2.4, 0.06, plate.depth + 0.03, steel, 0, pole.height, 0));
  words.position.set(0, y, plate.depth / 2 + 0.002);
  const rear = words.clone();
  rear.rotation.y = Math.PI;
  rear.position.z = -plate.depth / 2 - 0.002;
  g.add(words, rear);
  return g;
}

export function shopSign(text: string, style: ShopSignStyle, accent: string, maxWidth: number): Group {
  const { height, frame, ink, painted, neon, banner, hanging } = SHOP_SIGNS;
  const g = new Group();
  g.name = `papan-toko-${style}`;
  if (style === 'banner') {
    const {
      mesh,
      width,
      height: h,
    } = lettering(text, { background: accent, ink: '#ffffff', border: '#ffffff', font: banner.font }, banner.height, maxWidth);
    mesh.name = 'spanduk';
    g.add(mesh);
    const rope = color(banner.rope);
    for (const x of [-width / 2, width / 2]) for (const y of [-h / 2, h / 2]) g.add(box(0.05, 0.05, 0.03, rope, x, y, -0.01));
    return g;
  }
  if (style === 'painted') {
    const { mesh, width } = lettering(text, { ink: accent, font: painted.font }, height * 0.72, maxWidth - 0.2);
    const plank = box(width + 0.24, height, 0.05, color(painted.board), 0, 0, 0);
    plank.name = 'papan';
    mesh.position.z = 0.028;
    g.add(plank, mesh);
    g.rotation.z = painted.tilt;
    return g;
  }
  if (style === 'neon') {
    const {
      mesh,
      width,
      height: h,
    } = lettering(text, { background: neon.face, ink: accent, font: neon.font, glow: neon.glow }, height, maxWidth - 0.1);
    mesh.name = 'neon-box';
    const body = box(width + 0.08, h + 0.08, neon.depth, color(neon.body), 0, 0, -neon.depth / 2);
    mesh.position.z = 0.004;
    g.add(body, mesh);
    return g;
  }
  const words = lettering(text, { background: accent, ink, border: ink }, height, maxWidth - 0.1);
  const back = box(words.width + 0.1, words.height + 0.1, 0.06, color(frame), 0, 0, -0.03);
  words.mesh.position.z = 0.003;
  if (style === 'hanging') {
    const iron = color(frame);
    const top = words.height / 2 + 0.05;
    g.add(box(words.width + 0.4, 0.04, 0.04, iron, 0, top + hanging.drop, -0.03));
    for (const x of [-words.width / 2 + 0.08, words.width / 2 - 0.08])
      g.add(box(0.015, hanging.drop, 0.015, iron, x, top + hanging.drop / 2, -0.03));
  }
  g.add(back, words.mesh);
  return g;
}
