import { Mesh, ShaderMaterial, type Material, type Object3D } from 'three';
import { FADE_MARK, fadeOf, sceneFade } from '../../render/fade';
import { cloneMaterial } from '../../render/material';

export const revealFade = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

interface Swap {
  mesh: Mesh;
  original: Material | Material[];
  clones: Material[];
}

interface Job {
  key: string;
  t: number;
  swaps: Swap[];
}

const fadable = (m: Material): boolean => !(m instanceof ShaderMaterial) && m.customProgramCacheKey().includes(FADE_MARK);

export class Reveal {
  private readonly jobs = new Map<Object3D, Job>();
  private readonly pool = new Map<Material, Material[]>();
  private readonly clones = new Set<Material>();
  private total = 0;
  private readonly duration: number;

  constructor(duration: number) {
    this.duration = duration;
  }

  get started(): number {
    return this.total;
  }

  get active(): number {
    return this.jobs.size;
  }

  busy(key: string): boolean {
    for (const job of this.jobs.values()) if (job.key === key) return true;
    return false;
  }

  start(node: Object3D, key: string): void {
    if (this.jobs.has(node)) return;
    sceneFade.attach(node);
    const swaps: Swap[] = [];
    node.traverse((n) => {
      if (!(n instanceof Mesh)) return;
      const mesh: Mesh = n as Mesh;
      const original = mesh.material;
      const list = Array.isArray(original) ? original : [original];
      if (list.length === 0 || !list.every(fadable)) return;
      const clones = list.map((m) => this.take(m));
      mesh.material = Array.isArray(original) ? clones : (clones[0] ?? original);
      swaps.push({ mesh, original, clones });
    });
    if (swaps.length === 0) return;
    const job = { key, t: 0, swaps };
    this.jobs.set(node, job);
    this.total++;
    this.paint(job);
  }

  stop(node: Object3D): void {
    const job = this.jobs.get(node);
    if (!job) return;
    this.jobs.delete(node);
    this.finish(job);
  }

  update(dt: number): string[] {
    const done: string[] = [];
    for (const [node, job] of this.jobs) {
      job.t += dt / this.duration;
      if (job.t < 1) {
        this.paint(job);
        continue;
      }
      this.jobs.delete(node);
      this.finish(job);
      done.push(job.key);
    }
    return done;
  }

  stopAll(): void {
    for (const job of this.jobs.values()) this.finish(job);
    this.jobs.clear();
  }

  clear(): void {
    this.stopAll();
    for (const c of this.clones) c.dispose();
    this.clones.clear();
    this.pool.clear();
  }

  private paint(job: Job): void {
    const fade = revealFade(job.t);
    for (const swap of job.swaps) for (const c of swap.clones) fadeOf(c).value = fade;
  }

  private finish(job: Job): void {
    for (const { mesh, original, clones } of job.swaps) {
      for (const c of clones) fadeOf(c).value = 1;
      const current = mesh.material;
      const mine = Array.isArray(current) ? current.every((m, i) => m === clones[i]) : current === clones[0];
      if (!mine) continue;
      mesh.material = original;
      const list = Array.isArray(original) ? original : [original];
      list.forEach((m, i) => {
        const c = clones[i];
        if (c) this.give(m, c);
      });
    }
  }

  private take(m: Material): Material {
    const spare = this.pool.get(m)?.pop();
    if (spare) {
      const fade = fadeOf(spare);
      spare.copy(m);
      fade.value = 0;
      return spare;
    }
    const c = cloneMaterial(m);
    this.clones.add(c);
    fadeOf(c).value = 0;
    return c;
  }

  private give(m: Material, c: Material): void {
    const list = this.pool.get(m) ?? [];
    list.push(c);
    this.pool.set(m, list);
  }
}
