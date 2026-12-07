import { Group, type Object3D } from 'three';
import { ASSET_LOOK, POT, PROP_ASSETS } from '../../config/world';
import { asset, fit, sizeOf, type Tint } from './assets';
import { box, color, texturedBox } from './kit';
import { fenceLayout, pickIndex, varied } from './logic';
import { flowerHead, noShadow, potBody } from './flora';
import { TEX } from './textures';

const S = ASSET_LOOK.size;

function variant(files: readonly string[], seed: number, target: number, axis: 'y' | 'xz' = 'y', tint: Tint = {}): Object3D {
  const model = fit(asset(files[pickIndex(files.length, seed)] ?? files[0] ?? '', tint), target * varied(seed, ASSET_LOOK.jitter), axis);
  model.rotation.y = seed * Math.PI * 2;
  return model;
}

const wrap = (...children: Object3D[]): Group => new Group().add(...children);

export const tree = (scale = 1, seed = 0): Group => wrap(variant(PROP_ASSETS.tree, seed, S.tree * scale));

export const pine = (scale = 1, seed = 0): Group => wrap(variant(PROP_ASSETS.pine, seed, S.pine * scale));

export const bamboo = (scale = 1, seed = 0): Group => wrap(variant(PROP_ASSETS.bamboo, seed, S.bamboo * scale));

export const banana = (scale = 1, seed = 0): Group => wrap(variant(PROP_ASSETS.banana, seed, S.banana * scale));

export const rock = (scale = 1, seed = 0): Group => wrap(variant(PROP_ASSETS.rock, seed, S.rock * scale, 'xz'));

function blooms(hex: string, count: number, radius: number, height: number, size: number, seed: number, stalk: boolean): Object3D[] {
  let state = Math.floor(seed * 2147483646) + 1;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rnd() * 0.8;
    const r = radius * (0.35 + 0.65 * rnd());
    const f = flowerHead(hex, size * (0.8 + 0.4 * rnd()), height * (0.85 + 0.25 * rnd()), (rnd() - 0.5) * 0.7, rnd() * Math.PI, stalk);
    f.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    return f;
  });
}

export function bush(scale = 1, flowers = '', seed = 0): Group {
  const g = wrap(variant(PROP_ASSETS.bush, seed, S.bush * scale));
  if (flowers)
    g.add(...blooms(flowers, POT.bushFlowers, S.bush * scale * 0.4, S.bush * scale * 0.95, POT.flowerSize * 1.6 * scale, seed, false));
  return g;
}

export function pot(flower = '#e04a5a', seed = 0): Group {
  const body = potBody();
  const plant = variant(PROP_ASSETS.pot, seed, POT.plant);
  plant.position.y = POT.height - POT.lip * 1.5;
  const flowers = new Group().add(...blooms(flower, POT.flowers, POT.top * 0.9, POT.plant * 0.95, POT.flowerSize, seed, true));
  flowers.position.y = plant.position.y;
  const g = wrap(body, plant, flowers);
  noShadow(g);
  g.scale.setScalar(S.pot / POT.height);
  return g;
}

export const FENCE_STYLES = ['wood', 'bamboo', 'wall'] as const;

function wallFence(length: number): Group {
  const g = new Group();
  g.add(
    texturedBox(length, 1.1, 0.22, TEX.plasterWhite(), 1, 0, 0.55, 0, '#ece4d2'),
    box(length + 0.05, 0.1, 0.3, color('#b5583d'), 0, 1.13, 0),
  );
  for (let x = -length / 2; x <= length / 2 + 0.01; x += Math.max(1, length / Math.round(length / 2)))
    g.add(box(0.3, 1.25, 0.3, color('#f4f1ea'), x, 0.62, 0));
  return g;
}

export function fence(length: number, style: (typeof FENCE_STYLES)[number] = 'wood'): Group {
  if (style === 'wall') return wallFence(length);
  const tint = style === 'bamboo' ? ASSET_LOOK.bamboo : {};
  const segment = sizeOf(fit(asset(PROP_ASSETS.fence[0], tint), S.fence)).x;
  const layout = fenceLayout(length, segment);
  const g = new Group();
  for (const x of layout.offsets) {
    const part = fit(asset(PROP_ASSETS.fence[0], tint), S.fence);
    part.scale.x *= layout.stretch;
    part.position.x = x;
    g.add(part);
  }
  return g;
}

export const streetLamp = (): Group => wrap(fit(asset(PROP_ASSETS.street_lamp[0]), S.streetLamp));
