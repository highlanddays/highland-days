import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { PLAYER } from '../../config/balance';
import { ASSET_LOOK, PROP_ASSETS, ROCK_FOOT } from '../../config/world';
import { bodyBlocked, walkLevel, type AreaData } from '../map/logic';
import { applyChunk, openStream, readBaked } from '../vector/load';
import { rockBlock, shapedSeed } from './rock-plan';
import { pickIndex } from './pick';

type Rect = AreaData['collisions'][number];
const read = (file: string): unknown => JSON.parse(readFileSync(`public/assets/world/${file}`, 'utf8'));
const load = (id: string): AreaData => {
  const baked = readBaked(read(`${id}.json`)).area;
  if (baked) return baked;
  const { stream } = openStream(read(`${id}.json`));
  if (!stream) throw new Error(id);
  for (const c of stream.index.chunks) applyChunk(stream, readChunk(id, c.cx, c.cz));
  return stream.area;
};
const rocksOf = (area: AreaData) =>
  area.objects
    .filter((o) => o.kind === 'prop' && o.props.model === 'rock')
    .map((o) => ({ x: o.x + o.w / 2, z: o.y + o.h / 2, scale: Number(o.props.scale ?? 1), shape: o.props.shape as number | undefined }));
const covers = (outer: Rect, inner: Rect): boolean =>
  outer.x <= inner.x + 1e-6 &&
  outer.y <= inner.y + 1e-6 &&
  outer.x + outer.w >= inner.x + inner.w - 1e-6 &&
  outer.y + outer.h >= inner.y + inner.h - 1e-6;

describe('tapak batu sesuai model 3D (P1B-43)', () => {
  it('setiap varian batu punya ukuran tapak', () => {
    expect(ROCK_FOOT.shape).toHaveLength(PROP_ASSETS.rock.length);
  });

  it('ukuran tapak sama dengan model batu aslinya', async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const docs = new Map<string, Awaited<ReturnType<NodeIO['read']>>>();
    for (const [i, ref] of PROP_ASSETS.rock.entries()) {
      const [file = '', node] = ref.split('#');
      const doc = docs.get(file) ?? (await io.read(`public/assets/models/${file}-512.glb`));
      docs.set(file, doc);
      const box = new Box3();
      for (const n of doc.getRoot().listNodes()) {
        const mesh = n.getMesh();
        if (!mesh || (node !== undefined && n.getName() !== node)) continue;
        const m = new Matrix4().fromArray(n.getWorldMatrix());
        for (const p of mesh.listPrimitives()) {
          const pos = p.getAttribute('POSITION');
          if (!pos) continue;
          for (let k = 0; k < pos.getCount(); k++) box.expandByPoint(new Vector3(...pos.getElement(k, [])).applyMatrix4(m));
        }
      }
      const size = box.getSize(new Vector3());
      const extent = Math.max(size.x, size.z);
      const [sx, sz] = ROCK_FOOT.shape[i] ?? [0, 0];
      expect(sx).toBeCloseTo(size.x / extent, 1);
      expect(sz).toBeCloseTo(size.z / extent, 1);
    }
  });

  it('bentuk batu bisa ditentukan; tanpa ditentukan tetap dari posisinya', () => {
    const count = ROCK_FOOT.shape.length;
    expect(shapedSeed(0.37)).toBe(0.37);
    for (let shape = 0; shape < count; shape++)
      for (const seed of [0, 0.4, 0.9999]) expect(pickIndex(count, shapedSeed(seed, shape))).toBe(shape);
  });

  it('tapak mengikuti skala batu', () => {
    const small = rockBlock(10, 10, 0.7);
    const big = rockBlock(10, 10, 1.4);
    expect(big.w / small.w).toBeCloseTo(2, 5);
    expect(Math.max(big.w, big.h)).toBeGreaterThan(ASSET_LOOK.size.rock * 1.4 * 0.45);
  });
});

const AREAS = ['bandung', 'sandbox', 'kos_a', 'rumah_pemain'].map((id) => [id, load(id)] as const).filter(([, a]) => rocksOf(a).length > 0);

it('batu besar memang ada di peta', () => {
  expect(AREAS.map(([id]) => id)).toContain('bandung');
});

describe.each(AREAS)('batu besar di %s padat seukuran tampilannya (P1B-43)', (_id, area) => {
  const rocks = rocksOf(area);

  it.each(rocks.map((r) => [`${r.x.toFixed(1)},${r.z.toFixed(1)}`, r] as const))('batu %s punya bagian padat menutupi tapaknya', (_, r) => {
    const foot = rockBlock(r.x, r.z, r.scale, r.shape);
    expect(area.collisions.some((c) => covers(c, foot))).toBe(true);
  });

  it.each(rocks.map((r) => [`${r.x.toFixed(1)},${r.z.toFixed(1)}`, r] as const))('pemain tidak bisa berdiri di dalam batu %s', (_, r) => {
    const narrow = (Math.min(...ROCK_FOOT.shape.flat()) * ASSET_LOOK.size.rock * r.scale * (1 - ASSET_LOOK.jitter)) / 2;
    const reach = narrow * 0.8 + PLAYER.radius;
    for (let a = 0; a < 8; a++)
      for (const f of [0, 0.5, 1]) {
        const x = r.x + Math.cos((a * Math.PI) / 4) * reach * f;
        const y = r.z + Math.sin((a * Math.PI) / 4) * reach * f;
        expect(bodyBlocked(area, x, y, walkLevel(area, x, y), PLAYER)).toBe(true);
      }
  });
});
