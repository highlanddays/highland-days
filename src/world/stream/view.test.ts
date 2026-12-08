import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GRAPHICS } from '../../config/graphics';
import { STREAM, WORLD_CAMERA, WORLD_VECTOR } from '../../config/world';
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

  it('kamera terjauh di layar terlebar tidak pernah melihat melewati tepi cincin mesh', () => {
    const reach = viewReach(WORLD_CAMERA, GRAPHICS.maxAspect, STREAM.drop);
    expect(reach).toBeLessThan(STREAM.radius * WORLD_VECTOR.chunk);
  });

  it('pulau Bandung: tanah dalam jarak satu chunk tidak pernah lebih rendah dari asumsi drop', () => {
    const dir = join(process.cwd(), 'public/assets/world');
    const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const { stream } = openStream(read('bandung.json'));
    if (!stream) throw new Error('indeks pulau tidak terbaca');
    for (const c of stream.index.chunks) applyChunk(stream, read(chunkFile('bandung', c.cx, c.cz)));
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
});
