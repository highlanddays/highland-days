import { CylinderGeometry, Group, Mesh } from 'three';
import { FENCE } from '../../config/world';
import { box, color, textured, texturedBox } from './kit';
import { fencePosts } from './logic';
import { TEX } from './textures';

export const FENCE_STYLES = ['wood', 'bamboo', 'wall'] as const;
export type FenceStyle = (typeof FENCE_STYLES)[number];

const wobble = (i: number, amount: number) => (((i * 7.31 + 0.37) % 1) * 2 - 1) * amount;

function woodFence(length: number): Group {
  const g = new Group();
  const { height, post, rails, rail } = FENCE;
  fencePosts(length, FENCE.span).forEach((x, i) => {
    const h = height + wobble(i, 0.03);
    const part = texturedBox(post, h, post, TEX.planks(), 1.4, x, h / 2, 0, FENCE.wood);
    part.rotation.y = wobble(i + 3, 0.05);
    g.add(part);
  });
  rails.forEach((y, i) =>
    g.add(texturedBox(length, rail.h, rail.d, TEX.planks(), 1.2, 0, y + wobble(i, 0.01), post / 2 + rail.d / 2, FENCE.wood)),
  );
  return g;
}

function culm(length: number, radius: number, along: boolean, sides: number = FENCE.bamboo.sides): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(radius * 0.92, radius, length, sides, along ? Math.max(1, Math.ceil(length / 2)) : 1),
    textured(TEX.bambooCulm(), 1, length / FENCE.bamboo.node),
  );
  if (along) mesh.rotation.z = Math.PI / 2;
  return mesh;
}

function bambooFence(length: number): Group {
  const g = new Group();
  const { height, rails } = FENCE;
  const { radius, rail, tie, slat } = FENCE.bamboo;
  const posts = fencePosts(length, FENCE.span);
  posts.forEach((x, i) => {
    const h = height + 0.12 + wobble(i, 0.03);
    const pole = culm(h, radius, false);
    pole.position.set(x, h / 2, 0);
    g.add(pole);
  });
  const count = Math.max(2, Math.round(length / slat.gap));
  for (let i = 0; i <= count; i++) {
    const h = height - slat.drop * ((i % 3) / 2) + wobble(i, 0.02);
    const piece = culm(h, slat.radius, false, slat.sides);
    piece.position.set(-length / 2 + (i * length) / count, h / 2, radius + rail * 2 + slat.radius);
    g.add(piece);
  }
  for (const y of rails) {
    const bar = culm(length + 0.12, rail, true);
    bar.position.set(0, y, radius + rail);
    g.add(bar);
    for (const x of posts) g.add(box(0.05, rail * 2.6, 0.05, color(tie), x, y, radius + rail * 0.6));
  }
  return g;
}

function wallFence(length: number): Group {
  const { height, depth, plinth, cap, pier, span } = FENCE.wall;
  const g = new Group();
  g.add(
    texturedBox(length + 0.04, plinth, depth + 0.06, TEX.andesite(), 1.6, 0, plinth / 2, 0),
    texturedBox(length, height - plinth, depth, TEX.plasterWhite(), 1, 0, plinth + (height - plinth) / 2, 0, '#ece4d2'),
    texturedBox(length + 0.05, cap, depth + 0.08, TEX.brick(), 2, 0, height + cap / 2, 0),
  );
  for (const x of fencePosts(length, span))
    g.add(
      texturedBox(pier, height + 0.15, pier, TEX.plasterWhite(), 1, x, (height + 0.15) / 2, 0, '#f4f1ea'),
      texturedBox(pier + 0.06, 0.08, pier + 0.06, TEX.andesite(), 1.6, x, height + 0.19, 0),
    );
  return g;
}

export function fence(length: number, style: FenceStyle = 'wood'): Group {
  if (style === 'wall') return wallFence(length);
  return style === 'bamboo' ? bambooFence(length) : woodFence(length);
}
