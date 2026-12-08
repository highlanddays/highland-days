import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AREA_IDS, HILL, PROP_MODELS } from '../src/config/world';
import { isI18nKey } from '../src/content/i18n';
import { PLAYER } from '../src/config/balance';
import {
  bodyBlocked,
  bridgesOf,
  cornerHill,
  elevation,
  parseArea,
  tileIndex,
  tileLevel,
  walkLevel,
  type AreaData,
} from '../src/world/map/logic';
import { pockets, reachFrom } from '../src/world/map/reach';
import { readBaked } from '../src/world/vector/load';
import { streamChunkSchema, streamIndexSchema } from '../src/world/vector/schema';
import { chunkFile, joinBaked } from '../src/world/vector/stream';
import { DEFAULT_BUILDING } from '../src/world/props/buildings';
import { TEXT_PROPS } from '../src/world/props/registry';
import { waterfallOf } from '../src/world/water/logic';

const REACH = { step: 0.25, pocket: 0.5, timeout: 60_000 };
const dir = join(import.meta.dirname, '..', 'public', 'assets', 'maps');
const worldDir = join(import.meta.dirname, '..', 'public', 'assets', 'world');
const files = readdirSync(dir).filter((f) => f.endsWith('.tmj'));
const worldFiles = readdirSync(worldDir).filter((f) => f.endsWith('.json'));
const idOf = (file: string, ext: string) => file.slice(0, -ext.length);
const tiled = new Map(
  files.map((f) => [idOf(f, '.tmj'), JSON.parse(readFileSync(join(dir, f), 'utf8')) as { tilesets?: { image?: string }[] }]),
);
const vector = new Set(worldFiles.map((f) => idOf(f, '.json')));
const readWorld = (id: string): unknown => {
  const json: unknown = JSON.parse(readFileSync(join(worldDir, `${id}.json`), 'utf8'));
  const index = streamIndexSchema.safeParse(json);
  if (!index.success) return json;
  const chunk = (cx: number, cz: number) =>
    streamChunkSchema.parse(JSON.parse(readFileSync(join(worldDir, chunkFile(id, cx, cz)), 'utf8')));
  return joinBaked(
    index.data,
    index.data.chunks.map((c) => chunk(c.cx, c.cz)),
  );
};
const parsed = new Map<string, ReturnType<typeof parseArea>>([
  ...[...tiled].map(([id, json]): [string, ReturnType<typeof parseArea>] => [id, parseArea(id, json)]),
  ...[...vector].map((id): [string, ReturnType<typeof parseArea>] => [id, readBaked(readWorld(id))]),
]);
const raw = new Map([...parsed.keys()].map((id) => [id, tiled.get(id)]));
const planned = new Set<string>(AREA_IDS);

