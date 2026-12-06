import { GRASS, TREE_WIND } from '../../config/world';

export interface Sway {
  bend: number;
  flutter: number;
}

export function treeSway(
  root: { x: number; z: number },
  local: readonly [number, number, number],
  sway: Sway,
  time: number,
  wind: typeof TREE_WIND = TREE_WIND,
  grass: Pick<typeof GRASS, 'wind'> = GRASS,
): [number, number, number] {
  const { dir, gust } = grass.wind;
  const along = root.x * dir[0] + root.z * dir[1];
  const g = Math.sin(along * gust.size - time * gust.speed) * 0.5 + 0.5;
  const bend = (Math.sin(time * wind.speed + along * wind.wave) * wind.amp + g * wind.gust) * sway.bend;
  const [px, py, pz] = local.map((v) => v * wind.flutterScale) as [number, number, number];
  const [s0, s1, s2] = wind.flutterSpeed;
  const f = wind.flutter * sway.flutter * sway.bend;
  return [
    dir[0] * bend + Math.sin(time * s0 + px + py) * f,
    Math.sin(time * s1 + pz) * f,
    dir[1] * bend + Math.sin(time * s2 + py + pz) * f,
  ];
}
