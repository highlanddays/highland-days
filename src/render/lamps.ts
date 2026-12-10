import { Color, Object3D, SpotLight, type Scene } from 'three';
import { LAMP_LIGHT } from '../config/lighting';

export interface LampHead {
  x: number;
  y: number;
  z: number;
}

export interface LampSlot extends LampHead {
  weight: number;
}

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export const distanceWeight = (d: number, near: number = LAMP_LIGHT.fade.near, far: number = LAMP_LIGHT.fade.far): number =>
  1 - smooth((d - near) / (far - near));

export function pickLamps(heads: readonly LampHead[], focus: { x: number; z: number }, count: number): LampSlot[] {
  if (count <= 0) return [];
  const ranked = heads
    .map((h) => ({ h, d: Math.hypot(h.x - focus.x, h.z - focus.z) }))
    .filter((e) => e.d < LAMP_LIGHT.fade.far)
    .sort((a, b) => a.d - b.d);
  const next = ranked[count]?.d ?? Infinity;
  return ranked
    .slice(0, count)
    .map(({ h, d }) => ({ ...h, weight: Math.min(distanceWeight(d), smooth((next - d) / LAMP_LIGHT.handoff)) }))
    .filter((s) => s.weight > 0);
}

export class LampLights {
  readonly group = new Object3D();
  private readonly lights: SpotLight[] = [];
  private heads: LampHead[] = [];
  private readonly layers: readonly number[];

  constructor(scene: Scene, layers: readonly number[] = []) {
    this.group.name = 'lamp-lights';
    this.layers = layers;
    scene.add(this.group);
  }

  setCount(count: number): void {
    while (this.lights.length > count) {
      const light = this.lights.pop();
      light?.target.removeFromParent();
      light?.removeFromParent();
    }
    while (this.lights.length < count) {
      const light = new SpotLight(
        new Color(LAMP_LIGHT.color),
        0,
        LAMP_LIGHT.distance,
        LAMP_LIGHT.angle,
        LAMP_LIGHT.penumbra,
        LAMP_LIGHT.decay,
      );
      light.castShadow = false;
      light.visible = false;
      for (const layer of this.layers) light.layers.enable(layer);
      this.group.add(light, light.target);
      this.lights.push(light);
    }
  }

  setHeads(heads: readonly LampHead[]): void {
    this.heads = [...heads];
  }

  update(focus: { x: number; z: number } | null, glow: number): void {
    const slots = focus && glow > 0 ? pickLamps(this.heads, focus, this.lights.length) : [];
    const active = slots.length > 0;
    this.lights.forEach((light, i) => {
      light.visible = active;
      const s = slots[i];
      light.intensity = s ? LAMP_LIGHT.intensity * glow * s.weight : 0;
      if (!s) return;
      light.position.set(s.x, s.y - LAMP_LIGHT.drop, s.z);
      light.target.position.set(s.x, s.y - LAMP_LIGHT.drop - 1, s.z);
    });
  }

  state(): { lights: number; lit: number; heads: number; active: boolean } {
    return {
      lights: this.lights.length,
      lit: this.lights.filter((l) => l.visible && l.intensity > 0).length,
      heads: this.heads.length,
      active: this.lights.some((l) => l.visible),
    };
  }
}
