import { describe, expect, it } from 'vitest';
import { blank, encodePng, decodeImage, resize, sample } from '../scripts/lib/image';
import { bakeShading, bleed, buildCluster, findSprites, rotateNormal } from '../scripts/models/foliage/cluster';
import { AMBIENTCG, ambientCgUrl } from '../scripts/models/sources';
import { lodName, variantName } from '../scripts/models/trees/document';
import {
  PROCEDURAL_BARK,
  PROCEDURAL_BLADE,
  PROCEDURAL_LEAF,
  bambooCulm,
  bambooLeaves,
  bananaLeaf,
} from '../scripts/models/trees/procedural';
import {
  barkMesh,
  bladeMesh,
  bladeWidth,
  growTree,
  leafMesh,
  leafOverdraw,
  leafTint,
  lodShape,
  lodSpecies,
} from '../scripts/models/trees/skeleton';
import { MAX_LEAF_OVERDRAW, TREE_KINDS, TREE_LODS, treeJobs } from '../scripts/models/trees/species';
import { MODEL_PIPELINE } from '../src/config/models';

const close = (a: number, b: number) => {
  expect(a).toBeCloseTo(b, 5);
};

function validMesh(mesh: { position: number[]; normal: number[]; uv: number[]; index: number[] }) {
  const vertices = mesh.position.length / 3;
  expect(mesh.normal).toHaveLength(mesh.position.length);
  expect(mesh.uv).toHaveLength(vertices * 2);
  expect(mesh.index.length % 3).toBe(0);
  expect(Math.max(...mesh.index)).toBeLessThan(vertices);
  expect(mesh.position.every(Number.isFinite)).toBe(true);
  for (let i = 0; i < mesh.normal.length; i += 3)
    close(Math.hypot(mesh.normal[i] ?? 0, mesh.normal[i + 1] ?? 0, mesh.normal[i + 2] ?? 0), 1);
}

describe('gambar', () => {
  it('PNG bolak-balik tanpa berubah, sampel bilinear di tengah dua piksel = rata-rata', () => {
    const image = blank(2, 1, [0, 0, 0, 255]);
    image.data.set([200, 100, 50, 255], 4);
    expect(decodeImage(encodePng(image), 'image/png').data).toEqual(image.data);
    expect(sample(image, 0.5, 0.5)[0]).toBeCloseTo(100, 0);
    expect(resize(blank(8, 8, [10, 20, 30, 255]), 4).data.slice(0, 4)).toEqual(new Uint8Array([10, 20, 30, 255]));
  });
});

