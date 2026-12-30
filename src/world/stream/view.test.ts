import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readChunk } from '../../../tests/world-files';
import { GRAPHICS } from '../../config/graphics';
import { FAR_VIEW, STREAM, WATER, WORLD_CAMERA, WORLD_FOG, WORLD_VECTOR } from '../../config/world';
import { decodeFar } from '../far/logic';
import { viewReach } from '../camera/logic';
import { elevation } from '../map/logic';
import { applyChunk, openStream } from '../vector/load';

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

  it('mode Tetap di pegunungan: tanah di luar cincin chunk tertutup medan jauh atau kabut penuh, securam apa pun turunannya (P1B-37b2b2b1)', () => {
    const ring = STREAM.radius * WORLD_VECTOR.chunk - WORLD_CAMERA.maxPan;
    const full = WORLD_FOG.near + (WORLD_FOG.far - WORLD_FOG.near) * 0.95;
    const p = (WORLD_CAMERA.pitchDeg * Math.PI) / 180;
    const t = Math.tan((WORLD_CAMERA.fov * Math.PI) / 360);
    const aspect = GRAPHICS.maxAspect;
    let open = 0;
    let bare = 0;
    let checked = 0;
    for (const zoom of [WORLD_CAMERA.minZoom, 1, WORLD_CAMERA.maxZoom]) {
      const d = WORLD_CAMERA.distance * zoom;
      const [h, back] = [Math.sin(p) * d, Math.cos(p) * d];
      for (let drop = 0; drop <= 300; drop += 2)
        for (let v = -1; v <= 1; v += 0.1)
          for (let u = -1; u <= 1; u += 0.1) {
            const dir = [u * t * aspect, -Math.sin(p) + Math.cos(p) * v * t, Math.cos(p) + Math.sin(p) * v * t] as const;
            if (dir[1] >= 0) continue;
            const s = (h + drop) / -dir[1];
            if (Math.hypot(dir[0] * s, -back + dir[2] * s) <= ring) continue;
            checked++;
            if (s < full && Math.hypot(dir[0] * s, -back + dir[2] * s) > WORLD_CAMERA.far) open++;
            if (s < full) bare++;
          }
    }
    expect(checked).toBeGreaterThan(0);
    expect(bare).toBeGreaterThan(0);
    expect(open).toBe(0);
    expect(WORLD_CAMERA.far).toBeGreaterThan(full);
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
    for (const c of stream.index.chunks) applyChunk(stream, readChunk('bandung', c.cx, c.cz));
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
