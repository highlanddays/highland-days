import { Document, Logger, type Material, type Texture } from '@gltf-transform/core';
import { blank, encodePng, type Rgba } from '../../lib/image.ts';
import { buildCluster, findSprites, type ClusterMaps } from '../foliage/cluster.ts';
import { ambientCg } from '../sources.ts';
import { barkMesh, growTree, leafMesh, type MeshData } from './skeleton.ts';
import type { TreeKind } from './species.ts';

const CELL = 512;
const CELLS = 2;
const TWIG = [78, 62, 45] as const;

interface Maps {
  color: Rgba;
  normal: Rgba;
  orm: Rgba;
}

const clusters = new Map<string, Promise<ClusterMaps>>();
const barks = new Map<string, Promise<Maps>>();

function leafMaps(kind: TreeKind, name: string): Promise<ClusterMaps> {
  let p = clusters.get(name);
  if (!p) {
    p = ambientCg(kind.leaf).then((map) => {
      const source = { color: map('Color'), opacity: map('Opacity'), normal: map('NormalGL'), roughness: map('Roughness') };
      const sprites = findSprites(source.opacity, 400);
      return buildCluster(source, sprites, { ...kind.cluster, twig: TWIG, twigWidth: 7 }, CELL, CELLS, kind.species.seed);
    });
    clusters.set(name, p);
  }
  return p;
}

function barkMaps(id: string): Promise<Maps> {
  let p = barks.get(id);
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

function textures(doc: Document, name: string, maps: Maps): [Texture, Texture, Texture] {
  const make = (map: string, image: Rgba) => doc.createTexture(`${name}_${map}`).setImage(encodePng(image)).setMimeType('image/png');
  return [make('color', maps.color), make('normal', maps.normal), make('orm', maps.orm)];
}

function primitive(doc: Document, mesh: MeshData, material: Material) {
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

export async function treeDocument(name: string, kind: TreeKind): Promise<Document> {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  doc.createBuffer();
  const [barkColor, barkNormal, barkOrm] = textures(doc, 'bark', await barkMaps(kind.bark));
  const [leafColor, leafNormal, leafOrm] = textures(doc, 'leaves', await leafMaps(kind, name));
  const bark = doc
    .createMaterial('bark')
    .setBaseColorTexture(barkColor)
    .setNormalTexture(barkNormal)
    .setMetallicRoughnessTexture(barkOrm)
    .setOcclusionTexture(barkOrm)
    .setMetallicFactor(0)
    .setRoughnessFactor(1);
  const leaves = doc
    .createMaterial('leaves')
    .setBaseColorTexture(leafColor)
    .setNormalTexture(leafNormal)
    .setMetallicRoughnessTexture(leafOrm)
    .setOcclusionTexture(leafOrm)
    .setMetallicFactor(0)
    .setRoughnessFactor(1)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.5)
    .setDoubleSided(true);
  const scene = doc.createScene(name);
  for (let variant = 0; variant < kind.variants; variant++) {
    const shape = growTree(kind.species, variant);
    const id = variantName(name, variant);
    const mesh = doc
      .createMesh(id)
      .addPrimitive(primitive(doc, barkMesh(shape, kind.species), bark))
      .addPrimitive(primitive(doc, leafMesh(shape, CELLS), leaves));
    scene.addChild(doc.createNode(id).setMesh(mesh));
  }
  return doc;
}
