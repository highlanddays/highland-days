import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CINEMATIC, WORLD_FOG, WORLD_SKIRT } from '../../config/world';
import flightJson from '../../content/title-flight.json';
import { parseArea, standHeight, type AreaData } from '../../world/map/logic';
import { applyChunk, openStream, readBaked } from '../../world/vector/load';
import { chunkFile } from '../../world/vector/stream';
import { pitchDeg, shotAt, streamFocus, track, viewCorners, viewReach, type Shot } from './logic';
import { flightSchema } from './schema';

const square: Shot[] = [
  { at: [0, 10, 0], look: [10, 0, 0] },
  { at: [40, 10, 0], look: [40, 0, 10] },
  { at: [40, 10, 40], look: [30, 0, 40] },
  { at: [0, 10, 40], look: [0, 0, 30] },
];

describe('jalur kamera sinematik', () => {
  const tr = track(square, CINEMATIC.samples);

  it('melewati setiap titik kunci & tertutup (ujung kembali ke awal)', () => {
    const start = shotAt(tr, 0);
    expect(start.at).toEqual([0, 10, 0]);
    expect(start.look).toEqual([10, 0, 0]);
    const end = shotAt(tr, tr.total);
    end.at.forEach((v, i) => {
      expect(v).toBeCloseTo(start.at[i] ?? 0, 6);
    });
    expect(tr.total).toBeGreaterThan(150);
  });

  it('kecepatan merata: langkah jarak sama menghasilkan perpindahan hampir sama', () => {
    const step = tr.total / 200;
    const moves = Array.from({ length: 200 }, (_, i) => {
      const a = shotAt(tr, i * step).at;
      const b = shotAt(tr, (i + 1) * step).at;
      return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    });
    expect(Math.min(...moves) / Math.max(...moves)).toBeGreaterThan(0.9);
  });

  it('jarak negatif & lebih dari satu putaran dibungkus', () => {
    expect(shotAt(tr, -5).at).toEqual(shotAt(tr, tr.total - 5).at);
    expect(shotAt(tr, tr.total * 3 + 7).at[0]).toBeCloseTo(shotAt(tr, 7).at[0], 6);
  });

  it('fokus streaming berada di depan kamera sejauh lead secara mendatar', () => {
    expect(streamFocus({ at: [0, 10, 0], look: [10, 0, 0] }, 32)).toEqual({ x: 32, z: 0 });
    expect(streamFocus({ at: [5, 10, 5], look: [5, 0, 5] }, 32)).toEqual({ x: 5, z: 5 });
  });

  it('sudut pandang: kamera + 4 sudut jauh, jangkauan diukur dari fokus', () => {
    const shot: Shot = { at: [0, 0, 0], look: [0, 0, 10] };
    const corners = viewCorners(shot, 90, 1, 10);
    expect(corners).toHaveLength(5);
    expect(corners[0]).toEqual([0, 0, 0]);
    const far = corners.slice(1).map(([x, y, z]) => [Math.abs(x), Math.abs(y), z].map((v) => Math.round(v * 1e6) / 1e6));
    far.forEach((c) => {
      expect(c).toEqual([10, 10, 10]);
    });
    expect(viewReach(shot, { x: 0, z: 0 }, 90, 1, 10)).toBeCloseTo(Math.hypot(10, 10), 6);
  });
});

function loadArea(id: string): { area: AreaData; chunk: number | null } {
  const root = join(import.meta.dirname, '..', '..', '..', 'public', 'assets');
  const read = (f: string): unknown => JSON.parse(readFileSync(join(root, f), 'utf8'));
  const index = read('maps/index.json') as { vector: string[] };
  if (!index.vector.includes(id)) {
    const { area, issues } = parseArea(id, read(`maps/${id}.tmj`));
    if (!area) throw new Error(issues.join('; '));
    return { area, chunk: null };
  }
  const json = read(`world/${id}.json`);
  const { stream } = openStream(json);
  if (!stream) {
    const { area, issues } = readBaked(json);
    if (!area) throw new Error(issues.join('; '));
    return { area, chunk: null };
  }
  for (const c of stream.index.chunks) applyChunk(stream, read(`world/${chunkFile(id, c.cx, c.cz)}`));
  return { area: stream.area, chunk: stream.index.chunk };
}

describe('jalur kamera layar judul di dunia game asli (P1C-06b)', { timeout: 60_000 }, () => {
  const flight = flightSchema.parse(flightJson);
  const { area, chunk } = loadArea(flight.area);
  const tr = track(flight.keys, CINEMATIC.samples);
  const shots = Array.from({ length: Math.ceil(tr.total / 0.5) }, (_, i) => shotAt(tr, i * 0.5));
  const ground = (x: number, z: number) =>
    standHeight(area, Math.min(Math.max(x, 0), area.width - 0.01), Math.min(Math.max(z, 0), area.height - 0.01));

  it('satu putaran cukup panjang untuk sinematik', () => {
    expect(tr.total / flight.speed).toBeGreaterThanOrEqual(CINEMATIC.minLoopSeconds);
  });

  it('kamera selalu tinggi di atas medan & bangunan, tidak jauh dari tepi peta, dan selalu menyorot isi peta', () => {
    for (const { at, look } of shots) {
      expect(at[1] - ground(at[0], at[2])).toBeGreaterThanOrEqual(CINEMATIC.clearance);
      expect(Math.min(at[0], at[2], area.width - at[0], area.height - at[2])).toBeGreaterThan(-WORLD_SKIRT / 2);
      expect(look[0]).toBeGreaterThan(0);
      expect(look[2]).toBeGreaterThan(0);
      expect(look[0]).toBeLessThan(area.width);
      expect(look[2]).toBeLessThan(area.height);
    }
  });

  it.runIf(chunk !== null)('area streaming: semua yang terlihat sebelum tertutup kabut ada di cincin chunk 3×3 di sekitar fokus', () => {
    const far = flight.fog?.far ?? WORLD_FOG.far;
    const reach = Math.max(...shots.map((s) => viewReach(s, streamFocus(s, CINEMATIC.lead), CINEMATIC.fov, CINEMATIC.maxAspect, far)));
    expect(reach).toBeLessThanOrEqual(chunk ?? 0);
  });

  it('kamera menunduk landai sepanjang jalur: tidak mendongak, tidak menukik', () => {
    const pitches = shots.map(pitchDeg);
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(CINEMATIC.pitch.min);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(CINEMATIC.pitch.max);
  });
});
