import { describe, expect, it } from 'vitest';
import { deviceSlug, lastChanged, parseSnapshot, snapshotOs, staleDevice } from '../scripts/lib/ci.ts';
import { activeTasks, decide, envAction, memoryPath, memorySlug, mirrorAction, type RepoState } from '../scripts/lib/sync.ts';

const base: RepoState = { branch: 'main', dirty: 0, upstream: { ahead: 0, behind: 0 }, merged: true, mainBehind: 0, wip: [] };
const kinds = (s: Partial<RepoState>) =>
  decide({ ...base, ...s }).map((step) => (step.kind === 'switch' ? `switch:${step.branch}` : step.kind));

describe('decide (sinkron awal sesi)', () => {
  it('main bersih & tertinggal → ambil versi terbaru', () => {
    expect(kinds({ upstream: { ahead: 0, behind: 3 } })).toEqual(['pull']);
  });
  it('ada branch kerja dari perangkat lain → pindah ke sana', () => {
    expect(kinds({ wip: ['feat/P1B-06'] })).toEqual(['switch:feat/P1B-06']);
  });
  it('lebih dari satu branch kerja → hanya lapor, tidak menebak', () => {
    expect(kinds({ wip: ['feat/a', 'feat/b'] })).toEqual(['note']);
  });
  it('branch fitur yang sudah masuk main → kembali ke main, lalu lanjut branch kerja kalau ada', () => {
    expect(kinds({ branch: 'feat/P1B-05f', wip: ['feat/P1B-06'] })).toEqual(['main', 'switch:feat/P1B-06']);
  });
  it('branch baru yang belum pernah di-push tidak dipindah walau belum punya commit sendiri', () => {
    expect(kinds({ branch: 'feat/baru', upstream: null })).toEqual([]);
  });
  it('ada perubahan belum di-commit → tidak menyentuh apa pun, hanya lapor', () => {
    expect(kinds({ dirty: 2, upstream: { ahead: 0, behind: 5 }, wip: ['feat/x'] })).toEqual(['note', 'note']);
  });
  it('commit belum di-push dilaporkan; kalau lokal & GitHub sama-sama maju → tidak digabung otomatis', () => {
    expect(kinds({ branch: 'feat/x', merged: false, upstream: { ahead: 2, behind: 0 } })).toEqual(['note']);
    expect(kinds({ branch: 'feat/x', merged: false, upstream: { ahead: 1, behind: 1 } })).toEqual(['note', 'note']);
  });
  it('branch fitur yang belum selesai & sejalan dengan GitHub → tetap di situ', () => {
    expect(kinds({ branch: 'feat/x', merged: false, upstream: { ahead: 0, behind: 2 } })).toEqual(['pull']);
  });
});

describe('memori & TODO', () => {
  it('folder memori mengikuti nama folder proyek seperti Claude Code', () => {
    expect(memorySlug('C:\\Users\\Windows\\Desktop\\it\\Highland Days')).toBe('C--Users-Windows-Desktop-it-Highland-Days');
  });
  it('mengenali file di dalam folder memori (beda huruf besar/kecil & garis miring)', () => {
    const dir = 'C:\\Users\\W\\.claude\\projects\\c--x\\memory';
    expect(memoryPath('c:/Users/W/.claude/projects/C--x/memory/a.md', dir)).toBe(true);
    expect(memoryPath('C:\\Users\\W\\.claude\\projects\\c--x\\memory-lain\\a.md', dir)).toBe(false);
    expect(memoryPath('C:\\proyek\\src\\main.ts', dir)).toBe(false);
  });
  it('membaca task [~] dari TODO', () => {
    expect(activeTasks('- [x] **P1B-05d** a\n- [~] **P1B-05f** b\n- [ ] **P1B-06** c')).toEqual(['P1B-05f']);
  });
});

