import { ConeGeometry, CylinderGeometry, Group, Mesh } from 'three';
import { color, textured } from './kit';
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

