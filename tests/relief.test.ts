import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config/balance';
import { BLOK, DARATAN, KAWASAN, TERRAIN_SHAPE, WATER } from '../src/config/world';
import { beyondSea, elevation, ledgeAt, tileIndex, type AreaData } from '../src/world/map/logic';
import { kindAt } from '../src/world/map/tiles';
import { readBaked } from '../src/world/vector/load';
import { streamChunk } from '../src/world/vector/pack';
import { streamIndexSchema } from '../src/world/vector/schema';
import { joinBaked } from '../src/world/vector/stream';
import { DETAIL_ZONES } from './places';
import { waterfallsOf } from '../src/world/water/logic';
import { springAt, springsOf } from '../src/world/water/spring';
import { readChunk } from './world-files';

const json: unknown = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'assets', 'world', 'bandung.json'), 'utf8'));
const index = streamIndexSchema.parse(json);
const { area: loaded } = readBaked(
  joinBaked(
    index,
    index.chunks.map((c) => streamChunk(readChunk('bandung', c.cx, c.cz))),
  ),
);
if (!loaded) throw new Error('bandung gagal dimuat');
const area: AreaData = loaded;

const GRID = 4;
const CLIMB = (PLAYER.maxStep / PLAYER.radius) * 0.95;
const crest = DARATAN.crest;
const nearCrest = (x: number, z: number, r: number) =>
  z < crest.band + r || (z < crest.until + r && (x < crest.band + r || x > area.width - crest.band - r));
const slope = (x: number, z: number) =>
  (Math.abs(elevation(area, x + 2, z) - elevation(area, x - 2, z)) + Math.abs(elevation(area, x, z + 2) - elevation(area, x, z - 2))) / 4;
const ledged = (x0: number, z0: number, x1: number, z1: number) => {
  for (let t = 0; t <= 1; t += 0.0078125) if (ledgeAt(area, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) > 0) return true;
  return false;
};
const centre = (k: { x: number; z: number; w: number; h: number }): [number, number] => [k.x + k.w / 2, k.z + k.h / 2];
const at = ([x, z]: readonly [number, number]) => elevation(area, x, z);
const terrace = (id: string) => {
  const t = DARATAN.terraces.find((r) => r.id === id);
  if (!t) throw new Error(id);
  return centre(t);
};
const dome = (id: string): [number, number] => {
  const d = DARATAN.domes.find((r) => r.id === id);
  if (!d) throw new Error(id);
  return [d.x, d.z];
};
const city = centre(KAWASAN.buahbatu);
const beach = centre(KAWASAN.pantai);

