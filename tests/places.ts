import { KAWASAN, PANTAI_LAMA, PULAU_LAMA } from '../src/config/world';

const BEACH = { x0: PANTAI_LAMA.x - 30, z0: PANTAI_LAMA.z - 8, x1: PANTAI_LAMA.x + KAWASAN.pantai.w + 30, z1: 330 };

export const onBeach = (x: number, y: number): boolean => x >= BEACH.x0 && x <= BEACH.x1 && y >= BEACH.z0 && y <= BEACH.z1;

export const pulau = (x: number, y: number): [number, number] =>
  onBeach(x, y) ? [x + KAWASAN.pantai.x - PANTAI_LAMA.x, y + KAWASAN.pantai.z - PANTAI_LAMA.z] : [x + PULAU_LAMA.x, y + PULAU_LAMA.z];

export const DETAIL_ZONES: Record<string, { x0: number; y0: number; x1: number; y1: number }[]> = {
  bandung: [
    { x0: PULAU_LAMA.x, y0: PULAU_LAMA.z, x1: PULAU_LAMA.x + 320, y1: PULAU_LAMA.z + 380 },
    {
      x0: KAWASAN.pantai.x - 60,
      y0: KAWASAN.pantai.z - 60,
      x1: KAWASAN.pantai.x + KAWASAN.pantai.w + 60,
      y1: KAWASAN.pantai.z + KAWASAN.pantai.h + 40,
    },
  ],
};

export const pulauLift = (x: number, y: number): number => (onBeach(x, y) ? KAWASAN.pantai.lift : PULAU_LAMA.lift);