describe('kartu ranting berdaun', () => {
  it('menemukan tiap daun di atlas sebagai sprite terpisah, yang terlalu kecil diabaikan', () => {
    const opacity = blank(10, 6);
    const fill = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          opacity.data.set([255, 255, 255, 255], (y * 10 + x) * 4);
        }
    };
    fill(0, 0, 3, 4);
    fill(5, 1, 9, 6);
    fill(0, 5, 1, 6);
    expect(findSprites(opacity, 2)).toEqual([
      { x0: 0, y0: 0, x1: 3, y1: 4 },
      { x0: 5, y0: 1, x1: 9, y1: 6 },
    ]);
  });

  it('cahaya dari normal map dipanggang ke warna: yang menghadap cahaya terang, yang membelakangi gelap, latar kosong tetap', () => {
    const maps = { color: blank(3, 1, [200, 200, 200, 255]), normal: blank(3, 1, [128, 128, 255, 255]), orm: blank(3, 1) };
    maps.normal.data.set([0, 128, 128, 255], 4);
    maps.color.data.set([200, 200, 200, 0], 8);
    bakeShading(maps, [0, 0, 1], 0.5);
    expect(maps.color.data[0]).toBe(200);
    expect(maps.color.data[4]).toBe(100);
    expect(maps.color.data[8]).toBe(200);
  });

  it('normal map ikut diputar bersama daun', () => {
    const [x, y] = rotateNormal(1, 0, Math.PI / 2);
    close(x, 0);
    close(y, -1);
    const [a, b] = rotateNormal(0.6, 0.8, 1.234);
    close(Math.hypot(a, b), 1);
  });

  it('warna transparan diisi rata-rata daun supaya tepi mipmap tidak bergaris gelap', () => {
    const color = blank(2, 1);
    color.data.set([40, 160, 20, 255], 0);
    bleed(color);
    expect([...color.data.slice(4, 8)]).toEqual([40, 160, 20, 0]);
  });

  it('atlas ranting: daun menempel, kasar (tidak memantulkan langit biru), dan deterministik', () => {
    const leaf = blank(8, 16, [60, 140, 40, 255]);
    const opacity = blank(8, 16, [255, 255, 255, 255]);
    const source = { color: leaf, opacity, normal: blank(8, 16, [128, 128, 255, 255]), roughness: blank(8, 16, [90, 90, 90, 255]) };
    const style = {
      leaves: [6, 6] as [number, number],
      length: [0.3, 0.3] as [number, number],
      spread: [50, 60] as [number, number],
      shade: [1, 1] as [number, number],
      twig: [70, 60, 40] as const,
      twigWidth: 3,
    };
    const build = () => buildCluster(source, [{ x0: 0, y0: 0, x1: 8, y1: 16 }], style, 64, 2, 5);
    const maps = build();
    expect(maps.color.width).toBe(128);
    let solid = 0;
    let minRough = 255;
    for (let i = 0; i < maps.color.data.length; i += 4)
      if ((maps.color.data[i + 3] ?? 0) > 127) {
        solid++;
        minRough = Math.min(minRough, maps.orm.data[i + 1] ?? 0);
      }
    expect(solid / (128 * 128)).toBeGreaterThan(0.1);
    expect(minRough).toBeGreaterThanOrEqual(200);
    expect(build().color.data).toEqual(maps.color.data);
  });
});

