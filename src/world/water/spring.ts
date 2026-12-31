import { SPRING, SPRING_TYPES, type SpringType } from '../../config/world';
import { tileIndex, type AreaData } from '../map/logic';
import { propSeed } from '../map/hash';
import { isWaterTile, waterSurface } from './logic';

export interface Spring {
  x: number;
  z: number;
  radius: number;
  type: SpringType;
  surface: number;
}

export interface Plume {
  x: number;
  y: number;
  z: number;
  phase: number;
  size: number;
  spin: number;
  rise: number;
  pace: number;
}

type Surface = Pick<AreaData, 'width' | 'height' | 'heights' | 'terrain' | 'objects'>;

export const springsOf = (area: Surface): Spring[] =>
  area.objects.flatMap((o) => {
    if (o.kind !== 'spring') return [];
    const type = SPRING_TYPES.find((t) => t === o.props.type);
    const radius = Number(o.props.radius);
    if (!type || !(radius > 0) || !isWaterTile(area, Math.floor(o.x), Math.floor(o.y))) return [];
    return [{ x: o.x, z: o.y, radius, type, surface: waterSurface(area, o.x, o.y) }];
  });

export const springAt = (area: Surface, springs: readonly Spring[], x: number, z: number): Spring | null => {
  if (!isWaterTile(area, Math.floor(x), Math.floor(z))) return null;
  const level = area.heights[tileIndex(area, Math.floor(x), Math.floor(z))];
  return (
    springs.find(
      (s) => Math.hypot(x - s.x, z - s.z) <= s.radius && area.heights[tileIndex(area, Math.floor(s.x), Math.floor(s.z))] === level,
    ) ?? null
  );
};

export const nearestSprings = (springs: readonly Spring[], x: number, z: number, count: number): Spring[] =>
  [...springs].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, count);

export function plumesOf(springs: readonly Spring[]): Plume[] {
  const { kinds, spread } = SPRING.steam;
  const out: { rank: number; plume: Plume }[] = [];
  for (const s of springs) {
    const { plumes, size, rise } = kinds[s.type];
    const count = Math.max(1, Math.round(s.radius * plumes));
    for (let i = 0; i < count; i++) {
      const seed = propSeed(s.x + i * 1.37, s.z - i * 0.71);
      const angle = i * 2.399963 + seed;
      const reach = Math.sqrt((i + 0.5) / count) * s.radius * spread;
      out.push({
        rank: i / count,
        plume: {
          x: s.x + Math.cos(angle) * reach,
          y: s.surface,
          z: s.z + Math.sin(angle) * reach,
          phase: (i * 0.618034 + seed) % 1,
          size: size * (0.75 + seed * 0.5),
          spin: seed * Math.PI * 2,
          rise,
          pace: 1,
        },
      });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).map((p) => p.plume);
}
