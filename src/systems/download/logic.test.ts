import { describe, expect, it } from 'vitest';
import { AUDIO } from '../../config/audio';
import { DOWNLOAD } from '../../config/download';
import { GRAPHICS, TIERS } from '../../config/graphics';
import {
  forTextureSize,
  formatMb,
  missing,
  planDownload,
  progressOf,
  retryDelay,
  sizedChoice,
  stale,
  totalBytes,
  type Asset,
} from './logic';

const MB = 1024 * 1024;
const FORMATS = AUDIO.formats.map((f) => f.ext);
const manifest: Asset[] = [
  ['audio/music/title.ogg', 10, 'a'],
  ['audio/music/title.m4a', 12, 'b'],
  ['audio/music/day-fields.ogg', 30, 'c'],
  ['audio/music/day-fields.m4a', 31, 'd'],
  ['audio/sfx/step.ogg', 2, 'e'],
  ['audio/sfx/step.m4a', 3, 'f'],
  ['models/tree.glb', 40, 'g'],
  ['fonts/nunito.woff2', 5, 'h'],
];

describe('planDownload', () => {
  it('hanya format audio yang dipakai browser, musik selain judul diunduh belakangan', () => {
    const plan = planDownload(manifest, 'ogg', FORMATS, DOWNLOAD.later);
    expect(plan.core.map(([p]) => p)).toEqual(['audio/music/title.ogg', 'audio/sfx/step.ogg', 'models/tree.glb', 'fonts/nunito.woff2']);
    expect(plan.later.map(([p]) => p)).toEqual(['audio/music/day-fields.ogg']);
  });

  it('format m4a untuk Safari', () => {
    const plan = planDownload(manifest, 'm4a', FORMATS, DOWNLOAD.later);
    expect([...plan.core, ...plan.later].filter(([p]) => p.startsWith('audio/')).every(([p]) => p.endsWith('.m4a'))).toBe(true);
  });

  it.each(TIERS)('aset inti nyata tingkat %s muat di anggaran unduhan ADR-039', (tier) => {
    for (const format of FORMATS) {
      const plan = planDownload(__ASSET_MANIFEST__, format, FORMATS, DOWNLOAD.later, GRAPHICS.tiers[tier].texture);
      expect(plan.core.length).toBeGreaterThan(0);
      expect(totalBytes(plan.core) / MB).toBeLessThanOrEqual(DOWNLOAD.budgetMb[tier]);
      expect(plan.core.some(([p]) => p.startsWith('licenses/') || p.endsWith('.gitkeep'))).toBe(false);
      const ktx = plan.core.filter(([p]) => p.endsWith('.ktx2')).map(([p]) => p.replace(/-\d+\.ktx2$/, ''));
      expect(new Set(ktx).size).toBe(ktx.length);
    }
  });
});

describe('ukuran tekstur per tingkat kualitas', () => {
  const sized: Asset[] = [
    ['textures/a/albedo-512.ktx2', 1, 'a'],
    ['textures/a/albedo-1024.ktx2', 4, 'b'],
    ['textures/b/normal-512.ktx2', 2, 'c'],
    ['models/tree.glb', 40, 'g'],
  ];

  it('pilih ukuran terbesar yang tidak melebihi batas; kalau tidak ada, yang terkecil', () => {
    const paths = sized.map(([p]) => p);
    expect(sizedChoice(paths, 2048)).toEqual(
      new Map([
        ['textures/a/albedo.ktx2', 1024],
        ['textures/b/normal.ktx2', 512],
      ]),
    );
    expect(sizedChoice(paths, 512).get('textures/a/albedo.ktx2')).toBe(512);
    expect(sizedChoice(paths, 256).get('textures/a/albedo.ktx2')).toBe(512);
  });

  it('rencana unduhan hanya membawa satu ukuran per tekstur, file lain tetap', () => {
    expect(forTextureSize(sized, 512).map(([p]) => p)).toEqual([
      'textures/a/albedo-512.ktx2',
      'textures/b/normal-512.ktx2',
      'models/tree.glb',
    ]);
    expect(forTextureSize(sized, 1024).map(([p]) => p)).toEqual([
      'textures/a/albedo-1024.ktx2',
      'textures/b/normal-512.ktx2',
      'models/tree.glb',
    ]);
    expect(planDownload(sized, 'ogg', FORMATS, DOWNLOAD.later).core).toHaveLength(3);
  });
});

describe('progres & teks', () => {
  it.each([
    [{ loaded: 0, total: 100 }, 0],
    [{ loaded: 50, total: 100 }, 0.5],
    [{ loaded: 120, total: 100 }, 1],
    [{ loaded: -5, total: 100 }, 0],
    [{ loaded: 0, total: 0 }, 1],
  ])('progressOf(%o) = %d', (progress, expected) => {
    expect(progressOf(progress)).toBe(expected);
  });

  it('MB pakai koma desimal', () => {
    expect(formatMb(0)).toBe('0,0');
    expect(formatMb(1.25 * MB)).toBe('1,3');
    expect(formatMb(12 * MB)).toBe('12,0');
    expect(formatMb(-1)).toBe('0,0');
  });

  it('jeda coba ulang berlipat', () => {
    expect([0, 1, 2].map((n) => retryDelay(n, 500))).toEqual([500, 1000, 2000]);
  });
});

describe('cache', () => {
  const key = ([path, , hash]: Asset) => `${path}?v=${hash}`;
  it('yang sudah tersimpan tidak diunduh ulang', () => {
    const cached = new Set(['models/tree.glb?v=g', 'fonts/nunito.woff2?v=lama']);
    expect(missing(manifest.slice(6), cached, key).map(([p]) => p)).toEqual(['fonts/nunito.woff2']);
  });

  it('isi lama yang tidak dipakai lagi dibuang', () => {
    expect(stale(['a?v=1', 'a?v=2', 'b?v=1'], new Set(['a?v=2']))).toEqual(['a?v=1', 'b?v=1']);
  });
});
