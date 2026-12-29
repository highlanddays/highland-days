import { MINIMARKET, RUKO } from '../../../src/config/world.ts';
import { minimarketBlocks, rukoBlocks, rukoSize } from '../../../src/world/props/variety.ts';
import { roundedRect, type Point } from '../lib.ts';
import type { Kawasan } from '../site.ts';

const MAIN: [Point, Point] = [
  [-2, 28],
  [38, 30],
];
const ROAD_HALF = 1.5;
const RUKO_ROWS: [number, 1 | -1, number, number, number, string][] = [
  [7.4, 1, 4, 3, 11, 'sign.fotokopi,sign.apotek,sign.bakso,sign.optik'],
  [7.2, -1, 3, 2, 12, 'sign.tokoKain,sign.roti,sign.bangunan'],
];
const roadside = (x: number, off: number): { at: Point; deg: number } => {
  const [[ax, az], [bx, bz]] = MAIN;
  const a = Math.atan2(bz - az, bx - ax);
  const z = az + (x - ax) * Math.tan(a);
  return { at: [x + off * Math.sin(a), z - off * Math.cos(a)], deg: (a * 180) / Math.PI };
};

const braga: Kawasan = {
  build: (s) => {
    s.shape({ kind: 'patch', points: roundedRect(30, 22, 20, 16, 3), material: 'paving' })
      .reserve(30, 22, 20, 16, 2)
      .place('braga', 'place.braga', 42, 34)
      .object('spawn', 40, 36, { id: 'start' })
      .house(47, 6, 5.5, 4.5, { wall: 'brick', roof: 'gable', roofColor: '#7a3a2a', windows: 2, floors: 2 })
      .house(59.5, 40, 5, 4, { wall: 'plaster', wallColor: '#f6e7b8', roof: 'hip', roofColor: '#a0522d', windows: 2 });
    for (const [x, side, units, floors, seed, signs] of RUKO_ROWS) {
      const { at, deg } = roadside(x, side * (ROAD_HALF + RUKO.curb + RUKO.walk + RUKO.d / 2));
      const { w } = rukoSize(units, floors);
      s.turned('ruko', at[0], at[1], side > 0 ? deg : deg + 180, rukoBlocks(units, RUKO.d), { units, floors, d: RUKO.d, seed, signs });
      s.reserve(at[0] - w / 2, at[1] - RUKO.d / 2 - RUKO.walk, w, RUKO.d + RUKO.walk * 2, 2);
    }
    const { d, teras, parking } = MINIMARKET;
    const { at, deg } = roadside(29, -(ROAD_HALF + parking.gap + parking.d + teras.d + d / 2));
    s.turned('minimarket', at[0], at[1], deg + 180, minimarketBlocks(), { seed: 21 });
    s.reserve(at[0] - MINIMARKET.w / 2 - 0.2, at[1] - d / 2 - teras.d - parking.d, MINIMARKET.w + 0.4, d + teras.d + parking.d, 1.5);
  },
};

export default braga;