describe('snapshot per perangkat', () => {
  it('nama perangkat jadi akhiran snapshot Windows; Linux tetap', () => {
    expect(deviceSlug('DESKTOP-G846VH2')).toBe('desktop-g846vh2');
    expect(deviceSlug('PC Rumah_PemainA!')).toBe('pc-rumah-pemaina');
    expect(deviceSlug('***')).toBe('pc');
    expect(snapshotOs('win32', 'DESKTOP-G846VH2')).toBe('win32-desktop-g846vh2');
    expect(snapshotOs('linux', 'runner')).toBe('linux');
  });
  it('nama file snapshot Windows per perangkat terbaca, termasuk nama yang mirip nama perangkat', () => {
    expect(parseSnapshot('e2e/__screenshots__/camera.spec.ts/kamera-zoom-dekat-android-landscape-win32-desktop-g846vh2.png')).toEqual({
      spec: 'camera.spec.ts',
      name: 'kamera-zoom-dekat',
      project: 'android-landscape',
      platform: 'win32-desktop-g846vh2',
    });
    expect(parseSnapshot('e2e/__screenshots__/a.spec.ts/x-desktop-win32-desktop-pc.png')?.name).toBe('x');
  });
  it('baseline perangkat ini dibuat ulang hanya kalau perangkat Windows lain mengubah tampilan yang sama sesudahnya', () => {
    const p = (name: string, os: string, project = 'desktop') => `e2e/__screenshots__/river.spec.ts/${name}-${project}-${os}.png`;
    const times = new Map([
      [p('sungai', 'linux'), 200],
      [p('sungai', 'win32-pc'), 100],
      [p('sungai', 'win32-laptop'), 300],
      [p('kolam', 'linux'), 100],
      [p('kolam', 'win32-pc'), 100],
      [p('sungai', 'linux', 'iphone-landscape'), 50],
      [p('sungai', 'win32-pc', 'iphone-landscape'), 60],
    ]);
    expect(staleDevice(times, 'win32-pc')).toEqual([p('sungai', 'win32-pc', 'iphone-landscape'), p('sungai', 'win32-pc')].sort());
    expect(staleDevice(times, 'win32-laptop')).toEqual([]);
  });
  it('snapshot Linux yang dibuat CI menyusul baseline perangkat ini tidak membuatnya basi', () => {
    const p = (os: string) => `e2e/__screenshots__/grass.spec.ts/padang-desktop-${os}.png`;
    const times = new Map([
      [p('linux'), 500],
      [p('win32-pc'), 400],
      [p('win32-laptop'), 100],
    ]);
    expect(staleDevice(times, 'win32-pc')).toEqual([]);
    expect(staleDevice(times, 'win32-laptop')).toEqual([p('win32-laptop')]);
  });
  it('waktu terakhir tiap file dari git log (commit terbaru menang)', () => {
    expect(lastChanged('300\n\na.png\nb.png\n200\n\na.png\nc.png\n')).toEqual(
      new Map([
        ['a.png', 300],
        ['b.png', 300],
        ['c.png', 200],
      ]),
    );
  });
});

describe('envAction (.env.local 2 perangkat)', () => {
  it('ikut yang berubah sejak sinkron terakhir; dua-duanya berubah → bentrok', () => {
    expect(envAction('a', 'a', 'a')).toBe('none');
    expect(envAction(null, 'a', null)).toBe('toProject');
    expect(envAction('a', null, null)).toBe('toRepo');
    expect(envAction('a', 'b', 'a')).toBe('toProject');
    expect(envAction('b', 'a', 'a')).toBe('toRepo');
    expect(envAction('b', 'c', 'a')).toBe('conflict');
    expect(envAction('b', 'c', null)).toBe('conflict');
  });
});

describe('mirrorAction (dokumen rencana di repo private, P0-19)', () => {
  it('file baru, ubahan & hapusan ikut sisi yang berubah sejak sinkron terakhir; dua-duanya berubah → bentrok', () => {
    expect(mirrorAction('a', 'a', null)).toBe('none');
    expect(mirrorAction('a', null, null)).toBe('toRepo');
    expect(mirrorAction(null, 'a', null)).toBe('toProject');
    expect(mirrorAction('a', 'b', 'a')).toBe('toProject');
    expect(mirrorAction('b', 'a', 'a')).toBe('toRepo');
    expect(mirrorAction(null, 'a', 'a')).toBe('toRepo');
    expect(mirrorAction('a', null, 'a')).toBe('toProject');
    expect(mirrorAction('b', 'c', 'a')).toBe('conflict');
    expect(mirrorAction(null, 'c', 'a')).toBe('conflict');
    expect(mirrorAction('b', 'c', null)).toBe('conflict');
  });
});
