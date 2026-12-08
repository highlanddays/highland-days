import { describe, expect, it } from 'vitest';
import {
  SMOKE_SPEC,
  affectedSpecs,
  createdSnapshots,
  greenRuns,
  listedSpecs,
  mergeDurations,
  planShards,
  parseSnapshot,
  recheckPlan,
  isInert,
  reuseVerdict,
  staleLinux,
  timedTests,
  visualPlan,
} from '../scripts/lib/ci.ts';

const shot = (spec: string, name: string, project: string, os: string) => `e2e/__screenshots__/${spec}/${name}-${project}-${os}.png`;

describe('parseSnapshot', () => {
  it('memisahkan spec, nama, perangkat & OS, termasuk nama yang mengandung tanda hubung', () => {
    expect(parseSnapshot(shot('river.spec.ts', 'air-tepi-dekat', 'android-landscape', 'linux'))).toEqual({
      spec: 'river.spec.ts',
      name: 'air-tepi-dekat',
      project: 'android-landscape',
      platform: 'linux',
    });
    expect(parseSnapshot('e2e\\__screenshots__\\a.spec.ts\\x-desktop-win32.png')?.name).toBe('x');
    expect(parseSnapshot('src/main.ts')).toBeNull();
    expect(parseSnapshot('e2e/__screenshots__/a.spec.ts/x-tablet-linux.png')).toBeNull();
  });
});

describe('staleLinux', () => {
  const linux = [
    shot('river.spec.ts', 'sungai', 'desktop', 'linux'),
    shot('river.spec.ts', 'sungai', 'android-landscape', 'linux'),
    shot('river.spec.ts', 'sungai-lain', 'desktop', 'linux'),
    shot('bridge.spec.ts', 'jembatan', 'desktop', 'linux'),
  ];
  it('snapshot Windows yang sengaja diubah → versi Linux semua perangkat dibuat ulang, nama mirip tidak ikut', () => {
    expect(staleLinux([shot('river.spec.ts', 'sungai', 'desktop', 'win32'), 'src/world/water/flow.ts'], linux)).toEqual([
      shot('river.spec.ts', 'sungai', 'desktop', 'linux'),
      shot('river.spec.ts', 'sungai', 'android-landscape', 'linux'),
    ]);
  });
  it('snapshot Linux yang sudah ikut diperbarui di branch tidak dihapus lagi', () => {
    const changed = [shot('bridge.spec.ts', 'jembatan', 'desktop', 'win32'), shot('bridge.spec.ts', 'jembatan', 'desktop', 'linux')];
    expect(staleLinux(changed, linux)).toEqual([]);
  });
  it('tanpa perubahan tampilan → tidak ada yang dibuat ulang', () => {
    expect(staleLinux(['src/main.ts'], linux)).toEqual([]);
  });
});

describe('recheckPlan', () => {
  it('mengumpulkan spec & perangkat unik dari snapshot Linux baru', () => {
    expect(
      recheckPlan([
        shot('river.spec.ts', 'a', 'desktop', 'linux'),
        shot('river.spec.ts', 'b', 'iphone-landscape', 'linux'),
        shot('camera.spec.ts', 'c', 'desktop', 'linux'),
        shot('camera.spec.ts', 'c', 'desktop', 'win32'),
      ]),
    ).toEqual({ specs: ['e2e/camera.spec.ts', 'e2e/river.spec.ts'], projects: ['desktop', 'iphone-landscape'] });
    expect(recheckPlan([])).toEqual({ specs: [], projects: [] });
  });
});

describe('isInert', () => {
  it('dokumen & snapshot lokal non-Linux tidak memengaruhi build maupun E2E CI', () => {
    expect(isInert('TODO.md')).toBe(true);
    expect(isInert('CHANGELOG.md')).toBe(true);
    expect(isInert('docs/51-otomasi-akun-env.md')).toBe(true);
    expect(isInert(shot('river.spec.ts', 'a', 'desktop', 'win32-desktop-e77p9fv'))).toBe(true);
    expect(isInert(shot('river.spec.ts', 'a', 'desktop', 'darwin'))).toBe(true);
  });
  it('kode, data, aset, konfigurasi, snapshot Linux & .md di dalam game/tes bukan dokumen biasa', () => {
    for (const path of [
      'src/main.ts',
      'src/content/cutscenes/catatan.md',
      'public/assets/world/sandbox.json',
      'e2e/notes.md',
      '.github/workflows/ci.yml',
      'package.json',
      'TODO.md.ts',
      shot('river.spec.ts', 'a', 'desktop', 'linux'),
    ])
      expect(isInert(path)).toBe(false);
  });
});

