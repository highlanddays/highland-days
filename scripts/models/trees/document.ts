import { Document, Logger, type Material, type Texture } from '@gltf-transform/core';
import { blank, encodePng } from '../../lib/image.ts';
import { bakeShading, buildCluster, findSprites, type ClusterMaps } from '../foliage/cluster.ts';
import { ambientCg } from '../sources.ts';
import { PROCEDURAL_BARK, PROCEDURAL_BLADE, PROCEDURAL_LEAF, type BarkMaps } from './procedural.ts';
import { barkMesh, bladeMesh, growTree, leafMesh, lodShape, lodSpecies, type MeshData } from './skeleton.ts';
import { TREE_LODS, type TreeKind } from './species.ts';

const CELL = 512;
const CELLS = 2;
const TWIG = [78, 62, 45] as const;
const LEAF_ROUGHNESS = 0.9;
const LEAF_LIGHT = [0.35, 0.45, 0.82] as const;
const LEAF_AMBIENT = 0.55;

type Maps = BarkMaps;

const clusters = new Map<string, Promise<ClusterMaps>>();
const barks = new Map<string, Promise<Maps>>();

function leafMaps(kind: TreeKind, name: string): Promise<ClusterMaps> {
  let p = clusters.get(name);
  if (!p) {
    const procedural = PROCEDURAL_LEAF[kind.leaf];
    const load = procedural
      ? Promise.resolve(procedural(CELL * CELLS))
      : ambientCg(kind.leaf).then((map) => ({
          color: map('Color'),
          opacity: map('Opacity'),
          normal: map('NormalGL'),
          roughness: map('Roughness'),
        }));
    p = load.then((source) => {
      const sprites = findSprites(source.opacity, 400);
      const maps = buildCluster(source, sprites, { twig: TWIG, ...kind.cluster, twigWidth: 7 }, CELL, CELLS, kind.species.seed);
      bakeShading(maps, LEAF_LIGHT, LEAF_AMBIENT);
      return maps;
    });
    clusters.set(name, p);
  }
  return p;
}

function barkMaps(id: string): Promise<Maps> {
  let p = barks.get(id);
  const procedural = PROCEDURAL_BARK[id];
  if (!p && procedural) {
    p = Promise.resolve(procedural(CELL * CELLS));
    barks.set(id, p);
  }
  if (!p) {
    p = ambientCg(id).then((map) => {
      const rough = map('Roughness');
      const ao = map('AmbientOcclusion');
      const orm = blank(rough.width, rough.height, [255, 255, 0, 255]);
      for (let i = 0; i < orm.data.length; i += 4) {
        orm.data[i] = ao.data[i] ?? 255;
        orm.data[i + 1] = rough.data[i] ?? 255;
      }
      return { color: map('Color'), normal: map('NormalGL'), orm };
    });
    barks.set(id, p);
  }
  return p;
}

function texture(doc: Document, name: string, map: keyof Maps, maps: Maps): Texture {
  return doc.createTexture(`${name}_${map}`).setImage(encodePng(maps[map])).setMimeType('image/png');
}

export function primitive(doc: Document, mesh: MeshData, material: Material) {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const accessor = (
    array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    type: 'VEC3' | 'VEC2' | 'SCALAR',
  ) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
  const vertices = mesh.position.length / 3;
  return doc
    .createPrimitive()
    .setAttribute('POSITION', accessor(new Float32Array(mesh.position), 'VEC3'))
    .setAttribute('NORMAL', accessor(new Float32Array(mesh.normal), 'VEC3'))
    .setAttribute('TEXCOORD_0', accessor(new Float32Array(mesh.uv), 'VEC2'))
    .setAttribute('COLOR_0', accessor(new Float32Array(mesh.color), 'VEC3'))
    .setAttribute(SWAY_ATTRIBUTE, accessor(new Float32Array(mesh.sway), 'VEC2'))
    .setIndices(accessor(vertices < 65535 ? new Uint16Array(mesh.index) : new Uint32Array(mesh.index), 'SCALAR'))
    .setMaterial(material);
}

export const SWAY_ATTRIBUTE = '_SWAY';

export const variantName = (name: string, variant: number): string => `${name}_${String(variant + 1)}`;

export const lodName = (id: string, level: number): string => `${id}_lod${String(level)}`;

export async function treeDocument(name: string, kind: TreeKind): Promise<Document> {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  doc.createBuffer();
  const barkSource = await barkMaps(kind.bark);
  const blade = PROCEDURAL_BLADE[kind.leaf];
  const leafColor = blade ? blade(CELL * CELLS) : (await leafMaps(kind, name)).color;
  const barkOrm = texture(doc, 'bark', 'orm', barkSource);
  const bark = doc
    .createMaterial('bark')
    .setBaseColorTexture(texture(doc, 'bark', 'color', barkSource))
    .setNormalTexture(texture(doc, 'bark', 'normal', barkSource))
    .setMetallicRoughnessTexture(barkOrm)
    .setOcclusionTexture(barkOrm)
    .setMetallicFactor(0)
    .setRoughnessFactor(1);
  const leaves = doc
    .createMaterial('leaves')
    .setBaseColorTexture(doc.createTexture('leaves_color').setImage(encodePng(leafColor)).setMimeType('image/png'))
    .setMetallicFactor(0)
    .setRoughnessFactor(LEAF_ROUGHNESS)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.5)
    .setDoubleSided(true);
  const scene = doc.createScene(name);
  for (let variant = 0; variant < kind.variants; variant++) {
    const shape = growTree(kind.species, variant);
    const id = variantName(name, variant);
    const levels = [
      { id, shape, species: kind.species },
      ...(kind.lod ? TREE_LODS : []).map((lod, i) => ({
        id: lodName(id, i + 1),
        shape: lodShape(shape, lod),
        species: lodSpecies(kind.species, lod),
      })),
    ];
    for (const level of levels) {
      const mesh = doc.createMesh(level.id);
      for (const [data, material] of [
        [barkMesh(level.shape, level.species), bark],
        [blade ? bladeMesh(level.shape, level.species) : leafMesh(level.shape, CELLS), leaves],
      ] as const)
        if (data.index.length > 0) mesh.addPrimitive(primitive(doc, data, material));
      scene.addChild(doc.createNode(level.id).setMesh(mesh));
    }
  }
  return doc;
}
