import { Document, Logger } from '@gltf-transform/core';
import { blank, encodePng } from '../../lib/image.ts';
import { rng } from '../../textures/noise.ts';
import { bakeShading, bleed, findSprites, stamp, type ClusterMaps, type LeafSource, type Sprite } from '../foliage/cluster.ts';
import { ambientCg } from '../sources.ts';
import { primitive, variantName } from '../trees/document.ts';
import { STRAWBERRY_ATLAS, STRAWBERRY_PLANT, strawberryExtras, strawberryMesh, type Rect } from './strawberry-shape.ts';

export const STRAWBERRY_LEAF = 'Leaf001';

const SIZE = 1024;
const TINT = [0.8, 0.92, 0.74] as const;
const LIGHT = [0.35, 0.45, 0.82] as const;
const AMBIENT = 0.6;
const ROUGHNESS = 0.85;

const LEAFLETS = [
  [-0.8, 0.56],
  [0.8, 0.56],
  [0, 0.7],
] as const;

function trio(maps: ClusterMaps, source: LeafSource, sprite: Sprite, rect: Rect, seed: number): void {
  const random = rng(seed);
  const ox = Math.round(rect[0] * SIZE);
  const oy = Math.round(rect[1] * SIZE);
  const cell = Math.round((rect[2] - rect[0]) * SIZE);
  const length = sprite.y1 - sprite.y0;
  for (const [angle, reach] of LEAFLETS)
    stamp(
      maps,
      source,
      {
        sprite,
        baseX: cell * 0.5,
        baseY: cell * 0.94,
        angle: angle + (random() - 0.5) * 0.14,
        scale: (reach * cell * (0.95 + 0.1 * random())) / length,
        shade: 0.92 + 0.12 * random(),
      },
      ox,
      oy,
      cell,
    );
}

export async function strawberryAtlas(): Promise<ClusterMaps> {
  const map = await ambientCg(STRAWBERRY_LEAF);
  const source: LeafSource = { color: map('Color'), opacity: map('Opacity'), normal: map('NormalGL'), roughness: map('Roughness') };
  const sprites = findSprites(source.opacity, 400).sort((a, b) => b.x0 - a.x0);
  const front = sprites[0];
  if (!front) throw new Error(`${STRAWBERRY_LEAF}: daun tidak ditemukan`);
  const maps: ClusterMaps = {
    color: blank(SIZE, SIZE),
    normal: blank(SIZE, SIZE, [128, 128, 255, 255]),
    orm: blank(SIZE, SIZE, [255, 160, 0, 255]),
  };
  STRAWBERRY_ATLAS.leaf.forEach((rect, i) => {
    trio(maps, source, front, rect, STRAWBERRY_PLANT.seed + i * 31);
  });
  for (let i = 0; i < maps.color.data.length; i += 4)
    for (let c = 0; c < 3; c++) maps.color.data[i + c] = Math.round((maps.color.data[i + c] ?? 0) * (TINT[c] ?? 1));
  bakeShading(maps, LIGHT, AMBIENT);
  bleed(maps.color);
  strawberryExtras(maps.color, STRAWBERRY_PLANT.seed);
  return maps;
}

export async function strawberryDocument(name: string): Promise<Document> {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  doc.createBuffer();
  const atlas = await strawberryAtlas();
  const material = doc
    .createMaterial('leaves')
    .setBaseColorTexture(doc.createTexture('strawberry_color').setImage(encodePng(atlas.color)).setMimeType('image/png'))
    .setMetallicFactor(0)
    .setRoughnessFactor(ROUGHNESS)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.5)
    .setDoubleSided(true);
  const scene = doc.createScene(name);
  for (let variant = 0; variant < STRAWBERRY_PLANT.variants; variant++) {
    const id = variantName(name, variant);
    const mesh = doc.createMesh(id).addPrimitive(primitive(doc, strawberryMesh(variant), material));
    scene.addChild(doc.createNode(id).setMesh(mesh));
  }
  return doc;
}