describe('reuseVerdict', () => {
  const a = shot('river.spec.ts', 'a', 'desktop', 'linux');
  const b = shot('river.spec.ts', 'b', 'desktop', 'linux');
  const win = shot('river.spec.ts', 'a', 'desktop', 'win32-pc');
  const map = (entries: [string, string][]) => new Map(entries);
  const both = map([
    [a, '1'],
    [b, '2'],
  ]);
  it('sejak CI hijau leluhur hanya ada snapshot Linux hasil CI itu → dipakai ulang penuh', () => {
    expect(reuseVerdict([a, b], both, both)).toEqual({ ok: true, mode: 'skip' });
  });
  it('snapshot hasil CI + tanda selesai / dokumen / snapshot lokal → ringan (cek jalan, E2E tidak diulang)', () => {
    expect(reuseVerdict([a, b, 'TODO.md', 'CHANGELOG.md', win], both, both)).toEqual({ ok: true, mode: 'light' });
    expect(reuseVerdict(['TODO.md', 'docs/04-keputusan.md'], map([]), map([]))).toEqual({ ok: true, mode: 'light' });
    expect(reuseVerdict([win], map([]), map([]))).toEqual({ ok: true, mode: 'light' });
  });
  it('ada file lain, isi berbeda, snapshot dihapus, atau hasil CI belum lengkap di-commit → CI lengkap', () => {
    expect(reuseVerdict([a, 'src/main.ts'], map([[a, '1']]), map([[a, '1']])).ok).toBe(false);
    expect(reuseVerdict(['TODO.md', 'src/config/world.ts'], map([]), map([])).ok).toBe(false);
    expect(reuseVerdict([a], map([[a, '9']]), map([[a, '1']])).ok).toBe(false);
    expect(reuseVerdict([a], map([]), map([[a, '1']])).ok).toBe(false);
    expect(reuseVerdict([a], map([[a, '1']]), both).ok).toBe(false);
    expect(reuseVerdict(['TODO.md'], map([]), map([[a, '1']])).ok).toBe(false);
    expect(reuseVerdict([], map([]), map([])).ok).toBe(false);
  });
});

describe('affectedSpecs', () => {
  const specs = ['e2e/camera.spec.ts', 'e2e/river.spec.ts', 'e2e/smoke.spec.ts', 'e2e/water.spec.ts'];
  it('spec yang disentuh + spec yang snapshot-nya berubah + spec yang mengimpor file berubah + smoke', () => {
    const changed = ['e2e/camera.spec.ts', shot('water.spec.ts', 'air', 'desktop', 'win32'), 'src/world/water/flow.ts'];
    expect(affectedSpecs(changed, specs, ['e2e/river.spec.ts'])).toEqual({
      all: false,
      specs: ['e2e/camera.spec.ts', 'e2e/river.spec.ts', SMOKE_SPEC, 'e2e/water.spec.ts'],
    });
  });
  it('perubahan infrastruktur tes (fixture, jam tes, hook, config) → E2E desktop lengkap', () => {
    for (const path of ['e2e/fixtures.ts', 'e2e/clock.ts', 'src/testing/hook.ts', 'playwright.config.ts', 'package.json'])
      expect(affectedSpecs([path], specs, []).all).toBe(true);
  });
  it('spec yang sudah dihapus tidak ikut dijalankan; smoke selalu ada', () => {
    expect(affectedSpecs(['e2e/lama.spec.ts'], specs, [])).toEqual({ all: false, specs: [SMOKE_SPEC] });
  });
});

describe('listedSpecs', () => {
  it('membaca nama file spec dari keluaran playwright --list (Windows & Linux)', () => {
    const out = [
      'Listing tests:',
      '  [desktop] › river.spec.ts:11:1 › hulu sungai',
      '  [desktop] › e2e\\camera.spec.ts:15:1 › Q/R',
      '  [desktop] › river.spec.ts:24:1 › alur',
      'Total: 3 tests in 2 files',
    ].join('\n');
    expect(listedSpecs(out)).toEqual(['e2e/camera.spec.ts', 'e2e/river.spec.ts']);
  });
});

describe('greenRuns', () => {
  const run = (id: number, sha: string, conclusion: string | null, status = 'completed') => ({
    id,
    head_sha: sha,
    status,
    conclusion,
    html_url: `u/${String(id)}`,
  });
  it('hanya run selesai & hijau untuk commit yang sama persis, bukan run ini sendiri', () => {
    const runs = [
      run(1, 'abc', 'success'),
      run(2, 'abc', 'failure'),
      run(3, 'abc', null, 'in_progress'),
      run(4, 'def', 'success'),
      run(5, 'abc', 'success'),
    ];
    expect(greenRuns(runs, 'abc', '5').map((r) => r.id)).toEqual([1]);
    expect(greenRuns(runs, 'zzz', '5')).toEqual([]);
  });
});

