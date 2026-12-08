import { Group, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { WATER_FX } from '../config/world';
import { dropScale, stepParticles, type Particle } from '../entities/player/wet';
import { setWaterRipples } from '../render/water';

export class WaterFx {
  readonly object = new Group();
  private particles: Particle[] = [];
  private ripples: { x: number; z: number; age: number }[] = [];
  private readonly drops: InstancedMesh<IcosahedronGeometry, MeshStandardMaterial>;
  private readonly dummy = new Object3D();

  constructor() {
    this.object.name = 'water-fx';
    this.drops = new InstancedMesh(
      new IcosahedronGeometry(WATER_FX.dropRadius, WATER_FX.dropDetail),
      new MeshStandardMaterial({
        color: WATER_FX.drop,
        emissive: WATER_FX.ripple,
        emissiveIntensity: WATER_FX.dropGlow,
        roughness: WATER_FX.dropRoughness,
        metalness: 0,
        transparent: true,
        opacity: WATER_FX.dropOpacity,
        depthWrite: false,
      }),
      WATER_FX.maxParticles,
    );
    this.drops.count = 0;
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 3;
    this.object.add(this.drops);
  }

  add(list: readonly Particle[]): void {
    this.particles = [...this.particles, ...list].slice(-WATER_FX.maxParticles);
  }

  ripple(x: number, z: number): void {
    this.ripples = [...this.ripples, { x, z, age: 0 }].slice(-WATER_FX.ripples.max);
    setWaterRipples(this.ripples);
  }

  update(dt: number): void {
    this.particles = stepParticles(this.particles, dt, WATER_FX.gravity);
    this.particles.forEach((p, i) => {
      const k = dropScale(p, WATER_FX.dropFade);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.set(k, k * WATER_FX.dropStretch, k);
      this.dummy.updateMatrix();
      this.drops.setMatrixAt(i, this.dummy.matrix);
    });
    this.drops.count = this.particles.length;
    this.drops.instanceMatrix.needsUpdate = true;
    this.ripples = this.ripples.map((r) => ({ ...r, age: r.age + dt })).filter((r) => r.age < WATER_FX.ripples.life);
    setWaterRipples(this.ripples);
  }

  clear(): void {
    this.particles = [];
    this.ripples = [];
    this.update(0);
  }

  counts(): { particles: number; ripples: number } {
    return { particles: this.particles.length, ripples: this.ripples.length };
  }

  dropInfo(): { shape: string; triangles: number; opacity: number; scales: number[] } {
    const g = this.drops.geometry;
    return {
      shape: g.type,
      triangles: g.getAttribute('position').count / 3,
      opacity: this.drops.material.opacity,
      scales: this.particles.map((p) => dropScale(p, WATER_FX.dropFade)),
    };
  }
}