describe('pembangkit pohon', () => {
  it('rona daun: bagian dalam tajuk lebih gelap, sebagian ranting lebih kuning', () => {
    const inner = leafTint(0.5, 0);
    const outer = leafTint(0.5, 1);
    expect(inner[1]).toBeLessThan(outer[1]);
    const green = leafTint(0, 1);
    const yellow = leafTint(1, 1);
    expect(yellow[0] - yellow[2]).toBeGreaterThan(green[0] - green[2]);
  });

  it('sumber ambientCG dipatok checksum SHA-256 & diunduh versi 1K PNG; sisanya tekstur buatan kode yang terdaftar', () => {
    for (const kind of Object.values(TREE_KINDS)) {
      if (!PROCEDURAL_LEAF[kind.leaf] && !PROCEDURAL_BLADE[kind.leaf]) expect(AMBIENTCG[kind.leaf]).toMatch(/^[0-9a-f]{64}$/);
      if (!PROCEDURAL_BARK[kind.bark]) expect(AMBIENTCG[kind.bark]).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(ambientCgUrl('Bark012')).toBe('https://ambientcg.com/get?file=Bark012_1K-PNG.zip');
  });

  it.each(Object.entries(TREE_KINDS))('%s: kerangka deterministik per varian, varian berbeda bentuknya', (_, kind) => {
    const a = growTree(kind.species, 0);
    expect(growTree(kind.species, 0)).toEqual(a);
    expect(growTree(kind.species, 1)).not.toEqual(a);
    expect(a.branches[0]?.level).toBe(0);
    if (kind.species.blades) expect(a.branches.filter((b) => b.width !== undefined).length).toBeGreaterThanOrEqual(6);
    else expect(a.cards.length).toBeGreaterThan(20);
    const height = Math.max(...a.branches.flatMap((b) => b.points.map((p) => p[1])));
    expect(height).toBeGreaterThan(kind.species.height[0] * 0.8);
    for (const card of a.cards) expect(card.cell).toBeLessThan(kind.species.cells);
  });

  it.each(Object.entries(TREE_KINDS))('%s: mesh kulit kayu & daun valid, cabang mengecil ke ujung', (_, kind) => {
    const shape = growTree(kind.species, 0);
    const bark = barkMesh(shape, kind.species);
    validMesh(bark);
    expect(bark.sway.filter((_, i) => i % 2 === 1).every((f) => f === 0)).toBe(true);
    const leaves = leafMesh(shape, 2);
    validMesh(leaves);
    expect(leaves.index).toHaveLength(shape.cards.length * 6);
    expect(leaves.uv.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(leaves.color).toHaveLength(leaves.position.length);
    expect(leaves.color.every((c) => c > 0.6 && c <= 1)).toBe(true);
    for (const mesh of [bark, leaves]) {
      expect(mesh.sway).toHaveLength((mesh.position.length / 3) * 2);
      expect(mesh.sway.every((w) => w >= 0 && w <= 1)).toBe(true);
    }
    const lowest = bark.sway[0] ?? 1;
    expect(lowest).toBeLessThan(0.01);
    for (const branch of shape.branches) expect(branch.radii.at(-1) ?? 0).toBeLessThan(branch.radii[0] ?? 0);
    const rings = shape.branches
      .filter((br) => br.level <= kind.species.leaves.level && br.level < (kind.species.blades?.level ?? Infinity))
      .reduce((n, br) => n + br.points.length * ((kind.species.levels[br.level]?.radial ?? 0) + 1), 0);
    expect(bark.position.length / 3, 'ranting halus di dalam kartu daun tidak diberi batang').toBe(rings);
  });

  it.each(Object.entries(TREE_KINDS))('%s: kartu daun tidak menumpuk berlebihan (biaya piksel di HP & CI)', (_, kind) => {
    for (let v = 0; v < kind.variants; v++) expect(leafOverdraw(growTree(kind.species, v))).toBeLessThanOrEqual(MAX_LEAF_OVERDRAW);
  });

  it.each(Object.entries(TREE_KINDS).filter(([, k]) => k.lod))(
    '%s: tiap tingkat LOD makin ringan (segitiga & kartu berkurang), tetap ada batang & daun',
    (_, kind) => {
      const full = growTree(kind.species, 0);
      let tris = barkMesh(full, kind.species).index.length + leafMesh(full, 2).index.length;
      let cards = full.cards.length;
      for (const lod of TREE_LODS) {
        const shape = lodShape(full, lod);
        const species = lodSpecies(kind.species, lod);
        const bark = barkMesh(shape, species);
        const leaves = leafMesh(shape, 2);
        validMesh(bark);
        validMesh(leaves);
        expect(shape.branches.every((b) => b.level <= lod.maxLevel)).toBe(true);
        expect(shape.cards.length).toBeGreaterThan(0);
        expect(shape.cards.length).toBeLessThan(cards);
        expect(bark.index.length + leaves.index.length).toBeLessThan(tris);
        expect(species.levels.every((l) => l.radial >= 3)).toBe(true);
        for (const [i, b] of shape.branches.entries())
          expect(b.points.at(-1)).toEqual(full.branches.filter((f) => f.level <= lod.maxLevel)[i]?.points.at(-1));
        tris = bark.index.length + leaves.index.length;
        cards = shape.cards.length;
      }
      expect(lodName('mango_1', 2)).toBe('mango_1_lod2');
    },
  );

  it('bambu: rumpun banyak batang dari pangkal yang berbeda, melengkung keluar, batang hampir sama besar sampai pucuk', () => {
    const bamboo = TREE_KINDS.bamboo;
    expect(bamboo?.species.clump).toBeDefined();
    if (!bamboo?.species.clump) return;
    const culms = growTree(bamboo.species, 0).branches.filter((b) => b.level === 0);
    expect(culms.length).toBeGreaterThanOrEqual(bamboo.species.clump.count[0]);
    expect(new Set(culms.map((c) => c.points[0]?.join())).size).toBe(culms.length);
    for (const culm of culms) {
      const flat = (p: readonly number[] | undefined) => Math.hypot(p?.[0] ?? 0, p?.[2] ?? 0);
      expect(flat(culm.points[0])).toBeLessThanOrEqual(bamboo.species.clump.spread + 1e-9);
      expect(flat(culm.points.at(-1))).toBeGreaterThan(flat(culm.points[0]));
      expect((culm.radii.at(-1) ?? 0) / (culm.radii[0] ?? 1)).toBeGreaterThan(0.5);
    }
  });

  it('pisang: helai daun lebar jadi pita bertulang daun (tengah terangkat), sempit di tangkai & ujung', () => {
    const banana = TREE_KINDS.banana;
    if (!banana?.species.blades) throw new Error('pisang tanpa helai');
    const shape = growTree(banana.species, 0);
    const blades = shape.branches.filter((b) => b.level === banana.species.blades?.level);
    const mesh = bladeMesh(shape, banana.species);
    validMesh(mesh);
    expect(mesh.position.length / 3).toBe(blades.reduce((n, b) => n + b.points.length * 3, 0));
    expect(mesh.uv.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(mesh.sway).toHaveLength((mesh.position.length / 3) * 2);
    for (const b of blades) {
      expect(b.width).toBeGreaterThanOrEqual(banana.species.blades.width[0]);
      expect(b.width).toBeLessThanOrEqual(banana.species.blades.width[1]);
    }
    const p = (i: number): [number, number, number] => [
      mesh.position[i * 3] ?? 0,
      mesh.position[i * 3 + 1] ?? 0,
      mesh.position[i * 3 + 2] ?? 0,
    ];
    const mid = Math.floor((blades[0]?.points.length ?? 0) / 2) * 3;
    expect(p(mid + 1)[1]).toBeGreaterThan((p(mid)[1] + p(mid + 2)[1]) / 2);
    expect(bladeWidth(0.05, 0.12)).toBeLessThan(0.1);
    expect(bladeWidth(0.56, 0.12)).toBeCloseTo(1, 5);
    expect(bladeWidth(1, 0.12)).toBeLessThan(0.1);
    expect(barkMesh(shape, banana.species).position.length / 3).toBe(
      shape.branches.filter((b) => b.level === 0).reduce((n, b) => n + b.points.length * ((banana.species.levels[0]?.radial ?? 0) + 1), 0),
    );
  });

  it('tekstur buatan kode: ruas bambu lebih gelap dari batangnya, daun bambu terpisah per helai, daun pisang bertulang & bersobek', () => {
    const culm = bambooCulm(71);
    expect(culm(0.5, 0).color[1]).toBeLessThan(culm(0.5, 0.5).color[1]);
    expect(culm(0.5, 0).height).toBeGreaterThan(culm(0.5, 0.5).height);
    const leaves = bambooLeaves(256, 79);
    const sprites = findSprites(leaves.opacity, 100);
    expect(sprites).toHaveLength(8);
    for (const s of sprites) expect((s.y1 - s.y0) / (s.x1 - s.x0)).toBeGreaterThan(2.5);
    const blade = bananaLeaf(128, 83);
    const alpha = (x: number, y: number) => blade.data[(y * 128 + x) * 4 + 3] ?? 0;
    let holes = 0;
    for (let y = 0; y < 128; y++) {
      expect(alpha(64, y)).toBe(255);
      for (let x = 84; x < 120; x++) if (alpha(x, y) === 0) holes++;
    }
    expect(holes / (128 * 36)).toBeGreaterThan(0.01);
    expect(holes / (128 * 36)).toBeLessThan(0.3);
    expect(bananaLeaf(128, 83).data).toEqual(blade.data);
    for (const make of [...Object.values(PROCEDURAL_BARK)]) {
      const maps = make(64);
      for (const map of [maps.color, maps.normal, maps.orm]) expect(map.data).toHaveLength(64 * 64 * 4);
    }
  });

  it('daftar pohon yang dibangun hanya berisi jenis yang ada, satu file per jenis berisi semua varian', () => {
    expect(treeJobs('trees', ['mango', 'shrub']).map((j) => j.stem)).toEqual(['trees/mango', 'trees/shrub']);
    expect(variantName('mango', 0)).toBe('mango_1');
    expect(() => treeJobs('trees', ['beringin'])).toThrow(/beringin/);
    expect(() => treeJobs(MODEL_PIPELINE.generated.dir, MODEL_PIPELINE.generated.kinds)).not.toThrow();
  });
});