describe('visualPlan', () => {
  const os = 'win32-pc';
  const shots = [
    shot('grass.spec.ts', 'padang', 'desktop', os),
    shot('grass.spec.ts', 'padang', 'iphone-landscape', os),
    shot('touch.spec.ts', 'kontrol', 'android-landscape', os),
    shot('touch.spec.ts', 'kontrol', 'iphone-landscape', os),
    shot('orientation.spec.ts', 'rotate', 'android-portrait', os),
    shot('touch.spec.ts', 'lain', 'iphone-landscape', 'win32-laptop'),
    shot('road.spec.ts', 'jalan', 'desktop', 'linux'),
  ];

  it('perubahan bukan tampilan tidak menambah apa pun', () => {
    expect(visualPlan(['scripts/sync.ts', 'docs/50-testing-deploy.md', 'src/systems/audio/logic.ts'], shots, os)).toBeNull();
  });

  it('kode render/dunia: semua spec ber-snapshot desktop + snapshot khusus HP di proyek HP-nya', () => {
    expect(visualPlan(['src\\render\\foliage.ts'], shots, os)).toEqual({
      desktop: ['e2e/grass.spec.ts'],
      mobile: {
        projects: ['android-landscape', 'android-portrait', 'iphone-landscape'],
        specs: ['e2e/orientation.spec.ts', 'e2e/touch.spec.ts'],
      },
    });
  });

  it('tanpa snapshot khusus HP: hanya desktop', () => {
    expect(visualPlan(['public/a.png'], shots.slice(0, 2), os)).toEqual({ desktop: ['e2e/grass.spec.ts'], mobile: null });
  });
});

describe('createdSnapshots', () => {
  it('membaca baseline yang baru dibuat dari laporan JSON Playwright (bukan kegagalan)', () => {
    const report = {
      suites: [
        {
          suites: [
            {
              specs: [
                {
                  file: 'grass.spec.ts',
                  line: 101,
                  tests: [
                    {
                      projectName: 'desktop',
                      results: [{ stdout: [{ text: "A snapshot doesn't exist at C:\\r\\e2e\\x-desktop.png, writing actual.\n" }] }],
                    },
                  ],
                },
                { file: 'e2e/road.spec.ts', line: 9, tests: [{ projectName: 'desktop', results: [{ stdout: [{ text: 'lain' }] }] }] },
              ],
            },
          ],
        },
      ],
    };
    expect(createdSnapshots(report)).toEqual([{ path: 'C:/r/e2e/x-desktop.png', location: 'e2e/grass.spec.ts:101', project: 'desktop' }]);
    expect(createdSnapshots({})).toEqual([]);
  });
});

describe('pembagian bagian CI menurut durasi', () => {
  const report = {
    suites: [
      {
        title: 'grass.spec.ts',
        specs: [
          {
            title: 'padang',
            tests: [
              {
                projectName: 'desktop',
                results: [
                  { duration: 4000, status: 'failed' },
                  { duration: 3260, status: 'passed' },
                ],
              },
            ],
          },
          { title: 'tier', tests: [{ projectName: 'iphone-landscape', results: [] }] },
        ],
        suites: [
          {
            title: 'kelompok',
            specs: [{ title: 'dalam', tests: [{ projectName: 'desktop', results: [{ duration: 40, status: 'skipped' }] }] }],
          },
        ],
      },
    ],
  };

  it('kunci tes sama dengan format --test-list Playwright; durasi dari percobaan yang lolos', () => {
    expect(timedTests(report)).toEqual([
      { key: '[desktop] › grass.spec.ts › padang', duration: 3260 },
      { key: '[iphone-landscape] › grass.spec.ts › tier', duration: null },
      { key: '[desktop] › grass.spec.ts › kelompok › dalam', duration: 40 },
    ]);
  });

  it('durasi digabung, dibulatkan 100 ms (min. 100), terurut, yang lama tetap', () => {
    expect(mergeDurations({ lama: 900, '[desktop] › grass.spec.ts › padang': 1 }, timedTests(report))).toEqual({
      '[desktop] › grass.spec.ts › kelompok › dalam': 100,
      '[desktop] › grass.spec.ts › padang': 3300,
      lama: 900,
    });
  });

  it('beban tiap bagian seimbang (tes terlama dulu ke bagian teringan); tes baru memakai median', () => {
    const durations: Record<string, number> = { a: 9000, b: 5000, c: 4000, d: 3000, e: 1000 };
    const shards = planShards(['a', 'b', 'c', 'd', 'e', 'baru'], durations, 2);
    const load = (keys: string[]) => keys.reduce((sum, k) => sum + (durations[k] ?? 4000), 0);
    expect(shards.flat().sort()).toEqual(['a', 'b', 'baru', 'c', 'd', 'e']);
    expect(Math.abs(load(shards[0] ?? []) - load(shards[1] ?? []))).toBeLessThanOrEqual(1000);
    expect(planShards(['x'], {}, 3)).toEqual([['x'], [], []]);
  });
});
