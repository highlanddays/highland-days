import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APRON, AREA_IDS, FISHER_STALL, HILL, MINIMARKET, NATURE, PROP_MODELS, RUKO, SWASH, TENDA, TITLE_START } from '../src/config/world';
import { isI18nKey } from '../src/content/i18n';
import { PLAYER } from '../src/config/balance';
import {
  bodyBlocked,
  bridgesOf,
  elevation,
  heightfieldOf,
  isBlocked as isBlockedAt,
  tileIndex,
  tileLevel,
  walkLevel,
} from '../src/world/map/logic';
import { fieldDistance, nearSea, shoreField } from '../src/world/water/swash';
import { cropShore } from '../src/world/water/shoreFile';
import { pockets, reachFrom, reached } from '../src/world/map/reach';
import { readBaked } from '../src/world/vector/load';
import { streamIndexSchema } from '../src/world/vector/schema';
import { streamChunk } from '../src/world/vector/pack';
import { joinBaked } from '../src/world/vector/stream';
import { readChunk } from './world-files';
import { DETAIL_ZONES, di, pulau } from './places';

const [OX, OZ] = di('kota', 0, 0);
const [DAGO_X] = di('dago', 0, 0);
const [TENT_X, TENT_Z] = pulau(197, 210);
const roadZ = (x: number) => OZ + 168 + (x - OX - 126) * 0.05;
import { DEFAULT_BUILDING } from '../src/world/props/buildings';
import { TEXT_PROPS } from '../src/world/props/registry';
import { waterfallOf } from '../src/world/water/logic';
import { panggungDepth, stairFootprint, type PanggungStair } from '../src/world/props/panggung-plan';
import { kosBlocks, kosExtent, kosSize } from '../src/world/props/kos-plan';
import { kosGangShape } from '../src/world/props/kos-gang-plan';
import { tendaBlocks } from '../src/world/props/tenda-plan';
import { fisherBlocks, turnPoint } from '../src/world/props/fisher-plan';
import { kindAt, terrainList } from '../src/world/map/tiles';

const REACH = { step: 0.25, pocket: 0.5, timeout: 180_000 };
const SHORE_BAKE_MS = 20_000;
const dir = join(import.meta.dirname, '..', 'public', 'assets', 'maps');
const worldDir = join(import.meta.dirname, '..', 'public', 'assets', 'world');
const ids = readdirSync(worldDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -'.json'.length))
  .sort();
const readWorld = (id: string): unknown => {
  const json: unknown = JSON.parse(readFileSync(join(worldDir, `${id}.json`), 'utf8'));
  const index = streamIndexSchema.safeParse(json);
  if (!index.success) return json;
  const chunk = (cx: number, cz: number) => streamChunk(readChunk(id, cx, cz));
  return joinBaked(
    index.data,
    index.data.chunks.map((c) => chunk(c.cx, c.cz)),
  );
};
const parsed = new Map(ids.map((id) => [id, readBaked(readWorld(id))]));
const planned = new Set<string>(AREA_IDS);