function macroReach(from: readonly [number, number]): (p: readonly [number, number]) => boolean {
  const cols = Math.floor(area.width / GRID);
  const rows = Math.floor(area.height / GRID);
  const pos = (i: number): [number, number] => [((i % cols) + 0.5) * GRID, (Math.floor(i / cols) + 0.5) * GRID];
  const open = new Uint8Array(cols * rows);
  for (let i = 0; i < open.length; i++) {
    const [x, z] = pos(i);
    open[i] = beyondSea(area, x, z) || slope(x, z) > CLIMB ? 0 : 1;
  }
  const cell = ([x, z]: readonly [number, number]) => Math.floor(z / GRID) * cols + Math.floor(x / GRID);
  const seen = new Uint8Array(cols * rows);
  const first = cell(from);
  seen[first] = 1;
  const queue = [first];
  for (const i of queue) {
    const ci = i % cols;
    const cj = Math.floor(i / cols);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const ni = ci + di;
      const nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const n = nj * cols + ni;
      if (seen[n] === 1 || open[n] !== 1) continue;
      const [ax, az] = pos(i);
      const [bx, bz] = pos(n);
      if (ledged(ax, az, bx, bz)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return (p) => seen[cell(p)] === 1;
}

describe('daratan Bandung & relief makro (P1B-37b2b2b1)', () => {
  it('kota lama berada di cekungan setinggi dataran, pantai di permukaan laut', () => {
    expect(at(city)).toBeGreaterThan(DARATAN.land.height - 1);
    expect(at(city)).toBeLessThan(DARATAN.land.height + 5);
    expect(at(beach)).toBeLessThan(4);
    expect(KAWASAN.buahbatu.lift).toBe(BLOK.buahbatu.lift);
  });

  it('ketinggian berurutan seperti aslinya: Dago < Dago atas < Lembang < Tangkuban, Soreang < Ciwidey < Kawah Putih, Pangalengan di atas cekungan', () => {
    expect(at(terrace('dago'))).toBeGreaterThan(at(city));
    expect(at(terrace('dago_atas'))).toBeGreaterThan(at(terrace('dago')));
    expect(at(terrace('lembang'))).toBeGreaterThan(at(terrace('dago_atas')));
    expect(at(dome('tangkuban'))).toBeGreaterThan(at(terrace('lembang')) + 50);
    expect(at(terrace('soreang'))).toBeGreaterThan(at(city));
    expect(at(terrace('ciwidey'))).toBeGreaterThan(at(terrace('soreang')));
    expect(at(dome('kawah_putih'))).toBeGreaterThan(at(terrace('ciwidey')) + 50);
    expect(at(terrace('pangalengan'))).toBeGreaterThan(at(city) + 50);
  });

  it('bukan pulau: utara, barat & timur daratan berbatas pegunungan; laut hanya di selatan', () => {
    for (let s = 0; s < area.width; s += 8) {
      expect(beyondSea(area, s, 2), `utara ${String(s)}`).toBe(false);
      expect(beyondSea(area, 2, Math.min(s, DARATAN.land.south)), `barat ${String(s)}`).toBe(false);
      expect(beyondSea(area, area.width - 2, Math.min(s, DARATAN.land.south)), `timur ${String(s)}`).toBe(false);
      expect(beyondSea(area, s, area.height - 2), `selatan ${String(s)}`).toBe(true);
    }
    for (let z = 0; z < DARATAN.land.south; z += 16)
      for (let x = 0; x < area.width; x += 16) if (beyondSea(area, x, z)) throw new Error(`laut di daratan ${String(x)},${String(z)}`);
  });

  it('pantai dipisah dataran tinggi Pangalengan dari kota, bukan bersebelahan', () => {
    let top = 0;
    for (let t = 0; t <= 1; t += 0.01) top = Math.max(top, at([city[0] + (beach[0] - city[0]) * t, city[1] + (beach[1] - city[1]) * t]));
    expect(top).toBeGreaterThan(at(city) + 50);
    expect(Math.hypot(beach[0] - city[0], beach[1] - city[1])).toBeGreaterThan(700);
  });

  it('semua dataran, puncak & pantai bisa didaki dari kota (aturan langkah pemain); puncak punggung batas dikelilingi tebing', () => {
    const reach = macroReach(city);
    const goals: [string, [number, number]][] = [
      ...DARATAN.terraces.map((t): [string, [number, number]] => [t.id, centre(t)]),
      ...DARATAN.domes.map((d): [string, [number, number]] => [d.id, [d.x, d.z]]),
      ...DARATAN.peaks.map((k): [string, [number, number]] => [`puncak ${k.id}`, [k.x, k.z]]),
      ['pantai', beach],
    ];
    expect(goals.filter(([, p]) => !reach(p)).map(([id]) => id)).toEqual([]);
    for (const x of [area.width * 0.3, area.width * 0.7])
      expect(ledgeAt(area, x, crest.band + crest.cliff / 2), 'tebing utara').toBeGreaterThan(0);
    const ridge: [number, number][] = [
      [area.width * 0.2, DARATAN.crest.band / 2],
      [DARATAN.crest.band / 2, area.height / 2],
      [area.width - DARATAN.crest.band / 2, area.height / 2],
    ];
    for (const p of ridge) {
      expect(at(p)).toBeGreaterThan(DARATAN.crest.height - 1);
      expect(reach(p), `punggung ${String(p[0])},${String(p[1])}`).toBe(false);
    }
  }, 60_000);

  it('lereng makro di luar kawasan rinci & tebing punggung tidak pernah securam tebing batu (medan chunk tetap dalam anggaran segitiga)', () => {
    const zones = DETAIL_ZONES.bandung ?? [];
    const inZone = (x: number, z: number) => zones.some((b) => x >= b.x0 - 8 && x < b.x1 + 8 && z >= b.y0 - 8 && z < b.y1 + 8);
    let worst = 0;
    let where = '';
    const d = 1;
    for (let z = 2; z < area.height - 2; z += 2)
      for (let x = 2; x < area.width - 2; x += 2) {
        if (inZone(x, z) || beyondSea(area, x, z) || nearCrest(x, z, crest.cliff + 4)) continue;
        const g = Math.hypot(at([x + d, z]) - at([x - d, z]), at([x, z + d]) - at([x, z - d])) / (2 * d);
        if (g > worst) [worst, where] = [g, `${String(x)},${String(z)}`];
      }
    expect(worst, where).toBeLessThan(TERRAIN_SHAPE.rockGrade);
  });
});

describe('kawasan di teras kotanya (P1B-37b2b2b2a)', () => {
  const TOWNS = ['lembang', 'dago', 'braga', 'cihampelas', 'ciwidey', 'buahbatu', 'tangkuban', 'air_panas'] as const;
  type Town = (typeof TOWNS)[number];
  const spawn = (id: string): [number, number] => {
    const p = area.spawns[id];
    if (!p) throw new Error(id);
    return [p.x, p.y];
  };
  const gap = (a: Town, b: Town) => {
    const [p, q] = [centre(KAWASAN[a]), centre(KAWASAN[b])];
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
  };

  it('tiap kawasan berdiri di ketinggian terasnya', () => {
    for (const id of [...TOWNS, 'kos', 'panggung'] as const) {
      const k = KAWASAN[id];
      expect(Math.abs(at(centre(k)) - k.lift), id).toBeLessThan(4);
    }
  });

  it('arah antar kawasan seperti peta asli: Tangkuban–Lembang–Dago–Braga dari utara ke selatan, Buahbatu tenggara, Ciwidey barat daya', () => {
    const z = (id: Town) => centre(KAWASAN[id])[1];
    const x = (id: Town) => centre(KAWASAN[id])[0];
    expect(z('tangkuban')).toBeLessThan(z('lembang'));
    expect(z('lembang')).toBeLessThan(z('dago'));
    expect(z('dago')).toBeLessThan(z('braga'));
    expect(z('buahbatu')).toBeGreaterThan(z('braga'));
    expect(x('buahbatu')).toBeGreaterThan(x('braga') + 200);
    expect(x('ciwidey')).toBeLessThan(x('cihampelas') - 400);
    expect(z('ciwidey')).toBeGreaterThan(z('dago'));
  });

  it('antar kota berjauhan, tidak lagi berdempetan di satu pulau 320 m', () => {
    expect(gap('lembang', 'dago')).toBeGreaterThan(280);
    expect(gap('dago', 'braga')).toBeGreaterThan(180);
    expect(gap('braga', 'buahbatu')).toBeGreaterThan(280);
    expect(gap('cihampelas', 'ciwidey')).toBeGreaterThan(450);
    expect(gap('lembang', 'tangkuban')).toBeGreaterThan(250);
    expect(gap('lembang', 'air_panas')).toBeGreaterThan(200);
  });

  it('semua kawasan tersambung jalan dari Braga (jembatan dihitung) & jalannya bisa dilewati berlari', () => {
    const { width: W, height: H } = area;
    const road = new Uint8Array(W * H);
    for (let i = 0; i < road.length; i++) if (['asphalt', 'path', 'paving'].includes(kindAt(area.terrain, i) ?? '')) road[i] = 1;
    for (const b of area.objects)
      if (b.kind === 'bridge' && b.props.style !== 'pier')
        for (let y = Math.floor(b.y); y < b.y + b.h; y++) for (let x = Math.floor(b.x); x < b.x + b.w; x++) road[y * W + x] = 1;
    const nearRoad = ([x, z]: readonly [number, number], hit: (i: number) => boolean): number => {
      for (let r = 0; r <= 8; r++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            const i = tileIndex(area, Math.floor(x) + dx, Math.floor(z) + dz);
            if (hit(i)) return i;
          }
      return -1;
    };
    const seen = new Uint8Array(W * H);
    const queue = [nearRoad(spawn('braga'), (i) => road[i] === 1)];
    expect(queue[0]).toBeGreaterThanOrEqual(0);
    seen[queue[0] ?? 0] = 1;
    const steep: string[] = [];
    for (const i of queue) {
      const [cx, cz] = [i % W, Math.floor(i / W)];
      if (kindAt(area.terrain, i) !== 'water' && slope(cx + 0.5, cz + 0.5) > CLIMB && ledgeAt(area, cx + 0.5, cz + 0.5) === 0)
        steep.push(`${String(cx)},${String(cz)}`);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const n = (cz + dz) * W + cx + dx;
          if (road[n] !== 1 || seen[n] === 1) continue;
          seen[n] = 1;
          queue.push(n);
        }
    }
    expect(TOWNS.filter((id) => nearRoad(spawn(id), (i) => seen[i] === 1) < 0)).toEqual([]);
    expect(steep).toEqual([]);
  });
});

describe('pemandian air panas di lereng timur Tangkuban (P1B-37b2b2b2b1)', () => {
  const { x, z, lift } = KAWASAN.air_panas;
  const springs = springsOf(area)
    .filter((s) => s.type === 'hot')
    .sort((a, b) => a.surface - b.surface);

  it('tiga kolam berundak dari bawah ke atas, masing-masing rata di terasnya', () => {
    expect(springs.map((s) => Math.round(s.surface - WATER.surface))).toEqual([lift, lift + 2, lift + 4]);
    for (const s of springs) {
      const levels = new Set<number>();
      for (let a = 0; a < Math.PI * 2; a += 0.3)
        for (let r = 0; r < s.radius - 1.5; r += 0.5) {
          const [px, pz] = [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r];
          if (springAt(area, springs, px, pz) === s) levels.add(area.heights[tileIndex(area, Math.floor(px), Math.floor(pz))] ?? 0);
        }
      expect(levels.size).toBe(1);
    }
    for (const [low, high] of [
      [springs[0], springs[1]],
      [springs[1], springs[2]],
    ])
      expect((high?.z ?? 0) + 10).toBeLessThan(low?.z ?? 0);
  });

  it('air mengalir dari kolam ke kolam lewat dua air terjun menghadap selatan', () => {
    const falls = waterfallsOf(area).filter((w) => w.from.x > x && w.from.x < x + KAWASAN.air_panas.w && w.from.z > z && w.from.z < z + 60);
    expect(falls.map((w) => [w.dir, Math.round(w.top - w.bottom)])).toEqual([
      ['s', 2],
      ['s', 2],
    ]);
  });

  it('lebih tinggi dari Lembang, lebih rendah dari puncak Tangkuban; lereng potongannya tidak jadi tebing curam', () => {
    expect(lift).toBeGreaterThan(at(terrace('lembang')));
    expect(lift + 4).toBeLessThan(at(dome('tangkuban')) - 40);
    let steepest = 0;
    for (let pz = z - 20; pz < z + 4; pz += 2)
      for (let px = x; px < x + KAWASAN.air_panas.w; px += 2) steepest = Math.max(steepest, slope(px, pz));
    expect(steepest).toBeLessThan(TERRAIN_SHAPE.rockGrade);
  });

  it('jalan batu dari gerbang sampai kolam teratas landai untuk dilewati sambil berlari', () => {
    const walk: [number, number][] = [
      [25, 62],
      [25, 57],
      [35, 55],
      [39, 50],
      [39, 38],
      [36.5, 31],
      [35.5, 23],
      [34, 16],
    ];
    for (let i = 1; i < walk.length; i++) {
      const [ax, az] = walk[i - 1] ?? [0, 0];
      const [bx, bz] = walk[i] ?? [0, 0];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let k = 0; k < n; k++) {
        const [px, pz] = [x + ax + ((bx - ax) * k) / n, z + az + ((bz - az) * k) / n];
        const [qx, qz] = [px + (bx - ax) / n, pz + (bz - az) / n];
        expect(Math.abs(at([qx, qz]) - at([px, pz])), `${px.toFixed(1)},${pz.toFixed(1)}`).toBeLessThan(0.75);
      }
    }
  });
});

