import { describe, expect, it } from 'vitest';
import { readChunk, readWorld } from '../../../tests/world-files';
import { isBlocked } from '../map/logic';
import { applyChunk, dropChunk, openStream } from '../vector/load';
import { decodeChunk, encodeChunk } from '../vector/pack';
import { chunkFile, isLandmark } from '../vector/stream';

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

describe('objek & tabrakan per chunk (P1B-37a3)', { timeout: 120_000 }, () => {
  const index = readWorld('bandung.json');
  const open = () => {
    const { stream } = openStream(index);
    if (!stream) throw new Error('indeks Bandung tidak terbaca');
    return stream;
  };
  const files = open().index.chunks.map(({ cx, cz }) => readChunk(chunkFile('bandung', cx, cz)));

  it('indeks hanya menyimpan objek global: tanpa prop & tabrakan, kecil, dengan daftar model & landmark', () => {
    const s = open();
    expect(s.index.objects.some((o) => o.kind === 'prop')).toBe(false);
    expect(s.index.collisions).toHaveLength(0);
    expect(new Set(s.index.objects.map((o) => o.kind))).toEqual(
      new Set(['spawn', 'door', 'bridge', 'npc_anchor', 'zone', 'waterfall', 'interact', 'road']),
    );
    expect(JSON.stringify({ ...s.index, far: undefined, landmarks: undefined }).length).toBeLessThan(10 * 1024);
    const props = files.flatMap((c) => c.objects);
    expect(props.length).toBeGreaterThan(500);
    expect(s.index.models).toEqual([...new Set(props.map((o) => String(o.props.model)))].sort());
    expect(s.index.landmarks?.map((o) => o.id).sort()).toEqual(
      props
        .filter(isLandmark)
        .map((o) => o.id)
        .sort(),
    );
  });

  it('setiap prop & tabrakan ada di chunk tempat titik tengahnya, id unik', () => {
    const ids = new Set<number>();
    for (const c of files) {
      for (const o of c.objects) {
        const p = center(o);
        expect([Math.floor(p.x / 64), Math.floor(p.y / 64)]).toEqual([c.cx, c.cz]);
        expect(ids.has(o.id)).toBe(false);
        ids.add(o.id);
      }
      for (const r of c.collisions) {
        const p = center(r);
        expect([Math.floor(p.x / 64), Math.floor(p.y / 64)]).toEqual([c.cx, c.cz]);
      }
    }
    expect(files.reduce((n, c) => n + c.collisions.length, 0)).toBeGreaterThan(300);
  });

  it('objek & tabrakan ikut dimuat dan dilepas bersama chunk-nya; tabrakan bangunan bekerja setelah chunk dimuat', () => {
    const s = open();
    const globals = s.area.objects.length;
    const withBox = files.find((c) => c.collisions.length > 0);
    if (!withBox) throw new Error('tidak ada chunk bertabrakan');
    const box = withBox.collisions[0];
    if (!box) throw new Error('kotak kosong');
    const p = center(box);
    expect(isBlocked(s.area, p.x, p.y)).toBe(false);
    applyChunk(s, withBox);
    expect(s.area.objects.length).toBe(globals + withBox.objects.length);
    expect(s.area.collisions).toHaveLength(withBox.collisions.length);
    expect(isBlocked(s.area, p.x, p.y)).toBe(true);
    for (const c of files) applyChunk(s, c);
    expect(s.area.objects.length).toBe(globals + files.reduce((n, c) => n + c.objects.length, 0));
    applyChunk(s, withBox);
    expect(s.area.objects.length).toBe(globals + files.reduce((n, c) => n + c.objects.length, 0));
    dropChunk(s, withBox.cx, withBox.cz);
    expect(s.area.objects.some((o) => withBox.objects.includes(o as never))).toBe(false);
    expect(isBlocked(s.area, p.x, p.y)).toBe(false);
  });

  it('bagian objek di berkas chunk utuh bolak-balik', () => {
    const c = files.find((f) => f.objects.length > 3);
    if (!c) throw new Error('tidak ada chunk berprop');
    const back = decodeChunk(encodeChunk(c));
    expect(back.objects).toEqual(c.objects);
    expect(back.collisions).toEqual(c.collisions);
  });
});
