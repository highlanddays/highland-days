import { KOS, KOS_GANG, KOS_MINIMALIS, KOS_RUMAH } from '../../../src/config/world.ts';
import { kosExtent } from '../../../src/world/props/kos-plan.ts';
import { DEFAULT_RUMAH_KOS } from '../../../src/world/props/kos-rumah-plan.ts';
import { DEFAULT_KOS_MINIMALIS } from '../../../src/world/props/kos-minimalis-plan.ts';
import { DEFAULT_KOS_GANG, kosGangShape } from '../../../src/world/props/kos-gang-plan.ts';
import type { Kawasan, Site } from '../site.ts';

const ROW = { z: 19.85, left: 18, gap: 2.4, gang: { z: 15.3, x0: 0, x1: 94, width: 3 }, link: { x: 60.6, z: 1.9 } } as const;

const finish = (s: Site): void => {
  let left: number = ROW.left;
  const { gang, link } = ROW;
  const fence = gang.z + gang.width / 2 + 0.2;
  const deret = (spec: Parameters<Site['kos']>[2]): void => {
    const { x0, x1 } = kosExtent(spec);
    s.kos(left + x1, ROW.z, spec, 'utara');
    left += x1 - x0 + ROW.gap;
  };
  deret({ rooms: 3, floors: 2, roof: 'genteng', wall: KOS.walls[0], door: KOS.doors[0], mirror: false, seed: 31, sign: 'sign.kosPutri' });
  const gangKos = { d: DEFAULT_KOS_GANG.d, rooms: 3, mirror: false } as const;
  const half = kosGangShape(gangKos).w / 2 + 0.08;
  s.kosGang(
    left + half,
    fence + kosGangShape(gangKos).line,
    {
      ...gangKos,
      roof: 'hip',
      cover: 'fiber',
      wall: KOS_GANG.walls[1],
      roofColor: '#7a3a2a',
      door: KOS.doors[2],
      seed: 36,
      sign: 'sign.kosPutra',
    },
    'utara',
  );
  left += half * 2 + ROW.gap;
  deret({ rooms: 4, floors: 3, roof: 'datar', wall: KOS.walls[1], door: KOS.doors[1], mirror: true, seed: 32, sign: 'sign.kosKosong' });
  s.rumahKos(
    68,
    fence + KOS_RUMAH.yard + DEFAULT_RUMAH_KOS.d / 2,
    {
      w: DEFAULT_RUMAH_KOS.w,
      d: DEFAULT_RUMAH_KOS.d,
      floors: 2,
      roof: 'gable',
      wall: KOS_RUMAH.walls[1],
      roofColor: KOS_RUMAH.roofColors[0],
      door: KOS.doors[1],
      window: 'kupu',
      mirror: false,
      seed: 34,
      sign: 'sign.kosPutri',
    },
    'utara',
  );
  s.kosMinimalis(
    87.5,
    fence + KOS_MINIMALIS.yard + DEFAULT_KOS_MINIMALIS.d / 2,
    {
      w: DEFAULT_KOS_MINIMALIS.w,
      d: DEFAULT_KOS_MINIMALIS.d,
      floors: 3,
      wall: KOS_MINIMALIS.walls[0],
      frame: KOS_MINIMALIS.frames[0],
      wood: KOS_MINIMALIS.woods[0],
      cladding: 'batu',
      mirror: false,
      seed: 35,
      sign: 'sign.kosGriyaAsri',
    },
    'utara',
  );
  s.clearNature(gang.x0, gang.z - gang.width, gang.x1 - gang.x0, gang.width * 2)
    .clearNature(link.x - gang.width, link.z, gang.width * 2, gang.z - link.z)
    .path('path', gang.width, [gang.x0, gang.z], [link.x, gang.z], [link.x, link.z])
    .path('path', gang.width, [link.x, gang.z], [gang.x1, gang.z]);
};

const kos: Kawasan = { finish };

export default kos;
