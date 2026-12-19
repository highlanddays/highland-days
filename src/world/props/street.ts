import { ConeGeometry, CylinderGeometry, Group, Mesh } from 'three';
import { box, color, textured, texturedBox } from './kit';
import { TEX } from './textures';

export function haystack(): Group {
  const g = new Group();
  const hay = new Mesh(new CylinderGeometry(0.7, 0.85, 1.1, 10), textured(TEX.bamboo(), 3, 1, '#f2d27a'));
  hay.position.y = 0.55;
  const top = new Mesh(new ConeGeometry(0.75, 0.6, 10), color('#e3be5c'));
  top.position.y = 1.4;
  g.add(hay, top);
  return g;
}

export function bench(): Group {
  const g = new Group();
  g.add(texturedBox(1.6, 0.1, 0.45, TEX.planks(), 1.5, 0, 0.45, 0), texturedBox(1.6, 0.35, 0.08, TEX.planks(), 1.5, 0, 0.75, -0.2));
  for (const x of [-0.65, 0.65]) g.add(box(0.1, 0.45, 0.4, color('#3b3f45'), x, 0.22, 0));
  return g;
}
