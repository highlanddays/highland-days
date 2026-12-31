import { blokOf, type BlokId } from '../scripts/world/blok.ts';
import { BLOK, KAWASAN, PANTAI_LAMA } from '../src/config/world';

const BEACH = { x0: PANTAI_LAMA.x - 30, z0: PANTAI_LAMA.z - 8, x1: PANTAI_LAMA.x + KAWASAN.pantai.w + 30, z1: 330 };

export const onBeach = (x: number, y: number): boolean => x >= BEACH.x0 && x <= BEACH.x1 && y >= BEACH.z0 && y <= BEACH.z1;

export const di = (id: BlokId, x: number, y: number): [number, number] => [x + BLOK[id].dx, y + BLOK[id].dz];

export const pulau = (x: number, y: number): [number, number] =>
  onBeach(x, y) ? [x + KAWASAN.pantai.x - PANTAI_LAMA.x, y + KAWASAN.pantai.z - PANTAI_LAMA.z] : di(blokOf(x, y), x, y);

interface Zone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const zone = (id: BlokId, x0: number, y0: number, x1: number, y1: number): Zone => {
  const { dx, dz } = BLOK[id];
  return { x0: x0 + dx, y0: y0 + dz, x1: x1 + dx, y1: y1 + dz };
};

export const CLOSED: Record<string, readonly ((x: number, y: number) => boolean)[]> = {
  bandung: [(x, y) => Math.hypot((x - KAWASAN.kawah.x - 50) / 38, (y - KAWASAN.kawah.z - 45) / 30) < 1],
};
export const DETAIL_ZONES: Record<string, Zone[]> = {
  bandung: [
    zone('kota', 0, 0, 320, 380),
    zone('lembang', 92, 0, 236, 180),
    zone('dago', 110, 80, 294, 164),
    zone('ciwidey', 40, 192, 164, 286),
    zone('buahbatu', 164, 164, 276, 262),
    {
      x0: KAWASAN.kawah.x - 20,
      y0: KAWASAN.kawah.z - 20,
      x1: KAWASAN.kawah.x + KAWASAN.kawah.w + 20,
      y1: KAWASAN.kawah.z + KAWASAN.kawah.h + 20,
    },
    {
      x0: KAWASAN.air_panas.x - 20,
      y0: KAWASAN.air_panas.z - 20,
      x1: KAWASAN.air_panas.x + KAWASAN.air_panas.w + 20,
      y1: KAWASAN.air_panas.z + KAWASAN.air_panas.h + 20,
    },
    {
      x0: KAWASAN.pantai.x - 60,
      y0: KAWASAN.pantai.z - 60,
      x1: KAWASAN.pantai.x + KAWASAN.pantai.w + 60,
      y1: KAWASAN.pantai.z + KAWASAN.pantai.h + 40,
    },
  ],
};

export const pulauLift = (x: number, y: number): number => (onBeach(x, y) ? KAWASAN.pantai.lift : BLOK[blokOf(x, y)].lift);