describe('peta di public/assets/maps (docs/10 §6)', () => {
  it('index.json mendaftar semua peta yang ada (dipakai transisi area)', () => {
    const manifest = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as { areas: string[]; vector: string[] };
    expect(manifest.areas).toEqual([...raw.keys()].sort());
    expect(manifest.vector).toEqual([...vector].sort());
    expect([...vector].filter((id) => tiled.has(id))).toEqual([]);
  });
  it('minimal ada peta sandbox & setiap peta terdaftar di AREA_IDS', () => {
    expect(raw.has('sandbox')).toBe(true);
    expect([...raw.keys()].filter((id) => !planned.has(id))).toEqual([]);
  });
  describe.each([...raw.keys()])('%s', (id) => {
    const { area, issues } = parsed.get(id) ?? { area: null, issues: ['tidak terbaca'] };
    const objects = area?.objects ?? [];
    it('lolos skema & konvensi', () => {
      expect(issues).toEqual([]);
    });
    it('gambar tileset ada', () => {
      for (const set of raw.get(id)?.tilesets ?? []) expect(existsSync(resolve(dir, set.image ?? '')), set.image).toBe(true);
    });
    it('pintu & tepi menuju area terdaftar; kalau petanya sudah ada, spawn tujuannya wajib ada', () => {
      const exits = objects.filter((o) => o.kind === 'door' || o.kind === 'edge');
      expect(exits.map((o) => String(o.props.targetArea)).filter((t) => !planned.has(t))).toEqual([]);
      const spawnsOf = (target: string): AreaData['spawns'] | undefined => parsed.get(target)?.area?.spawns;
      const broken = exits.filter((o) => {
        const spawns = spawnsOf(String(o.props.targetArea));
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
        const start = area.spawns.start ?? Object.values(area.spawns)[0];
        if (!start) return;
        const reach = reachFrom(area, start, PLAYER, REACH.step, PLAYER.jumpHeight);
        const lost = pockets(area, reach)
          .filter((p) => p.size >= REACH.pocket)
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)} (${p.size.toFixed(1)} m², tinggi ${p.level.toFixed(1)})`);
        expect(lost).toEqual([]);
        const away = Object.entries(area.spawns).filter(
          ([, p]) => reach.seen[Math.floor(p.y / reach.step) * reach.cols + Math.floor(p.x / reach.step)] !== 1,
        );
        expect(away.map(([k]) => k)).toEqual([]);
      },
      REACH.timeout,
    );
    it('kontur: ladang, air, bangunan & tepi peta tetap datar; lereng tidak terlalu curam', () => {
      if (!area) return;
      const h = (x: number, y: number) =>
        area.field
          ? elevation(area, x, y) - tileLevel(area, Math.min(area.width - 1, x), Math.min(area.height - 1, y))
          : cornerHill(area, x, y);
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
          if (
            !area.field &&
            area.terrain[i] === 'water' &&
            Math.max(...[h(x, y), h(x + 1, y), h(x, y + 1), h(x + 1, y + 1)].map(Math.abs)) > HILL.flatTolerance
          )
            bad.push(`air ${x},${y}`);
        }
      const bank = [-2, -1, 0, 1];
      const wet = (x: number, y: number) =>
        area.field !== undefined &&
        bank.some((dy) =>
          bank.some((dx) => {
            const tx = x + dx;
            const ty = y + dy;
            return tx >= 0 && ty >= 0 && tx < area.width && ty < area.height && area.terrain[tileIndex(area, tx, ty)] === 'water';
          }),
        );
      const edgeBad = (x: number, y: number) =>
        wet(x, y)
          ? elevation(area, x, y) - (area.heights[tileIndex(area, Math.min(area.width - 1, x), Math.min(area.height - 1, y))] ?? 0) >
            HILL.flatTolerance
          : Math.abs(h(x, y)) > HILL.flatTolerance;
      for (let x = 0; x <= area.width; x++) for (const y of [0, area.height]) if (edgeBad(x, y)) bad.push(`tepi ${x},${y}`);
      for (let y = 0; y <= area.height; y++) for (const x of [0, area.width]) if (edgeBad(x, y)) bad.push(`tepi ${x},${y}`);
      for (const c of area.collisions.filter((r) => r.w >= HILL.solidMin && r.h >= HILL.solidMin))
        if (spread(Math.floor(c.x), Math.floor(c.y), Math.ceil(c.x + c.w), Math.ceil(c.y + c.h)) > HILL.flatTolerance)
          bad.push(`bangunan ${c.x},${c.y}`);
      if (!area.field) {
        for (let y = 0; y <= area.height; y++)
          for (let x = 0; x < area.width; x++) if (Math.abs(h(x + 1, y) - h(x, y)) > HILL.maxGrade) bad.push(`curam ${x},${y}`);
        for (let y = 0; y < area.height; y++)
          for (let x = 0; x <= area.width; x++) if (Math.abs(h(x, y + 1) - h(x, y)) > HILL.maxGrade) bad.push(`curam ${x},${y}`);
      }
      expect(bad).toEqual([]);
    });
    it('air terjun sah: ada air di atas & di bawah tebing, dan air jatuh ke bawah', () => {
      if (!area) return;
      const falls = objects.filter((o) => o.kind === 'waterfall');
      expect(falls.filter((o) => waterfallOf(area, o) === null).map((o) => `${String(o.x)},${String(o.y)}`)).toEqual([]);
    });
    it('jembatan melintasi air & kedua ujungnya di darat', () => {
      if (!area) return;
      const isWater = (x: number, y: number) => area.terrain[tileIndex(area, Math.floor(x), Math.floor(y))] === 'water';
      const bad = bridgesOf(area).filter((b) => {
        const mid = b.along === 'x' ? b.y + b.h / 2 : b.x + b.w / 2;
        const len = b.along === 'x' ? b.w : b.h;
        const start = b.along === 'x' ? b.x : b.y;
        const at = (t: number) => (b.along === 'x' ? isWater(t, mid) : isWater(mid, t));
        const spans = Array.from({ length: Math.ceil(len) }, (_, i) => at(start + i + 0.5)).some(Boolean);
        return !spans || at(start - 0.3) || at(start + len + 0.3);
      });
      expect(bad.map((b) => `${String(b.x)},${String(b.y)}`)).toEqual([]);
    });
    it('properti bangunan dikenal kit (tanpa salah ketik)', () => {
      const known = new Set(['model', 'rotation', ...Object.keys(DEFAULT_BUILDING)]);
      const keys = objects.filter((o) => o.kind === 'prop' && o.props.model === 'building').flatMap((o) => Object.keys(o.props));
      expect(keys.filter((k) => !known.has(k))).toEqual([]);
    });
  });
});
