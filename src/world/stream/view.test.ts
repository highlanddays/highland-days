import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { GRAPHICS } from '../../config/graphics';
import { FAR_VIEW, STREAM, WATER, WORLD_CAMERA, WORLD_VECTOR } from '../../config/world';
import { decodeFar } from '../far/logic';
import { viewReach } from '../camera/logic';
import { elevation } from '../map/logic';
import { applyChunk, openStream } from '../vector/load';
import { chunkFile } from '../vector/stream';

describe('tanpa lubang di luar cincin chunk (P1B-09c2)', { timeout: 60_000 }, () => {
  it('jangkauan pandang naik seiring zoom, layar lebar & tanah yang lebih rendah', () => {
    const base = { ...WORLD_CAMERA, maxZoom: 1 };
    expect(viewReach(WORLD_CAMERA, 1)).toBeGreaterThan(viewReach(base, 1));
    expect(viewReach(WORLD_CAMERA, 2)).toBeGreaterThan(viewReach(WORLD_CAMERA, 1));
    expect(viewReach(WORLD_CAMERA, 1, 5)).toBeGreaterThan(viewReach(WORLD_CAMERA, 1));
    expect(viewReach({ ...WORLD_CAMERA, pitchDeg: 10 }, 1)).toBe(Infinity);
  });

  it('mode Tetap: kamera terjauh di layar terlebar tidak pernah melihat melewati tepi cincin mesh', () => {
    const reach = viewReach(WORLD_CAMERA, GRAPHICS.maxAspect, STREAM.drop);
    expect(reach).toBeLessThan(STREAM.radius * WORLD_VECTOR.chunk);
  });

  it('pulau Bandung: tanah dalam jarak satu chunk tidak pernah lebih rendah dari asumsi drop', () => {
    const dir = join(process.cwd(), 'public/assets/world');
    const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const { stream } = openStream(read('bandung.json'));
    if (!stream) throw new Error('indeks pulau tidak terbaca');
    for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile('bandung', c.cx, c.cz)));
    const area = stream.area;
    const step = 8;
    const span = WORLD_VECTOR.chunk;
    let worst = 0;
    for (let z = step / 2; z < area.height; z += step)
      for (let x = step / 2; x < area.width; x += step) {
        const here = elevation(area, x, z);
        for (let dz = -span; dz <= span; dz += step)
          for (let dx = -span; dx <= span; dx += step) {
            const px = x + dx;
            const pz = z + dz;
            if (px < 0 || pz < 0 || px >= area.width || pz >= area.height || Math.hypot(dx, dz) > span) continue;
            worst = Math.max(worst, here - elevation(area, px, pz));
          }
      }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(STREAM.drop);
  });

  it('mode Ikuti arah (kamera rendah) memandang cakrawala: medan jauh wajib ada, laut & kabut menutup sisanya (ADR-061)', () => {
    const low = WORLD_CAMERA.low;
    expect(viewReach({ ...WORLD_CAMERA, fov: low.fov, pitchDeg: low.pitchDeg, distance: low.distance, maxZoom: 1 }, 1)).toBe(Infinity);
    expect(FAR_VIEW.fog.far).toBeLessThan(FAR_VIEW.cameraFar);
    expect(WATER.look.sea.horizon).toBeGreaterThan(FAR_VIEW.fog.far);
  });

  it('pulau Bandung: medan jauh menutup seluruh pulau & tingginya sama dengan medan asli di titik kisinya', () => {
    const dir = join(process.cwd(), 'public/assets/world');
    const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const { stream } = openStream(read('bandung.json'));
    if (!stream?.index.far) throw new Error('data medan jauh tidak ada');
    for (const c of stream.index.chunks) applyChunk(stream, readChunk(chunkFile('bandung', c.cx, c.cz)));
    const far = decodeFar(stream.index.far);
    const { cols, rows, cell, data } = far.field;
    expect(cols * cell).toBe(stream.area.width);
    expect(rows * cell).toBe(stream.area.height);
    let worst = 0;
    for (let j = 0; j <= rows; j += 3)
      for (let i = 0; i <= cols; i += 3)
        worst = Math.max(worst, Math.abs((data[j * (cols + 1) + i] ?? 0) - elevation(stream.area, i * cell, j * cell)));
    expect(worst).toBeLessThanOrEqual(FAR_VIEW.quantum);
  });
});
