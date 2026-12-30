import { Group } from 'three';
import { SPRING, WATERFALL } from '../../config/world';
import { propSeed } from '../map/hash';
import { elevation, type AreaData } from '../map/logic';
import { fallMesh, setFallTime, type FallShape } from './fall';
import { fallReach, waterfallsOf, type Waterfall } from './logic';
import { springsOf, type Plume, type Spring } from './spring';
import { SteamView } from './steam';

interface Placed extends FallShape {
  x: number;
  z: number;
  turn: number;
  tint: string;
}

const tintOf = (w: Waterfall, springs: readonly Spring[]): string => {
  const from = springs.find((s) => Math.hypot((w.from.x + w.to.x) / 2 - s.x, (w.from.z + w.to.z) / 2 - s.z) < s.radius + SPRING.reach);
  return from ? SPRING.water[from.type].fall : WATERFALL.tint;
};

export function placedFalls(area: AreaData): Placed[] {
  const springs = springsOf(area);
  return waterfallsOf(area).map((w) => {
    const along = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => [w.from.x + (w.to.x - w.from.x) * t, w.from.z + (w.to.z - w.from.z) * t] as const);
    const ground = (out: number) => Math.max(...along.map(([x, z]) => elevation(area, x + w.normal.x * out, z + w.normal.z * out)));
    return {
      x: (w.from.x + w.to.x) / 2,
      z: (w.from.z + w.to.z) / 2,
      turn: Math.atan2(w.normal.x, w.normal.z),
      width: Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z),
      top: w.top,
      bottom: w.bottom,
      reach: fallReach(w.top, w.bottom, ground),
      tint: tintOf(w, springs),
    };
  });
}

export function sprayOf(falls: readonly Placed[]): Plume[] {
  const { perMeter, size, rise, pace, spread } = WATERFALL.spray;
  return falls.flatMap((f) => {
    const count = Math.max(4, Math.round(f.width * perMeter));
    return Array.from({ length: count }, (_, i): Plume => {
      const seed = propSeed(f.x + i * 1.37, f.z - i * 0.71);
      const side = ((i + 0.5) / count - 0.5) * f.width;
      const out = f.reach + (seed - 0.4) * spread;
      return {
        x: f.x + Math.cos(f.turn) * side + Math.sin(f.turn) * out,
        y: f.bottom,
        z: f.z - Math.sin(f.turn) * side + Math.cos(f.turn) * out,
        phase: (i * 0.618034 + seed) % 1,
        size: size * (0.7 + seed * 0.6) * Math.min(1.6, Math.sqrt(f.top - f.bottom)),
        spin: seed * Math.PI * 2,
        rise,
        pace,
      };
    });
  });
}

export class WaterfallView {
  readonly object = new Group();
  private readonly spray = new SteamView();
  private readonly falls = new Group();
  private built: string | null = null;

  constructor() {
    this.object.name = 'waterfalls';
    this.object.add(this.falls, this.spray.object);
  }

  build(area: AreaData): boolean {
    const placed = placedFalls(area);
    const id = `${area.id}|${JSON.stringify(placed)}`;
    if (id === this.built) return false;
    this.built = id;
    for (const old of this.falls.children) if ('geometry' in old) (old.geometry as { dispose(): void }).dispose();
    this.falls.clear();
    for (const f of placed) {
      const mesh = fallMesh(f, f.tint);
      mesh.position.set(f.x, 0, f.z);
      mesh.rotation.y = f.turn;
      this.falls.add(mesh);
    }
    this.spray.build(sprayOf(placed));
    return true;
  }

  count(): number {
    return this.falls.children.length;
  }

  update(time: number, focus: { x: number; z: number } | null, density: number): void {
    setFallTime(time);
    this.spray.update(time, focus, density);
  }
}