describe('aturan dunia vektor (docs/10 §6, P1B-10d)', () => {
  it('index.json mendaftar semua area dunia (dipakai transisi area)', () => {
    const manifest = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as { areas: string[] };
    expect(manifest).toEqual({ areas: ids });
  });
  it('tidak ada lagi peta petak .tmj, atlas petak, atau generator scripts/maps', () => {
    expect(readdirSync(dir)).toEqual(['index.json']);
    expect(existsSync(join(dir, '..', 'tilesets'))).toBe(false);
    expect(existsSync(join(import.meta.dirname, '..', 'scripts', 'maps'))).toBe(false);
  });
  it('minimal ada peta sandbox & setiap peta terdaftar di AREA_IDS', () => {
    expect(ids).toContain('sandbox');
    expect(ids.filter((id) => !planned.has(id))).toEqual([]);
  });
  it('setiap area (kecuali sandbox) terjangkau lewat pintu dari titik mulai game', () => {
    const seen = new Set<string>([TITLE_START.area]);
    const queue: string[] = [TITLE_START.area];
    for (let id = queue.shift(); id !== undefined; id = queue.shift())
      for (const o of parsed.get(id)?.area?.objects ?? [])
        if (o.kind === 'door' && parsed.has(String(o.props.targetArea)) && !seen.has(String(o.props.targetArea))) {
          seen.add(String(o.props.targetArea));
          queue.push(String(o.props.targetArea));
        }
    expect(ids.filter((id) => id !== 'sandbox' && !seen.has(id))).toEqual([]);
  });
  describe.each(ids)('%s', (id) => {
    const { area, issues } = parsed.get(id) ?? { area: null, issues: ['tidak terbaca'] };
    const objects = area?.objects ?? [];
    it('lolos skema & konvensi', () => {
      expect(issues).toEqual([]);
    });
    it('setiap pintu punya tujuan terdaftar; kalau area tujuannya sudah ada, spawn tujuannya wajib ada', () => {
      const doors = objects.filter((o) => o.kind === 'door');
      expect(doors.filter((o) => !planned.has(String(o.props.targetArea))).map((o) => String(o.props.targetArea))).toEqual([]);
      const broken = doors.filter((o) => {
        const spawns = parsed.get(String(o.props.targetArea))?.area?.spawns;
        return spawns !== undefined && !(String(o.props.targetSpawn) in spawns);
      });
      expect(broken.map((o) => `${String(o.props.targetArea)}/${String(o.props.targetSpawn)}`)).toEqual([]);
    });
    it('prop memakai model yang dikenal & teks papan nama memakai kunci i18n yang ada', () => {
      const props = objects.filter((o) => o.kind === 'prop');
      expect(props.map((o) => o.props.model).filter((m) => !(PROP_MODELS as readonly unknown[]).includes(m))).toEqual([]);
      const texts = props.flatMap((o) => TEXT_PROPS.map((k) => o.props[k]).filter((v) => v !== undefined));
      expect(texts.filter((v) => !isI18nKey(v))).toEqual([]);
    });
    it('setiap titik baca (interact board:*) punya papan buletin fisik dalam 1,5 m', () => {
      const center = (o: (typeof objects)[number]) => [o.x + o.w / 2, o.y + o.h / 2] as const;
      const boards = objects.filter((o) => o.kind === 'prop' && o.props.model === 'bulletin_board').map(center);
      const reads = objects.filter((o) => o.kind === 'interact' && String(o.props.action).startsWith('board:'));
      const bare = reads.filter((o) => {
        const [x, y] = center(o);
        return !boards.some(([bx, by]) => Math.hypot(bx - x, by - y) <= 1.5);
      });
      expect(bare.map((o) => String(o.props.action))).toEqual([]);
    });
    it('setiap spawn berada di tempat bebas (pemain tidak muncul terjebak)', () => {
      if (!area) return;
      const stuck = Object.entries(area.spawns).filter(([, p]) => bodyBlocked(area, p.x, p.y, walkLevel(area, p.x, p.y), PLAYER));
      expect(stuck.map(([k]) => k)).toEqual([]);
    });
    it(
      'semua dataran & spawn terjangkau dari titik awal (jalan kaki, tangga, atau lompat undakan rendah)',
      () => {
        if (!area) return;
        const inside = (b: { x0: number; y0: number; x1: number; y1: number } | undefined, p: { x: number; y: number }) =>
          !b || (p.x >= b.x0 && p.x < b.x1 && p.y >= b.y0 && p.y < b.y1);
        for (const box of DETAIL_ZONES[id] ?? [undefined]) {
          const spawns = Object.entries(area.spawns).filter(([, p]) => inside(box, p));
          const start = (inside(box, area.spawns.start ?? { x: -1, y: -1 }) ? area.spawns.start : undefined) ?? spawns[0]?.[1];
          if (!start) continue;
          const reach = reachFrom(area, start, PLAYER, REACH.step, PLAYER.jumpHeight, box);
          const lost = pockets(area, reach)
            .filter((p) => p.size >= REACH.pocket)
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)} (${p.size.toFixed(1)} m², tinggi ${p.level.toFixed(1)})`);
          expect(lost).toEqual([]);
          const away = spawns.filter(([, p]) => !reached(reach, p.x, p.y));
          expect(away.map(([k]) => k)).toEqual([]);
        }
        const zones = DETAIL_ZONES[id];
        if (zones)
          expect(
            Object.entries(area.spawns)
              .filter(([, p]) => !zones.some((b) => inside(b, p)))
              .map(([k]) => k),
          ).toEqual([]);
      },
      REACH.timeout,
    );
    it('kontur: ladang, air, bangunan & tepi peta tetap datar; lereng tidak terlalu curam', () => {
      if (!area) return;
      const h = (x: number, y: number) =>
        elevation(area, x, y) - tileLevel(area, Math.min(area.width - 1, x), Math.min(area.height - 1, y));
      const spread = (x0: number, y0: number, x1: number, y1: number) => {
        const v: number[] = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) v.push(h(x, y));
        return Math.max(...v) - Math.min(...v);
      };
      const bad: string[] = [];
      for (let y = 0; y < area.height; y++)
        for (let x = 0; x < area.width; x++) {
          const i = tileIndex(area, x, y);
          if (area.farmable[i] && spread(x, y, x + 1, y + 1) > HILL.flatTolerance) bad.push(`ladang ${x},${y}`);
        }
      const bank = [-2, -1, 0, 1];
      const wet = (x: number, y: number) =>
        bank.some((dy) =>
          bank.some((dx) => {
            const tx = x + dx;
            const ty = y + dy;
            return tx >= 0 && ty >= 0 && tx < area.width && ty < area.height && kindAt(area.terrain, tileIndex(area, tx, ty)) === 'water';
          }),
        );
      const edgeBad = (x: number, y: number) =>
        wet(x, y)
          ? elevation(area, x, y) - (area.heights[tileIndex(area, Math.min(area.width - 1, x), Math.min(area.height - 1, y))] ?? 0) >
            HILL.flatTolerance
          : Math.abs(h(x, y)) > HILL.flatTolerance;
      const skirted = area.settings.sea !== true;
      if (skirted) for (let x = 0; x <= area.width; x++) for (const y of [0, area.height]) if (edgeBad(x, y)) bad.push(`tepi ${x},${y}`);
      if (skirted) for (let y = 0; y <= area.height; y++) for (const x of [0, area.width]) if (edgeBad(x, y)) bad.push(`tepi ${x},${y}`);
      for (const c of area.collisions.filter((r) => r.w >= HILL.solidMin && r.h >= HILL.solidMin))
        if (spread(Math.floor(c.x), Math.floor(c.y), Math.ceil(c.x + c.w), Math.ceil(c.y + c.h)) > HILL.flatTolerance)
          bad.push(`bangunan ${c.x},${c.y}`);
      expect(bad).toEqual([]);
    });
    it('air terjun sah: ada air di atas & di bawah tebing, dan air jatuh ke bawah', () => {
      if (!area) return;
      const falls = objects.filter((o) => o.kind === 'waterfall');
      expect(falls.filter((o) => waterfallOf(area, o) === null).map((o) => `${String(o.x)},${String(o.y)}`)).toEqual([]);
    });
    it('jembatan melintasi air & kedua ujungnya di darat', () => {
      if (!area) return;
      const isWater = (x: number, y: number) => kindAt(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y))) === 'water';
      const bad = bridgesOf(area).filter((b) => {
        const at = (u: number) => isWater(b.cx + b.ux * u, b.cy + b.uy * u);
        const half = b.length / 2;
        const spans = Array.from({ length: Math.ceil(b.length * 2) }, (_, i) => at(-half + (i + 0.5) / 2)).some(Boolean);
        if (b.style === 'pier') return at(-half - 0.3) || !at(half - 0.5);
        return !spans || at(-half - 0.3) || at(half + 0.3);
      });
      expect(bad.map((b) => `${String(b.x)},${String(b.y)}`)).toEqual([]);
    });
    it('dermaga berpangkal di darat & berujung di laut (P1B-18a)', () => {
      if (!area) return;
      const isWater = (x: number, y: number) => kindAt(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y))) === 'water';
      for (const b of bridgesOf(area).filter((x) => x.style === 'pier')) {
        const half = b.length / 2;
        expect(isWater(b.cx - b.ux * (half + 0.3), b.cy - b.uy * (half + 0.3))).toBe(false);
        const wet = Array.from({ length: 21 }, (_, i) =>
          isWater(b.cx + b.ux * (-half + (b.length * i) / 20), b.cy + b.uy * (-half + (b.length * i) / 20)),
        );
        expect(wet.at(-1)).toBe(true);
        expect(wet.filter(Boolean).length).toBeGreaterThan(wet.length / 2);
      }
    });
    it('properti bangunan dikenal kit (tanpa salah ketik)', () => {
      const known = new Set(['model', 'rotation', ...Object.keys(DEFAULT_BUILDING)]);
      const keys = objects.filter((o) => o.kind === 'prop' && o.props.model === 'building').flatMap((o) => Object.keys(o.props));
      expect(keys.filter((k) => !known.has(k))).toEqual([]);
    });
  });
});

describe('ruko berderet & minimarket di tepi jalan besar Cihampelas–Braga (P1B-25b1)', () => {
  const area = parsed.get('bandung')?.area;
  if (!area) throw new Error('peta bandung tidak ada');
  const road = (Math.atan2(2, 40) * 180) / Math.PI;
  const shops = area.objects.filter((o) => o.kind === 'prop' && (o.props.model === 'ruko' || o.props.model === 'minimarket'));
  const facing = (o: (typeof shops)[number]) => {
    const a = (Number(o.props.rotation) * Math.PI) / 180;
    return { ax: Math.cos(a), az: Math.sin(a), fx: -Math.sin(a), fz: Math.cos(a) };
  };

  it('dua deret ruko saling berhadapan & satu minimarket, semuanya sejajar jalan (selisih < 0,1°)', () => {
    expect(shops.map((o) => o.props.model).sort()).toEqual(['minimarket', 'ruko', 'ruko']);
    for (const o of shops) {
      const turn = (((Number(o.props.rotation) - road) % 180) + 180) % 180;
      expect(Math.min(turn, 180 - turn)).toBeLessThan(0.1);
    }
    const rows = shops.filter((o) => o.props.model === 'ruko').map((o) => facing(o).fz);
    expect(rows.some((z) => z > 0.99) && rows.some((z) => z < -0.99)).toBe(true);
  });

  it('badan bangunan menghalangi, selasar/teras di depannya bisa dilalui & menghadap jalan', () => {
    for (const o of shops) {
      const { ax, az, fx, fz } = facing(o);
      expect(isBlockedAt(area, o.x, o.y)).toBe(true);
      const depth = o.props.model === 'ruko' ? Number(o.props.d) : 8;
      const out = depth / 2 + (o.props.model === 'ruko' ? 1 : 1.2);
      for (const along of [-2, 0, 2]) {
        const x = o.x + fx * out + ax * along;
        const y = o.y + fz * out + az * along;
        expect(bodyBlocked(area, x, y, walkLevel(area, x, y), PLAYER), `${String(o.props.model)} ${String(x)},${String(y)}`).toBe(false);
      }
      const ahead = { x: o.x + fx * (depth / 2 + 8), y: o.y + fz * (depth / 2 + 8) };
      expect(Math.abs(ahead.y - roadZ(ahead.x))).toBeLessThan(Math.abs(o.y - roadZ(o.x)));
    }
  });

  it('medan tidak menyembul di atas lantai, selasar, teras & parkir', () => {
    const { w, d, base, teras, parking } = MINIMARKET;
    for (const o of shops) {
      const a = (Number(o.props.rotation) * Math.PI) / 180;
      const ground = tileLevel(area, Math.floor(o.x), Math.floor(o.y));
      const lot = d / 2 + teras.d + parking.d;
      const walk = RUKO.d / 2 + RUKO.walk;
      const zones: [number, number, number, number, number][] =
        o.props.model === 'ruko'
          ? [
              [(Number(o.props.units) * RUKO.unit) / 2, -RUKO.d / 2, walk, RUKO.base, RUKO.base],
              [(Number(o.props.units) * RUKO.unit) / 2, walk, walk + RUKO.curb + APRON.bite, RUKO.base, -APRON.sink],
            ]
          : [
              [w / 2, -d / 2, d / 2, base, base],
              [w / 2 + 0.2, d / 2, d / 2 + teras.d, teras.slab, teras.slab],
              [w / 2 + 0.2, d / 2 + teras.d, lot, parking.slab, parking.slab],
              [w / 2 + 0.2, lot, lot + parking.gap + APRON.bite, parking.slab, -APRON.sink],
            ];
      for (const [half, z0, z1, from, to] of zones)
        for (let lx = -half; lx <= half; lx += 0.25)
          for (let lz = z0; lz <= z1; lz += 0.25) {
            const top = from + ((to - from) * (lz - z0)) / (z1 - z0);
            if (top < 0.02) continue;
            const x = o.x + lx * Math.cos(a) - lz * Math.sin(a);
            const y = o.y + lx * Math.sin(a) + lz * Math.cos(a);
            expect(elevation(area, x, y) - ground, `${String(o.props.model)} ${x.toFixed(2)},${y.toFixed(2)}`).toBeLessThan(top - 0.005);
          }
    }
  });
});

describe('semak bisa dilewati (P1B-29)', () => {
  const bushes = [...parsed.values()].flatMap((p) =>
    p.area ? p.area.objects.filter((o) => o.kind === 'prop' && o.props.model === 'bush').map((o) => ({ area: p.area, o })) : [],
  );
  it('ada banyak semak di dunia & tidak satu pun punya kotak tabrakan sendiri', () => {
    expect(bushes.length).toBeGreaterThan(50);
    const boxed = bushes.filter(({ area, o }) =>
      area?.collisions.some((r) => Math.abs(r.x + r.w / 2 - o.x) < 0.01 && Math.abs(r.y + r.h / 2 - o.y) < 0.01 && r.w < 1.5 && r.h < 1.5),
    );
    expect(boxed.map(({ o }) => `${o.x},${o.y}`)).toEqual([]);
  });
  it('pemain bisa berdiri di tengah hampir semua semak (sisanya menempel pohon/pagar lain)', () => {
    const free = bushes.filter(({ area, o }) => area && !bodyBlocked(area, o.x, o.y, walkLevel(area, o.x, o.y), PLAYER));
    expect(free.length / bushes.length).toBeGreaterThan(0.9);
  });
});

describe('rumah panggung Sunda di kaki bukit timur (P1B-25b2a)', () => {
  const area = parsed.get('bandung')?.area;
  const houses = area?.objects.filter((o) => o.kind === 'prop' && o.props.model === 'rumah_panggung') ?? [];
  it('tiga rumah sederet sejajar, variasi atap & tangga, badan + tangga menghalangi', () => {
    expect(houses).toHaveLength(3);
    expect(new Set(houses.map((h) => h.y)).size).toBe(1);
    expect(new Set(houses.map((h) => h.props.roof))).toEqual(new Set(['ijuk', 'genteng']));
    expect(new Set(houses.map((h) => h.props.stair))).toEqual(new Set(['depan', 'samping']));
    for (const h of houses) {
      const D = panggungDepth(Number(h.props.d));
      const st = stairFootprint({
        w: Number(h.props.w),
        d: Number(h.props.d),
        stair: h.props.stair as PanggungStair,
        mirror: h.props.mirror === true,
      });
      if (!area) continue;
      expect(isBlockedAt(area, h.x, h.y - D / 2 + 0.3)).toBe(true);
      expect(isBlockedAt(area, h.x + st.x, h.y + st.z)).toBe(true);
    }
  });
  it('tidak ada pohon, semak, atau batu di dalam tapak rumah', () => {
    const nature =
      area?.objects.filter(
        (o) => o.kind === 'prop' && ['tree', 'pine', 'bamboo', 'banana', 'bush', 'rock'].includes(String(o.props.model)),
      ) ?? [];
    for (const h of houses) {
      const w = Number(h.props.w);
      const D = panggungDepth(Number(h.props.d));
      expect(nature.filter((n) => Math.abs(n.x - h.x) < w / 2 + 0.5 && Math.abs(n.y - h.y) < D / 2 + 0.5)).toEqual([]);
    }
  });
});

const KOS_TYPES = ['kos', 'kos_gang', 'kos_rumah', 'kos_minimalis'];

describe('deretan kos 2–3 lantai di Dago (P1B-25b2b)', () => {
  const area = parsed.get('bandung')?.area;
  const rows = area?.objects.filter((o) => o.kind === 'prop' && o.props.model === 'kos') ?? [];
  const specOf = (o: (typeof rows)[number]) => ({
    rooms: Number(o.props.rooms),
    floors: Number(o.props.floors),
    mirror: o.props.mirror === true,
  });
  const lots = area?.objects.filter((o) => o.kind === 'prop' && KOS_TYPES.includes(String(o.props.model))) ?? [];
  it('deret Dago diisi campuran 4 tipe kos, semua menghadap gang (P1B-32d)', () => {
    expect(new Set(lots.map((o) => o.props.model))).toEqual(new Set(KOS_TYPES));
    expect(lots.every((o) => o.props.rotation === 180)).toBe(true);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((o) => o.y)).size).toBe(1);
    expect(new Set(rows.map((o) => o.props.floors))).toEqual(new Set([2, 3]));
    expect(new Set(rows.map((o) => o.props.roof))).toEqual(new Set(['datar', 'genteng']));
    expect(new Set(rows.map((o) => o.props.wall)).size).toBe(2);
    expect(new Set(rows.map((o) => o.props.mirror)).size).toBe(2);
    const xs = lots.map((o) => o.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThan(8);
  });
  it('kos bergang: lorong samping → pelataran → gang kamar bisa dilalui, rumah & deret kamar menghalangi (P1B-32d)', () => {
    const lot = lots.find((o) => o.props.model === 'kos_gang');
    expect(lot).toBeTruthy();
    if (!area || !lot) return;
    const s = kosGangShape({ d: Number(lot.props.d), rooms: Number(lot.props.rooms), mirror: lot.props.mirror === true });
    const at = (lx: number, lz: number): boolean => isBlockedAt(area, lot.x - lx, lot.y - lz);
    for (const [lx, lz] of [
      [s.gateX, s.line + 0.5],
      [s.lorongX, s.front - 1],
      [s.lorongX, (s.back + s.court) / 2],
      [0, (s.back + s.court) / 2],
      [0, s.court - 1],
      [0, s.end + 0.4],
    ] as const)
      expect(at(lx, lz), `${lx.toFixed(2)},${lz.toFixed(2)}`).toBe(false);
    expect(at(s.houseX, 0)).toBe(true);
    expect(at(s.rowX, s.court - 1)).toBe(true);
    expect(at(-s.rowX, s.court - 1)).toBe(true);
  });
  it('badan & tangga menghalangi, gang di depan kos bebas dilalui sampai jalan raya', () => {
    if (!area) return;
    for (const o of rows) {
      const spec = specOf(o);
      const { D } = kosSize(spec);
      const zone = kosBlocks(spec)[1];
      expect(isBlockedAt(area, o.x, o.y + D / 2 - 0.3)).toBe(true);
      expect(isBlockedAt(area, o.x - (zone?.x ?? 0), o.y - (zone?.z ?? 0))).toBe(true);
      expect(isBlockedAt(area, o.x, o.y - D / 2 - 1.5)).toBe(false);
    }
    const first = rows[0];
    if (!first) return;
    const gang = first.y - kosSize(specOf(first)).D / 2 - 1.55;
    const shut: number[] = [];
    for (let x = DAGO_X + 186; x <= DAGO_X + 276; x += 0.5) if (isBlockedAt(area, x, gang)) shut.push(x);
    expect(shut).toEqual([]);
  });
  it('tidak ada pohon, semak, atau batu di dalam tapak kos', () => {
    const nature = area?.objects.filter((o) => o.kind === 'prop' && (NATURE as readonly unknown[]).includes(o.props.model)) ?? [];
    for (const o of rows) {
      const spec = specOf(o);
      const { D } = kosSize(spec);
      const { x0, x1 } = kosExtent(spec);
      expect(nature.filter((n) => n.x > o.x - x1 - 0.5 && n.x < o.x - x0 + 0.5 && Math.abs(n.y - o.y) < D / 2 + 0.5)).toEqual([]);
    }
  });
});

describe('warung tenda di simpang & pantai (P1B-25b2c)', () => {
  const area = parsed.get('bandung')?.area;
  const tents = area?.objects.filter((o) => o.kind === 'prop' && o.props.model === 'warung_tenda') ?? [];
  const toWorld = (o: (typeof tents)[number], lx: number, lz: number): [number, number] => {
    const a = (Number(o.props.rotation ?? 0) * Math.PI) / 180;
    return [o.x + lx * Math.cos(a) - lz * Math.sin(a), o.y + lx * Math.sin(a) + lz * Math.cos(a)];
  };
  it('dua di simpang Buahbatu menghadap gang, dua di pasir pantai menghadap laut, spanduk berbeda', () => {
    expect(tents).toHaveLength(4);
    expect(new Set(tents.map((o) => o.props.label)).size).toBe(4);
    expect(tents.every((o) => isI18nKey(o.props.label))).toBe(true);
    const ahead = (o: (typeof tents)[number]) => {
      const [fx, fz] = toWorld(o, 0, 6);
      return area ? kindAt(area.terrain, tileIndex(area, Math.floor(fx), Math.floor(fz))) : undefined;
    };
    expect(tents.filter((o) => ['sand', 'water'].includes(String(ahead(o))))).toHaveLength(2);
    expect(tents.filter((o) => Math.hypot(o.x - TENT_X, o.y - TENT_Z) < 10)).toHaveLength(2);
  });
  it('gerobak & meja menghalangi, bagian depan tenda terbuka, tapak bersih dari alam', () => {
    if (!area) return;
    const nature = area.objects.filter((o) => o.kind === 'prop' && (NATURE as readonly unknown[]).includes(o.props.model));
    for (const o of tents) {
      for (const b of tendaBlocks({ mirror: o.props.mirror === true })) {
        const [x, z] = toWorld(o, b.x, b.z);
        expect(isBlockedAt(area, x, z)).toBe(true);
      }
      const [fx, fz] = toWorld(o, 0, TENDA.d / 2 + 0.6);
      expect(isBlockedAt(area, fx, fz)).toBe(false);
      expect(nature.filter((n) => Math.hypot(n.x - o.x, n.y - o.y) < Math.hypot(TENDA.w, TENDA.d) / 2)).toEqual([]);
    }
  });
});

describe('lapak nelayan di pangkal dermaga Pantai (P1B-18c)', () => {
  const area = parsed.get('bandung')?.area;
  const stalls = area?.objects.filter((o) => o.kind === 'prop' && o.props.model === 'fisher_stall') ?? [];
  const pier = area ? bridgesOf(area).find((b) => b.style === 'pier') : undefined;
  const local = (o: (typeof stalls)[number], p: readonly [number, number]) => turnPoint(o.x, o.y, Number(o.props.rotation ?? 0), p);
  const terrainAt = (x: number, z: number) => (area ? kindAt(area.terrain, tileIndex(area, Math.floor(x), Math.floor(z))) : undefined);
  it('satu lapak bertuliskan Toko Pancing, dekat pangkal dermaga & menghadap laut', () => {
    expect(stalls).toHaveLength(1);
    const [o] = stalls;
    if (!o || !pier) throw new Error('lapak atau dermaga tidak ada');
    expect(o.props.label).toBe('sign.tokoPancing');
    const base = [pier.cx - (pier.ux * pier.length) / 2, pier.cy - (pier.uy * pier.length) / 2] as const;
    expect(Math.hypot(o.x - base[0], o.y - base[1])).toBeLessThan(8);
    expect(['sand', 'water']).toContain(terrainAt(...local(o, [0, 6])));
    expect(terrainAt(...local(o, [0, -1]))).not.toBe('water');
  });
  it('gubuk, tiang, alat pancing & dagangan menghalangi, depan lapak bisa dilalui, tapak bersih dari alam', () => {
    const [o] = stalls;
    if (!area || !o) return;
    for (const b of fisherBlocks()) expect(isBlockedAt(area, ...local(o, [b.x, b.z]))).toBe(true);
    expect(isBlockedAt(area, ...local(o, [-0.5, FISHER_STALL.display.z + 1]))).toBe(false);
    const nature = area.objects.filter((n) => n.kind === 'prop' && (NATURE as readonly unknown[]).includes(n.props.model));
    expect(nature.filter((n) => Math.hypot(n.x - o.x, n.y - o.y) < FISHER_STALL.width / 2 + 0.5)).toEqual([]);
  });
  it('tempat berdiri NPC nelayan di dalam lapak di balik dagangan', () => {
    const [o] = stalls;
    const anchor = area?.objects.find((a) => a.kind === 'npc_anchor' && a.props.id === 'nelayan_pantai');
    if (!o || !anchor) throw new Error('jangkar nelayan tidak ada');
    const [ax, az] = local(o, FISHER_STALL.anchor);
    expect(Math.hypot(anchor.x + anchor.w / 2 - ax, anchor.y + anchor.h / 2 - az)).toBeLessThan(0.05);
  });
  it('jalan setapak bersambung dari jalan desa sampai pangkal dermaga tanpa terhalang', () => {
    if (!area || !pier) return;
    const base = [pier.cx - pier.ux * (pier.length / 2 + 0.6), pier.cy - pier.uy * (pier.length / 2 + 0.6)] as const;
    const route: (readonly [number, number])[] = [pulau(203.4, 262), pulau(203.4, 275), base];
    const blocked: string[] = [];
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1] ?? base, route[i] ?? base];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
      for (let k = 0; k <= n; k++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        if (isBlockedAt(area, x, z) || terrainAt(x, z) === 'water') blocked.push(`${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
    expect(blocked).toEqual([]);
    expect(terrainAt(...pulau(203.4, 272))).toBe('path');
  });
});

describe('paving segi enam di seluruh pulau (P1B-07c)', () => {
  const island = parsed.get('bandung')?.area;
  it('plaza ujung jalan memakai paving & tidak ada lantai keramik/batu kali di luar ruangan', () => {
    expect(island).toBeDefined();
    if (!island) return;
    const count = (name: string) => terrainList(island.terrain).filter((t) => t === name).length;
    expect(kindAt(island.terrain, tileIndex(island, ...pulau(95, 168)))).toBe('paving');
    expect(count('paving')).toBeGreaterThan(500);
    expect(count('ceramic')).toBe(0);
    expect(count('stone')).toBe(0);
  });
});

describe('medan jarak pantai untuk sapuan ombak (P1B-23a)', () => {
  const area = parsed.get('bandung')?.area;
  if (!area) throw new Error('area bandung tidak ada');
  const started = performance.now();
  const field = shoreField(heightfieldOf(area), nearSea(area));
  const took = performance.now() - started;
  it('pantai Bandung punya medan pantai kecil (≤ 1 MB untuk pantai selatan 2,24 km) & cepat dipanggang', () => {
    expect(field).not.toBeNull();
    if (!field) return;
    expect(cropShore(field).data.byteLength).toBeLessThanOrEqual(1024 * 1024);
    expect(took).toBeLessThan(SHORE_BAKE_MS);
  });
  it('pasir di sekitar dermaga dekat garis air, darat jauh dari laut di luar jangkauan', () => {
    if (!field) return;
    const near: [number, number][] = [];
    const [bx, by] = pulau(185, 270);
    for (let y = by; y < by + 30; y += 0.5)
      for (let x = bx; x < bx + 45; x += 0.5) {
        const d = fieldDistance(field, x, y);
        if (d > 0.4 && d < 2 && kindAt(area.terrain, tileIndex(area, Math.floor(x), Math.floor(y))) === 'sand') near.push([x, y]);
      }
    expect(near.length).toBeGreaterThan(40);
    expect(fieldDistance(field, ...pulau(150, 200))).toBeCloseTo(SWASH.field.max, 1);
  });
  it('kolam & sungai di daratan tidak ikut menjadi pantai laut', () => {
    expect(shoreField(heightfieldOf(area), () => false)).toBeNull();
  });
});

describe('tidak ada rumah atau benda di tengah jalan (P1B-38)', () => {
  const ROAD = new Set(['asphalt', 'path']);
  const ON_ROAD = new Set(['stairs', 'power_line']);
  const SMALL = 2;
  const EDGE = 0.2;
  const roadTiles = (area: NonNullable<ReturnType<typeof readBaked>['area']>, r: { x: number; y: number; w: number; h: number }) => {
    const hits: string[] = [];
    for (let ty = Math.floor(r.y); ty < Math.ceil(r.y + r.h); ty++)
      for (let tx = Math.floor(r.x); tx < Math.ceil(r.x + r.w); tx++) {
        const [cx, cy] = [tx + 0.5, ty + 0.5];
        if (cx < r.x + EDGE || cx > r.x + r.w - EDGE || cy < r.y + EDGE || cy > r.y + r.h - EDGE) continue;
        const ground = kindAt(area.terrain, tileIndex(area, tx, ty)) ?? '';
        if (ground === 'asphalt' || (ROAD.has(ground) && r.w * r.h >= SMALL)) hits.push(ground);
      }
    return hits;
  };
  for (const [id, { area }] of parsed) {
    if (!area || !terrainList(area.terrain).some((t) => ROAD.has(t))) continue;
    it(`${id}: tidak ada tapak penghalang di atas aspal/jalan setapak`, () => {
      const bad = area.collisions
        .map((r) => ({ r, hits: roadTiles(area, r) }))
        .filter((c) => c.hits.length > 0)
        .map(
          ({ r, hits }) =>
            `${r.x.toFixed(1)},${r.y.toFixed(1)} ${r.w.toFixed(1)}×${r.h.toFixed(1)} (${String(hits.length)} ${hits[0] ?? ''})`,
        );
      expect(bad).toEqual([]);
    });
    it(`${id}: bangunan, pohon & prop tidak berdiri di jalan`, () => {
      const bad = area.objects
        .filter((o) => o.kind === 'prop' && !ON_ROAD.has(String(o.props.model)))
        .filter((o) => ROAD.has(kindAt(area.terrain, tileIndex(area, Math.floor(o.x), Math.floor(o.y))) ?? ''))
        .map((o) => `${String(o.props.model)} @ ${o.x.toFixed(1)},${o.y.toFixed(1)}`);
      expect(bad).toEqual([]);
    });
  }
});
