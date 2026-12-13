import { Primitive, type Document, type Material } from '@gltf-transform/core';
import { center, compactPrimitive, listTextureInfoByMaterial, palette } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { MODEL_PIPELINE } from '../../src/config/models.ts';
import { decodeImage } from '../lib/image.ts';

export const squareSize = (width: number, height: number): number => 2 ** Math.round(Math.log2(Math.max(width, height)));

export function triangleCount(doc: Document): number {
  let total = 0;
  for (const node of doc.getRoot().listNodes())
    for (const prim of node.getMesh()?.listPrimitives() ?? [])
      total += (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION')?.getCount() ?? 0) / 3;
  return total;
}

export async function paletteOf(doc: Document): Promise<void> {
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial();
      if (!material || listTextureInfoByMaterial(material).length > 0) continue;
      for (const semantic of prim.listSemantics()) if (semantic.startsWith('TEXCOORD_')) prim.setAttribute(semantic, null);
    }
  const { blockSize, min } = MODEL_PIPELINE.palette;
  smokeGlass(doc);
  await doc.transform(palette({ blockSize, min }));
  mergeShared(doc);
}

export function smokeGlass(doc: Document): void {
  const { tint, roughness } = MODEL_PIPELINE.glass;
  for (const material of doc.getRoot().listMaterials()) {
    if (material.getAlphaMode() !== 'BLEND') continue;
    const [r, g, b, a] = material.getBaseColorFactor();
    const keep = a * tint;
    material
      .setAlphaMode('OPAQUE')
      .setBaseColorFactor([r * keep, g * keep, b * keep, 1])
      .setMetallicFactor(0)
      .setRoughnessFactor(roughness);
  }
}

export function sharedKey(doc: Document, material: Material): string | null {
  const textures = doc.getRoot().listTextures();
  const slots = [
    material.getBaseColorTexture(),
    material.getNormalTexture(),
    material.getMetallicRoughnessTexture(),
    material.getEmissiveTexture(),
    material.getOcclusionTexture(),
  ];
  if (slots.every((t) => t === null)) return null;
  return [
    ...slots.map((t) => (t ? textures.indexOf(t) : -1)),
    material.getAlphaMode(),
    material.getDoubleSided(),
    material.getMetallicFactor() > 0.5,
    material.getBaseColorFactor().join(),
    material.getEmissiveFactor().join(),
  ].join('|');
}

export function mergeShared(doc: Document): void {
  const groups = new Map<string, Material[]>();
  for (const material of doc.getRoot().listMaterials()) {
    const key = sharedKey(doc, material);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), material]);
  }
  for (const [keep, ...rest] of groups.values()) {
    if (!keep || rest.length === 0) continue;
    const all = [keep, ...rest];
    keep.setRoughnessFactor(all.reduce((sum, m) => sum + m.getRoughnessFactor(), 0) / all.length);
    for (const material of rest) {
      for (const parent of material.listParents()) if (parent instanceof Primitive) parent.setMaterial(keep);
      material.dispose();
    }
  }
}

export function sloppy(doc: Document, ratio: number): void {
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const position = prim.getAttribute('POSITION');
      if (!indices || !position || prim.getMode() !== Primitive.Mode.TRIANGLES) continue;
      const source = Uint32Array.from(indices.getArray() ?? []);
      const positions = new Float32Array(position.getCount() * 3);
      const point = [0, 0, 0];
      for (let i = 0; i < position.getCount(); i++) positions.set(position.getElement(i, point), i * 3);
      const target = Math.max(3, Math.floor((source.length * ratio) / 3) * 3);
      const [kept] = MeshoptSimplifier.simplifySloppy(source, positions, 3, null, target, MODEL_PIPELINE.triangleError);
      if (kept.length === 0) {
        prim.dispose();
        continue;
      }
      indices.setArray(Uint32Array.from(kept));
      compactPrimitive(prim);
    }
}

const lit = (rgb: readonly number[]): boolean => rgb.some((v) => v > 0);

export function repairMaterials(doc: Document): void {
  for (const material of doc.getRoot().listMaterials()) {
    const base = material.getBaseColorFactor();
    const glow = material.getEmissiveFactor();
    const glowMap = material.getEmissiveTexture();
    const baseMap = material.getBaseColorTexture();
    if (glowMap && glowMap === baseMap) {
      material.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
      continue;
    }
    if (baseMap || lit(base.slice(0, 3)) || !lit(glow)) continue;
    material.setBaseColorFactor([glow[0], glow[1], glow[2], base[3]]).setEmissiveFactor([0, 0, 0]);
    if (glowMap) material.setBaseColorTexture(glowMap).setEmissiveTexture(null);
    if (!material.getMetallicRoughnessTexture()) material.setMetallicFactor(0).setRoughnessFactor(MODEL_PIPELINE.repairRoughness);
  }
}

export async function pickNodes(doc: Document, keep: RegExp): Promise<void> {
  for (const node of doc.getRoot().listNodes()) if (node.getMesh() && !keep.test(node.getName())) node.dispose();
  await doc.transform(center({ pivot: 'below' }));
}

const linear = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function averageColor(bytes: Uint8Array, mime: string): [number, number, number] {
  const { data } = decodeImage(bytes, mime);
  const sum = [0, 0, 0];
  const pixels = data.length / 4;
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] = (sum[c] ?? 0) + linear(data[i + c] ?? 0);
  return [(sum[0] ?? 0) / pixels, (sum[1] ?? 0) / pixels, (sum[2] ?? 0) / pixels];
}

function trianglesOf(material: Material): number {
  let total = 0;
  for (const parent of material.listParents())
    if (parent instanceof Primitive) total += (parent.getIndices()?.getCount() ?? parent.getAttribute('POSITION')?.getCount() ?? 0) / 3;
  return total;
}

export function bakeTiny(doc: Document, limit: number): void {
  for (const material of doc.getRoot().listMaterials()) {
    const texture = material.getBaseColorTexture();
    const image = texture?.getImage();
    if (!texture || !image || material.getEmissiveTexture() || trianglesOf(material) > limit) continue;
    const mime = texture.getMimeType();
    if (mime !== 'image/png' && mime !== 'image/jpeg') continue;
    const [r, g, b] = averageColor(image, mime);
    const [fr, fg, fb, fa] = material.getBaseColorFactor();
    material
      .setBaseColorFactor([fr * r, fg * g, fb * b, fa])
      .setBaseColorTexture(null)
      .setNormalTexture(null)
      .setMetallicRoughnessTexture(null)
      .setOcclusionTexture(null);
  }
}

const SCREEN_SPACE = ['KHR_materials_transmission', 'KHR_materials_volume'];

export function dropTransmission(doc: Document): number {
  let dropped = 0;
  for (const material of doc.getRoot().listMaterials())
    for (const extension of material.listExtensions())
      if (SCREEN_SPACE.includes(extension.extensionName)) {
        material.setExtension(extension.extensionName, null);
        material.setRoughnessFactor(Math.max(material.getRoughnessFactor(), MODEL_PIPELINE.glass.roughness));
        dropped++;
      }
  return dropped;
}
