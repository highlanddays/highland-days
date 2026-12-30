import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FAR_VIEW } from '../../config/world';
import { readChunk, readWorld, WORLD_DIR } from '../../../tests/world-files';
import { elevation } from '../map/logic';
import { applyChunk, openStream } from '../vector/load';
import { farRegionSchema } from '../vector/schema';
import { farFile, isLandmark } from '../vector/stream';
import { decodeFar, farHeight, farTerrain, regionsNear } from './logic';

const region = (rx: number, rz: number) => {
  const bytes = readFileSync(`${WORLD_DIR}/${farFile('bandung', rx, rz)}`);
  const data = farRegionSchema.parse(JSON.parse(gunzipSync(bytes).toString('utf8')));
  return { bytes: bytes.length, far: decodeFar(data.far), landmarks: data.landmarks };
};

describe('medan jauh per wilayah (P1B-37a4)', { timeout: 120_000 }, () => {
  const { stream } = openStream(readWorld('bandung.json'));
  if (!stream?.index.far) throw new Error('indeks Bandung tanpa medan jauh');
  for (const c of stream.index.chunks) applyChunk(stream, readChunk('bandung', c.cx, c.cz));
  const size = stream.index.farRegion ?? 0;
  const side = Math.ceil(stream.area.width / size);

  it('indeks hanya membawa medan jauh kasar 8 m: kecil per km², menutup seluruh dunia', () => {
    const far = stream.index.far;
    if (!far) throw new Error('tidak ada');
    expect(far.cell).toBe(FAR_VIEW.coarse);
    expect(far.cols * far.cell).toBe(stream.area.width);
    const coarse = gzipSync(JSON.stringify(far)).length;
    expect(coarse).toBeLessThan(((16 * 1024) / 1e6) * stream.area.width * stream.area.height);
    expect(gzipSync(JSON.stringify(readWorld('bandung.json'))).length).toBeLessThan(coarse + 8 * 1024);
    expect(JSON.stringify(readWorld('bandung.json')).length).toBeLessThan(512 * 1024);
  });

  it('tiap wilayah 2 m tepat di kotaknya, tinggi sama dengan medan asli, tepi bersama sama persis, berkas kecil', () => {
    const files = readdirSync(`${WORLD_DIR}/bandung`).filter((f) => f.startsWith('far-'));
    expect(files).toHaveLength(side * side);
    const landmarks: number[] = [];
    for (let rz = 0; rz < side; rz++)
      for (let rx = 0; rx < side; rx++) {
        const r = region(rx, rz);
        expect(r.bytes).toBeLessThan(16 * 1024);
        expect(r.far.origin).toEqual({ x: rx * size, z: rz * size });
        expect(r.far.field.cell).toBe(FAR_VIEW.cell);
        const x1 = Math.min(stream.area.width, (rx + 1) * size);
        expect(r.far.origin.x + r.far.field.cols * r.far.field.cell).toBe(x1);
        let worst = 0;
        for (let z = r.far.origin.z; z <= Math.min(stream.area.height, (rz + 1) * size); z += 6)
          for (let x = r.far.origin.x; x <= x1; x += 6)
            worst = Math.max(worst, Math.abs(farHeight(r.far, x, z) - elevation(stream.area, x, z)));
        expect(worst).toBeLessThanOrEqual(FAR_VIEW.quantum);
        if (rx + 1 < side) {
          const next = region(rx + 1, rz);
          for (let z = r.far.origin.z; z < (rz + 1) * size && z < stream.area.height; z += 2)
            expect(farHeight(next.far, x1, z)).toBeCloseTo(farHeight(r.far, x1, z), 6);
        }
        for (const o of r.landmarks) {
          expect(isLandmark(o)).toBe(true);
          expect(Math.floor((o.x + o.w / 2) / size)).toBe(rx);
          expect(Math.floor((o.y + o.h / 2) / size)).toBe(rz);
          landmarks.push(o.id);
        }
        const mesh = farTerrain(r.far, { x0: rx * size, z0: rz * size, x1, z1: Math.min(stream.area.height, (rz + 1) * size) });
        const quads = (size / FAR_VIEW.cell) ** 2;
        expect(mesh.indices.length / 3).toBeLessThanOrEqual(quads * 2 * 1.1);
      }
    expect(landmarks.length).toBeGreaterThan(100);
    expect(new Set(landmarks).size).toBe(landmarks.length);
  });

  it('dunia 2,24 km: wilayah rinci yang dimuat sebatas jangkauan kabut, bukan seluruh dunia', () => {
    const grid = { cols: 9, rows: 9, size: FAR_VIEW.region };
    const fine = regionsNear(grid, 1100, 1100, FAR_VIEW.fineReach);
    expect(fine.length).toBeLessThanOrEqual(16);
    expect(fine.length).toBeGreaterThan(1);
    expect(regionsNear(grid, 1100, 1100, FAR_VIEW.keepReach).length).toBeGreaterThanOrEqual(fine.length);
    expect(FAR_VIEW.fineReach).toBeGreaterThanOrEqual(FAR_VIEW.fog.far);
    expect(FAR_VIEW.keepReach).toBeGreaterThan(FAR_VIEW.fineReach);
  });
});