describe('kawah di puncak Tangkuban (P1B-37b2b2b2b2)', () => {
  const { x, z, lift } = KAWASAN.kawah;
  const lakes = springsOf(area)
    .filter((s) => s.type === 'crater')
    .sort((a, b) => b.radius - a.radius);
  const lake = lakes[0] ?? { x: 0, z: 0, radius: 0, surface: 0 };
  const deck: [number, number] = [x + 50, z + 88];
  const round = Array.from({ length: 24 }, (_, i): [number, number] => [
    Math.cos((i / 24) * Math.PI * 2),
    Math.sin((i / 24) * Math.PI * 2),
  ]);

  it('danau kawah & dua kolam lumpur di dasar, dikelilingi bibir yang jauh lebih tinggi di semua arah', () => {
    expect(lakes).toHaveLength(3);
    expect(new Set(lakes.map((s) => s.surface)).size).toBe(1);
    for (const [dx, dz] of round) {
      let top = 0;
      for (let r = 20; r <= 56; r += 1) top = Math.max(top, at([lake.x + dx * r, lake.z + dz * r]));
      expect(top - lake.surface, `arah ${dx.toFixed(1)},${dz.toFixed(1)}`).toBeGreaterThan(8);
    }
  });

  it('dinding atas tebing batu: tidak bisa dituruni dari sisi mana pun', () => {
    for (const [dx, dz] of round)
      expect(ledged(lake.x + dx * 20, lake.z + dz * 13, lake.x + dx * 56, lake.z + dz * 56), `arah ${dx.toFixed(1)},${dz.toFixed(1)}`).toBe(
        true,
      );
    const reach = macroReach(centre(KAWASAN.lembang));
    expect(reach(deck), 'pelataran').toBe(true);
    expect(reach([lake.x, lake.z + lake.radius + 6]), 'dasar kawah').toBe(false);
  }, 60_000);

  it('pelataran pandang datar, menghadap danau, di ujung jalur pendakian', () => {
    for (let px = x + 38; px <= x + 62; px += 2)
      for (let pz = z + 82; pz <= z + 91; pz += 1) expect(Math.abs(at([px, pz]) - lift)).toBeLessThan(0.05);
    const eye = lift + 2.5;
    const [ex, ez] = [x + 50, z + 87];
    const target = lake.surface + 0.2;
    for (let t = 0.05; t < 0.98; t += 0.01)
      expect(at([ex + (lake.x - ex) * t, ez + (lake.z - ez) * t]), `pandangan ${t.toFixed(2)}`).toBeLessThan(eye + (target - eye) * t);
  });

  it('bibir & lereng luar kawah tetap bisa dijalani (di bawah batas tebing batu)', () => {
    let steepest = 0;
    for (let pz = z - 16; pz < z + 110; pz += 2)
      for (let px = x - 16; px < x + 116; px += 2) {
        const d = Math.hypot((px - lake.x) / 44, (pz - lake.z) / 37);
        if (d > 1) steepest = Math.max(steepest, Math.hypot(at([px + 1, pz]) - at([px - 1, pz]), at([px, pz + 1]) - at([px, pz - 1])) / 2);
      }
    expect(steepest).toBeLessThan(TERRAIN_SHAPE.rockGrade);
  });
});
