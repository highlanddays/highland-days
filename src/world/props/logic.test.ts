import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_LOOK, CART, FLOWERS, FURNITURE, PROP_ASSETS, PROP_MODELS } from '../../config/world';
import {
  flowerCell,
  nearestFlowerCell,
  assetFile,
  assetNode,
  assetsFor,
  fenceLayout,
  fencePosts,
  fitScale,
  menuFontSize,
  cartShown,
  lodNodes,
  pickIndex,
  projectUVs,
  varied,
  wirePoints,
  frontWindowXs,
} from './logic';

describe('pickIndex', () => {
  it('memetakan seed 0..1 ke indeks yang valid', () => {
    expect(pickIndex(4, 0)).toBe(0);
    expect(pickIndex(4, 0.49)).toBe(1);
    expect(pickIndex(4, 0.999)).toBe(3);
    expect(pickIndex(4, 1)).toBe(3);
    expect(pickIndex(0, 0.5)).toBe(0);
  });

  it('memakai semua varian untuk seed yang tersebar', () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => pickIndex(3, i / 40)));
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe('varied', () => {
  it('tetap dalam rentang ±amount dan deterministik', () => {
    for (let i = 0; i < 50; i++) {
      const v = varied(i / 50, 0.12);
      expect(v).toBeGreaterThanOrEqual(0.88);
      expect(v).toBeLessThanOrEqual(1.12);
      expect(varied(i / 50, 0.12)).toBe(v);
    }
  });
});

describe('fitScale', () => {
  it('menghitung skala ke ukuran target', () => {
    expect(fitScale(2, 4)).toBe(2);
    expect(fitScale(0, 4)).toBe(1);
  });
});

describe('fenceLayout', () => {
  it('membagi panjang pagar ke segmen yang pas tanpa celah', () => {
    const { count, stretch, offsets } = fenceLayout(9, 2.5);
    expect(count).toBe(4);
    expect(stretch).toBeCloseTo(0.9);
    expect(offsets[0]).toBeCloseTo(-3.375);
    expect(offsets.at(-1)).toBeCloseTo(3.375);
  });

  it('minimal satu segmen untuk pagar pendek', () => {
    expect(fenceLayout(0.4, 2.5).count).toBe(1);
  });
});

describe('fencePosts', () => {
  it('tiang di kedua ujung dan berjarak sama, tidak lebih dari bentang', () => {
    const posts = fencePosts(9, 1.8);
    expect(posts).toHaveLength(6);
    expect(posts[0]).toBeCloseTo(-4.5);
    expect(posts.at(-1)).toBeCloseTo(4.5);
    expect((posts[1] ?? 0) - (posts[0] ?? 0)).toBeCloseTo(1.8);
  });

  it('pagar pendek tetap punya dua tiang', () => {
    expect(fencePosts(0.5, 1.8)).toEqual([-0.25, 0.25]);
  });
});

describe('wirePoints', () => {
  it('kabel menggantung: ujung di tinggi tiang, titik terendah di tengah sedalam sag', () => {
    const points = wirePoints(8, 5, 0.5, 14);
    expect(points).toHaveLength(15);
    expect(points[0]).toEqual([-4, 5]);
    expect(points.at(-1)?.[1]).toBeCloseTo(5);
    expect(points[7]?.[0]).toBeCloseTo(0);
    expect(points[7]?.[1]).toBeCloseTo(4.5);
    expect(Math.min(...points.map((p) => p[1]))).toBeCloseTo(4.5);
  });
});

describe('assetsFor', () => {
  it('mengumpulkan file unik per model prop dan mengabaikan model tanpa aset', () => {
    expect(assetsFor(['bush', 'pot', 'farmhouse', 'tidak_ada', 'constructor', 7])).toEqual(
      [...new Set([...PROP_ASSETS.bush, ...PROP_ASSETS.pot].map(assetFile))].sort(),
    );
  });

  it('rujukan aset bisa menunjuk satu varian di dalam file (file#bagian)', () => {
    expect(assetFile('trees/mango#mango_2')).toBe('trees/mango');
    expect(assetNode('trees/mango#mango_2')).toBe('mango_2');
    expect(assetFile('nature/fence_simple')).toBe('nature/fence_simple');
    expect(assetNode('nature/fence_simple')).toBeUndefined();
  });

  it('tingkat LOD sebuah bagian diurutkan _lod1, _lod2, … sampai tidak ada lagi', () => {
    const names = new Set(['mango_1', 'mango_1_lod1', 'mango_1_lod2', 'mango_1_lod4']);
    expect(lodNodes('mango_1', (n) => names.has(n))).toEqual(['mango_1_lod1', 'mango_1_lod2']);
    expect(lodNodes('shrub_1', (n) => names.has(n))).toEqual([]);
  });

  it('semua aset terdaftar ada di public/assets/models dan dipakai model prop yang sah', () => {
    for (const [model, files] of Object.entries(PROP_ASSETS)) {
      expect(PROP_MODELS).toContain(model);
      for (const file of files) {
        const base = `public/assets/models/${assetFile(file)}`;
        expect(existsSync(`${base}.glb`) || existsSync(`${base}-512.glb`), file).toBe(true);
      }
    }
  });

  it('warna alami terdefinisi sebagai hex', () => {
    for (const hex of Object.values(ASSET_LOOK.colors)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('projectUVs', () => {
  it('memproyeksikan UV dari sumbu normal yang dominan', () => {
    const position = [1, 2, 3, 1, 2, 3, 1, 2, 3];
    const normal = [0, 1, 0, 0.9, 0.1, 0.2, 0.1, 0.2, -0.9];
    expect([...projectUVs(position, normal, 2)]).toEqual([2, 6, 6, 4, 2, 4]);
  });

  it('jumlah UV mengikuti jumlah titik', () => {
    expect(projectUVs([], [], 3)).toHaveLength(0);
    expect(projectUVs([0, 0, 0, 1, 1, 1], [0, 0, 1, 0, 0, 1], 1)).toHaveLength(4);
  });
});

describe('FURNITURE', () => {
  it('perabot memakai model prop sah, file ada, ukuran positif', () => {
    for (const [model, spec] of Object.entries(FURNITURE)) {
      expect(PROP_MODELS).toContain(model);
      expect(spec.parts.length).toBeGreaterThan(0);
      for (const part of spec.parts) {
        expect(existsSync(`public/assets/models/${part.file}.glb`), part.file).toBe(true);
        for (const v of part.size) expect(v).toBeGreaterThan(0);
      }
    }
  });

  it('assetsFor ikut mengumpulkan bagian perabot', () => {
    expect(assetsFor(['dining_table'])).toEqual(['furniture/chair', 'furniture/table']);
    expect(assetsFor(['rug', 'pot'])).toContain('furniture/rugRectangle');
  });
});

describe('nearestFlowerCell', () => {
  it('bunga pot/semak memakai kepala foto dengan warna terdekat, merah ke kepala merah tambahan', () => {
    const order = Object.keys(FLOWERS.colors);
    expect(nearestFlowerCell(FLOWERS.colors.ungu)).toBe(order.indexOf('ungu'));
    expect(nearestFlowerCell('#fffaf0')).toBe(order.indexOf('putih'));
    expect(nearestFlowerCell('#f7d040')).toBe(order.indexOf('kuning'));
    expect(nearestFlowerCell('#e04a5a')).toBe(FLOWERS.extra.merah.cell);
    expect(flowerCell(FLOWERS.extra.merah.cell)).toEqual([3 / FLOWERS.atlas.grid, 1 / FLOWERS.atlas.grid]);
  });
});

describe('tata letak jendela depan (P1B-13)', () => {
  const parts = { doorHalf: 0.54, windowHalf: 0.63, shutterHalf: 1.025, meter: { offset: 0.78, half: 0.14 }, gap: 0.12, edge: 0.15 };
  const xs = (...args: Parameters<typeof frontWindowXs>) => frontWindowXs(...args).map((x) => +x.toFixed(3));
  it('jendela yang menabrak pintu/meteran digeser menjauh, dibuang hanya bila tak muat di dinding', () => {
    expect(xs(6, 2, 0, parts, { shutters: true, meter: true, door: true })).toEqual([-1.685]);
    expect(xs(7, 3, 0, parts, { shutters: true, meter: true, door: true })).toEqual([-1.933, 2.065]);
    expect(xs(8, 3, 0, parts, { shutters: false, meter: true, door: true })).toEqual([-2.267, 2.267]);
    expect(xs(6, 2, -1.2, parts, { shutters: false, meter: true, door: true })).toEqual([1.2]);
    expect(xs(6, 2, -1.2, parts, { shutters: true, meter: true, door: true })).toEqual([1.2]);
    expect(xs(5, 2, -0.6, parts, { shutters: true, meter: true, door: true })).toEqual([]);
  });
  it('lantai atas tanpa pintu: daun jendela bertetangga tidak saling tumpuk; slot pecahan/negatif dibulatkan', () => {
    expect(xs(7, 3, 0, parts, { shutters: true, meter: true, door: false })).toEqual([-1.933, 1.933]);
    expect(xs(5, 2, 0, parts, { shutters: true, meter: true, door: false })).toEqual([-0.95]);
    expect(xs(5, 2.7, 0, parts, { shutters: false, meter: false, door: false })).toHaveLength(2);
    expect(xs(5, -1, 0, parts, { shutters: false, meter: false, door: true })).toEqual([]);
  });
});

describe('menuFontSize', () => {
  it('mengisi tebal area kalau tulisan pendek, mengecil kalau tulisan panjang', () => {
    expect(menuFontSize(2, 400, 100, 0.6, 0.9)).toBeCloseTo(60);
    expect(menuFontSize(8, 400, 100, 0.6, 0.9)).toBeCloseTo(45);
    expect(menuFontSize(0, 400, 100, 0.6, 0.9)).toBeCloseTo(60);
  });

  it('tulisan menu selalu muat di setiap area kaca gerobak', () => {
    for (const r of CART.menu.regions) {
      const px = menuFontSize(7, r.h, r.w, CART.menu.fill, CART.menu.room);
      expect(px * 7).toBeLessThanOrEqual(r.h * CART.menu.room + 1e-9);
      expect(px).toBeLessThanOrEqual(r.w * CART.menu.fill);
    }
  });
});

describe('gerobak realistis', () => {
  it('gerobak jalan & gerobak warung tenda memuat model 3D gerobak yang sama', () => {
    expect(assetsFor(['food_cart'])).toEqual([CART.file]);
    expect(assetsFor(['warung_tenda'])).toEqual([CART.file]);
  });
});

describe('cartShown', () => {
  it('tingkat Rendah: hanya badan gerobak dekat yang tampil, detail etalase disembunyikan', () => {
    expect(cartShown('body', 'low', 10)).toBe(true);
    expect(cartShown('body', 'low', CART.reach.low + 1)).toBe(false);
    expect(cartShown('detail', 'low', 1)).toBe(false);
  });

  it('tingkat Seimbang & Tinggi: badan & detail tampil di jarak berapa pun', () => {
    for (const tier of ['balanced', 'high']) for (const part of ['body', 'detail'] as const) expect(cartShown(part, tier, 500)).toBe(true);
  });
});
