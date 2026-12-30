import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pulau } from '../../../tests/places';
import { readChunk } from '../../../tests/world-files';
import { FLOWERS, LILIES } from '../../config/world';
import { buildBeds } from '../map/bed';
import { isBlocked, onStructure } from '../map/logic';
import { buildTerrain, buildWater } from '../map/terrain';
import { obstacle, scatterFlowers, scatterLilies, scatterReeds, scatterRocks } from '../nature/decor';
import { applyChunk, openStream, type StreamedArea } from '../vector/load';
import type { ChunkBytes } from '../vector/pack';
import { chunkRegion, metersOf, packIndices, partData, terrainPieces, transferList } from './chunkData';
import { ChunkService } from './chunkService';

const dir = join(import.meta.dirname, '..', '..', '..', 'public', 'assets', 'world');
const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const [CX, CZ] = pulau(150, 204).map((v) => Math.floor(v / 64)) as [number, number];

function island(): { stream: StreamedArea; index: unknown; chunks: ChunkBytes[] } {
  const index = read('bandung.json');
  const { stream } = openStream(index);
  if (!stream) throw new Error('indeks pulau tidak terbaca');
  const chunks: ChunkBytes[] = [];
  for (let cz = CZ - 1; cz <= CZ + 1; cz++)
    for (let cx = CX - 1; cx <= CX + 1; cx++) {
      const data = readChunk(stream.index.id, cx, cz);
      applyChunk(stream, data);
      chunks.push(data);
    }
  return { stream, index, chunks };
}

const same = (a: ArrayLike<number>, b: readonly number[]) => {
  expect(a.length).toBe(b.length);
  expect(Array.from(a)).toEqual(Array.from(Float32Array.from(b)));
};

describe('data potongan area untuk Web Worker (P1B-22b1)', { timeout: 120_000 }, () => {
  const { stream, index, chunks } = island();
  const size = stream.index.chunk;
  const region = chunkRegion(CX, CZ, size);
  const rock = 3;
  const data = partData(stream.area, region, rock);

  it('tanah, bedengan & air identik dengan pembangun lama (tampilan tidak berubah)', () => {
    const pieces = terrainPieces(region);
    expect(data.pieces).toHaveLength(pieces.length);
    pieces.forEach((piece, k) => {
      const old = buildTerrain(stream.area, piece, rock);
      const got = data.pieces[k];
      if (!got) throw new Error('keping hilang');
      same(got.positions, old.positions);
      same(got.normals, old.normals);
      same(got.uvs, old.uvs);
      same(got.colors, old.colors);
      same(got.layers, old.layers);
      same(got.weights, old.weights);
      expect(Array.from(got.indices)).toEqual(old.indices);
    });
    const beds = buildBeds(stream.area, undefined, region);
    if (beds.indices.length > 0) same(data.beds?.positions ?? [], beds.positions);
    else expect(data.beds).toBeNull();
    const water = buildWater(stream.area, 0, undefined, region);
    expect(water.indices.length).toBeGreaterThan(0);
    same(data.water?.positions ?? [], water.positions);
    same(data.water?.flows ?? [], water.flows);
    same(data.water?.depths ?? [], water.depths);
    expect(Array.from(data.water?.indices ?? [])).toEqual(water.indices);
  });

  it('hiasan (bunga, batu, alang-alang, teratai) identik dengan sebaran lama', () => {
    const area = stream.area;
    const meters = metersOf(region);
    const blocked = (x: number, z: number) => isBlocked(area, x, z) || onStructure(area, x, z);
    const solid = (x: number, z: number) => obstacle(area, x, z);
    expect(data.decor?.flowers).toEqual(scatterFlowers(area, blocked, FLOWERS, meters));
    expect(data.decor?.rocks).toEqual(scatterRocks(area, blocked, undefined, meters));
    expect(data.decor?.reeds).toEqual(scatterReeds(area, solid, undefined, meters));
    expect(data.decor?.lilies).toEqual(scatterLilies(area, solid, LILIES, undefined, meters));
  });

  it('semua typed array dikirim lewat transfer (tanpa salin), indeks memakai 16-bit bila cukup', () => {
    const buffers = transferList(data);
    expect(new Set(buffers).size).toBe(buffers.length);
    expect(buffers.length).toBe(data.pieces.length * 7 + (data.beds ? 7 : 0) + (data.water ? 6 : 0));
    expect(packIndices([0, 1, 65535])).toBeInstanceOf(Uint16Array);
    expect(packIndices([0, 65536])).toBeInstanceOf(Uint32Array);
  });

  it('ChunkService di worker: salinan area dari JSON yang sama memberi data identik, arus air dihitung sekali per versi data', () => {
    const service = new ChunkService();
    expect(service.handle({ type: 'open', id: 'bandung', index })).toBeNull();
    for (const c of chunks) service.handle({ type: 'chunk', id: 'bandung', data: c });
    const out = service.handle({ type: 'build', job: 7, build: { id: 'bandung', cx: CX, cz: CZ, size, rock } });
    expect(out?.reply.type).toBe('built');
    if (out?.reply.type !== 'built') return;
    expect(out.reply.job).toBe(7);
    expect(Array.from(out.reply.data.pieces[0]?.positions ?? [])).toEqual(Array.from(data.pieces[0]?.positions ?? []));
    expect(out.reply.data.decor).toEqual(data.decor);
    expect(Array.from(out.reply.data.water?.positions ?? [])).toEqual(Array.from(data.water?.positions ?? []));
    expect(out.transfer.length).toBe(transferList(out.reply.data).length);
  });

  it('ChunkService menolak area yang belum dibuka tanpa melempar galat', () => {
    const out = new ChunkService().handle({ type: 'build', job: 1, build: { id: 'x', cx: 0, cz: 0, size, rock } });
    expect(out?.reply).toMatchObject({ type: 'failed', job: 1 });
  });
});
