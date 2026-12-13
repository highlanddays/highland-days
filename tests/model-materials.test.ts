import { Document, type Primitive } from '@gltf-transform/core';
import { KHRMaterialsTransmission } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { dropTransmission, mergeShared, repairMaterials, sloppy, smokeGlass, squareSize, triangleCount } from '../scripts/models/materials';
import { MODEL_PIPELINE } from '../src/config/models';

function grid(doc: Document, cells: number): Primitive {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= cells; y++) for (let x = 0; x <= cells; x++) positions.push(x / cells, Math.sin(x + y) * 0.01, y / cells);
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const i = y * (cells + 1) + x;
      indices.push(i, i + cells + 1, i + 1, i + 1, i + cells + 1, i + cells + 2);
    }
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  return doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(buffer));
}

function withMesh(doc: Document, ...prims: Primitive[]): void {
  const mesh = doc.createMesh();
  for (const prim of prims) mesh.addPrimitive(prim);
  doc.createScene().addChild(doc.createNode().setMesh(mesh));
}

describe('perbaikan material aset unduhan (ADR-063)', () => {
  beforeAll(async () => {
    await MeshoptSimplifier.ready;
  });

  it('tekstur tidak persegi dibulatkan ke persegi pangkat 2 terdekat', () => {
    expect(squareSize(512, 256)).toBe(512);
    expect(squareSize(1000, 600)).toBe(1024);
    expect(squareSize(700, 300)).toBe(512);
  });

  it('warna yang tersimpan di emissive (ekspor Sketchfab) dipindah ke warna dasar, bukan menyala sendiri', () => {
    const doc = new Document();
    const red = doc.createMaterial('cat').setBaseColorFactor([0, 0, 0, 1]).setEmissiveFactor([0.8, 0.1, 0.1]).setMetallicFactor(1);
    const lamp = doc.createMaterial('lampu').setBaseColorFactor([1, 1, 1, 1]).setEmissiveFactor([1, 1, 0.8]);
    repairMaterials(doc);
    expect(red.getBaseColorFactor()).toEqual([0.8, 0.1, 0.1, 1]);
    expect(red.getEmissiveFactor()).toEqual([0, 0, 0]);
    expect(red.getMetallicFactor()).toBe(0);
    expect(red.getRoughnessFactor()).toBe(MODEL_PIPELINE.repairRoughness);
    expect(lamp.getEmissiveFactor()).toEqual([1, 1, 0.8]);
  });

  it('tekstur yang tersimpan di emissive dipindah ke warna dasar; emissive kembar tekstur dasar dimatikan', () => {
    const doc = new Document();
    const livery = doc.createTexture('livery');
    const body = doc.createMaterial('bodi').setBaseColorFactor([0, 0, 0, 1]).setEmissiveFactor([1, 1, 1]).setEmissiveTexture(livery);
    const chrome = doc.createTexture('krom');
    const trim = doc.createMaterial('krom').setBaseColorTexture(chrome).setEmissiveTexture(chrome).setEmissiveFactor([1, 1, 1]);
    repairMaterials(doc);
    expect(body.getBaseColorTexture()).toBe(livery);
    expect(body.getEmissiveTexture()).toBeNull();
    expect(body.getBaseColorFactor()).toEqual([1, 1, 1, 1]);
    expect(trim.getEmissiveTexture()).toBeNull();
    expect(trim.getEmissiveFactor()).toEqual([0, 0, 0]);
  });

  it('kaca transparan dijadikan kaca gelap pekat supaya ikut digabung per sel', () => {
    const doc = new Document();
    const glass = doc.createMaterial('visor').setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.5]);
    smokeGlass(doc);
    expect(glass.getAlphaMode()).toBe('OPAQUE');
    const [r, , , a] = glass.getBaseColorFactor();
    expect(r).toBeCloseTo(0.5 * MODEL_PIPELINE.glass.tint);
    expect(a).toBe(1);
  });

  it('transmisi kaca dibuang supaya three tidak merender ulang seluruh adegan tiap frame', () => {
    const doc = new Document();
    const ext = doc.createExtension(KHRMaterialsTransmission);
    const glass = doc
      .createMaterial('kaca')
      .setRoughnessFactor(0)
      .setExtension('KHR_materials_transmission', ext.createTransmission().setTransmissionFactor(1));
    expect(dropTransmission(doc)).toBe(1);
    expect(glass.listExtensions()).toHaveLength(0);
    expect(glass.getRoughnessFactor()).toBe(MODEL_PIPELINE.glass.roughness);
  });

  it('material bertekstur sama digabung jadi satu (kilap dirata-rata), yang berbeda logam tetap terpisah', () => {
    const doc = new Document();
    const texture = doc.createTexture('cat');
    const a = doc.createMaterial('a').setBaseColorTexture(texture).setMetallicFactor(1).setRoughnessFactor(0.2);
    const b = doc.createMaterial('b').setBaseColorTexture(texture).setMetallicFactor(1).setRoughnessFactor(0.6);
    const plastic = doc.createMaterial('c').setBaseColorTexture(texture).setMetallicFactor(0);
    const plain = doc.createMaterial('polos');
    const prims = [a, b, plastic, plain].map((m) => grid(doc, 2).setMaterial(m));
    withMesh(doc, ...prims);
    mergeShared(doc);
    expect(doc.getRoot().listMaterials()).toHaveLength(3);
    expect(prims[1]?.getMaterial()).toBe(a);
    expect(a.getRoughnessFactor()).toBeCloseTo(0.4);
    expect(prims[2]?.getMaterial()).toBe(plastic);
  });

  it('penyederhanaan kasar memangkas segitiga ke sekitar target untuk model berkeping banyak', () => {
    const doc = new Document();
    withMesh(doc, grid(doc, 40));
    const before = triangleCount(doc);
    expect(before).toBe(3200);
    sloppy(doc, 0.1);
    const after = triangleCount(doc);
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(before * 0.1 + 2);
  });
});
