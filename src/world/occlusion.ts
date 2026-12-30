import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Mesh,
  type Ray,
  Raycaster,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
} from 'three';
import { OCCLUSION } from '../config/world';
import { cloneMaterial } from '../render/material';
import { singlePass } from '../render/passes';
import type { OwnedRange } from '../render/merge';

export const fadeStep = (current: number, target: number, dt: number, speed: number): number =>
  current < target ? Math.min(target, current + speed * dt) : Math.max(target, current - speed * dt);

export interface Part {
  mesh: Mesh;
  start: number;
  count: number;
}

interface Owner {
  root: Object3D;
  parts: Part[];
  box: Box3;
}

interface Faded {
  meshes: Mesh[];
  originals: (Material | Material[])[];
  clones: Material[];
  copies: Mesh[];
  saved: { part: Part; positions: Float32Array }[];
  opacity: number;
}

const see = (m: Material): Material => {
  const c = cloneMaterial(m);
  c.transparent = true;
  c.depthWrite = false;
  singlePass(c);
  return c;
};

export function slicePart(part: Part): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(part.mesh.geometry.attributes)) {
    const a = attr as BufferAttribute;
    out.setAttribute(
      name,
      new BufferAttribute(a.array.slice(part.start * a.itemSize, (part.start + part.count) * a.itemSize), a.itemSize, a.normalized),
    );
  }
  out.computeBoundingSphere();
  return out;
}

const positionsOf = (part: Part) => part.mesh.geometry.getAttribute('position') as BufferAttribute;

const collapsed = new WeakMap<Mesh, number>();

function tally(part: Part, count: number): void {
  const gone = (collapsed.get(part.mesh) ?? 0) + count;
  collapsed.set(part.mesh, gone);
  part.mesh.visible = gone < positionsOf(part).count;
}

export function collapse(part: Part): Float32Array {
  const pos = positionsOf(part);
  const array = pos.array as Float32Array;
  const saved = array.slice(part.start * 3, (part.start + part.count) * 3);
  for (let i = 0; i < part.count; i++) array.set(saved.subarray(0, 3), (part.start + i) * 3);
  pos.needsUpdate = true;
  tally(part, part.count);
  return saved;
}

export function expand(part: Part, saved: Float32Array): void {
  const pos = positionsOf(part);
  (pos.array as Float32Array).set(saved, part.start * 3);
  pos.needsUpdate = true;
  tally(part, -part.count);
}

function fade(owner: Owner): Faded {
  const f: Faded = { meshes: [], originals: [], clones: [], copies: [], saved: [], opacity: 1 };
  owner.root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const original = node.material as Material | Material[];
    const copy = (m: Material) => {
      const c = see(m);
      f.clones.push(c);
      return c;
    };
    f.meshes.push(node as Mesh);
    f.originals.push(original);
    node.material = Array.isArray(original) ? original.map(copy) : copy(original);
  });
  for (const part of owner.parts) {
    const material = see(part.mesh.material as Material);
    const copy = new Mesh(slicePart(part), material);
    copy.name = 'fading';
    copy.applyMatrix4(part.mesh.matrix);
    copy.receiveShadow = part.mesh.receiveShadow;
    copy.castShadow = false;
    part.mesh.parent?.add(copy);
    copy.updateMatrixWorld(true);
    f.copies.push(copy);
    f.clones.push(material);
    f.saved.push({ part, positions: collapse(part) });
  }
  return f;
}

function restore(f: Faded): void {
  f.meshes.forEach((mesh, i) => {
    const original = f.originals[i];
    if (original) mesh.material = original;
  });
  for (const copy of f.copies) {
    copy.removeFromParent();
    copy.geometry.dispose();
  }
  for (const { part, positions } of f.saved) expand(part, positions);
  for (const c of f.clones) c.dispose();
}

export function ownersOf(merged: readonly Mesh[]): Map<Object3D, Part[]> {
  const out = new Map<Object3D, Part[]>();
  for (const mesh of merged) {
    const ranges = mesh.userData.owners as OwnedRange[] | undefined;
    for (const r of ranges ?? []) {
      const list = out.get(r.owner) ?? [];
      list.push({ mesh, start: r.start, count: r.count });
      out.set(r.owner, list);
    }
  }
  return out;
}

const partBoxes = new WeakMap<Mesh, Map<number, Box3>>();
const rootBoxes = new WeakMap<Object3D, Box3>();
const meshy = new WeakMap<Object3D, boolean>();

function hasMesh(root: Object3D): boolean {
  let known = meshy.get(root);
  if (known === undefined) {
    known = root.getObjectsByProperty('isMesh', true).length > 0;
    meshy.set(root, known);
  }
  return known;
}

function rootBox(root: Object3D): Box3 {
  let box = rootBoxes.get(root);
  if (!box) {
    root.updateWorldMatrix(true, true);
    box = new Box3().setFromObject(root);
    rootBoxes.set(root, box);
  }
  return box;
}

const reaches = (ray: Ray, box: Box3, far: number, point: Vector3): boolean =>
  box.containsPoint(ray.origin) || (ray.intersectBox(box, point) !== null && point.distanceTo(ray.origin) <= far);

const samePart = (a: Part, b: Part): boolean => a.mesh === b.mesh && a.start === b.start && a.count === b.count;

function still(f: Faded, candidate: boolean, owner: Owner | undefined): boolean {
  if (!candidate && !owner) return false;
  if (f.meshes.some((m) => [m.material].flat().some((x) => !f.clones.includes(x)))) return false;
  const parts = owner?.parts ?? [];
  if (parts.length !== f.saved.length) return false;
  return f.saved.every(({ part }) => part.mesh.parent !== null && parts.some((p) => samePart(p, part)));
}

function partBox(part: Part): Box3 {
  let byStart = partBoxes.get(part.mesh);
  if (!byStart) {
    byStart = new Map();
    partBoxes.set(part.mesh, byStart);
  }
  const known = byStart.get(part.start);
  if (known) return known;
  const box = new Box3();
  const v = new Vector3();
  part.mesh.updateWorldMatrix(true, false);
  const pos = positionsOf(part);
  for (let i = part.start; i < part.start + part.count; i++)
    box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(part.mesh.matrixWorld));
  byStart.set(part.start, box);
  return box;
}

export class OcclusionFader {
  private readonly ray = new Raycaster();
  private readonly faded = new Map<Object3D, Faded>();
  private candidates: Object3D[] = [];
  private roots = new Set<Object3D>();
  private owners: Owner[] = [];
  private readonly point = new Vector3();
  private readonly near: Object3D[] = [];
  private seen: number[] = [];
  private hits = new Set<Object3D>();
  private checks = 0;

  setCandidates(props: readonly Object3D[], merged: readonly Mesh[] = []): void {
    const fadeable = props.filter((p) => OCCLUSION.fade.some((model) => p.name === `prop:${model}`));
    const parts = ownersOf(merged);
    this.candidates = fadeable.filter(hasMesh);
    this.roots = new Set(this.candidates);
    this.owners = fadeable.flatMap((root) => {
      const own = parts.get(root);
      if (!own) return [];
      const box = new Box3();
      for (const part of own) box.union(partBox(part));
      return [{ root, parts: own, box }];
    });
    for (const [root, f] of this.faded) {
      if (
        still(
          f,
          this.roots.has(root),
          this.owners.find((o) => o.root === root),
        )
      )
        continue;
      restore(f);
      this.faded.delete(root);
    }
    this.hits.clear();
    this.seen = [];
  }

  clear(): void {
    for (const f of this.faded.values()) restore(f);
    this.faded.clear();
    this.hits.clear();
    this.seen = [];
  }

  get tests(): number {
    return this.checks;
  }

  occluding(): string[] {
    return [...this.faded.keys()].map((r) => r.name).sort();
  }

  private hitsOwner(owner: Owner, ray: Ray, far: number): boolean {
    const point = this.point;
    if (!reaches(ray, owner.box, far, point)) return false;
    const saved = this.faded.get(owner.root)?.saved;
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    for (const part of owner.parts) {
      const local = ray.clone().applyMatrix4(new Matrix4().copy(part.mesh.matrixWorld).invert());
      const kept = saved?.find((s) => samePart(s.part, part))?.positions;
      const pos = positionsOf(part);
      const at = (i: number, v: Vector3) => (kept ? v.fromArray(kept, (i - part.start) * 3) : v.fromBufferAttribute(pos, i));
      for (let i = part.start; i + 2 < part.start + part.count; i += 3) {
        if (!local.intersectTriangle(at(i, a), at(i + 1, b), at(i + 2, c), false, point)) continue;
        if (point.applyMatrix4(part.mesh.matrixWorld).distanceTo(ray.origin) <= far) return true;
      }
    }
    return false;
  }

  update(camera: Camera, targets: readonly Vector3[], dt: number | null): void {
    const origin = camera.getWorldPosition(new Vector3());
    const view = [origin, ...targets].flatMap((v) => [v.x, v.y, v.z]);
    const same = dt !== null && view.length === this.seen.length && view.every((v, i) => v === this.seen[i]);
    if (!same) {
      this.seen = view;
      this.hits = this.cast(origin, targets);
    }
    this.apply(this.hits, dt);
  }

  private cast(origin: Vector3, targets: readonly Vector3[]): Set<Object3D> {
    const hits = new Set<Object3D>();
    const dir = new Vector3();
    for (const target of targets) {
      dir.copy(target).sub(origin);
      const far = dir.length() - OCCLUSION.margin;
      if (far <= 0) continue;
      this.ray.set(origin, dir.normalize());
      this.ray.far = far;
      this.near.length = 0;
      for (const c of this.candidates) if (!hits.has(c) && reaches(this.ray.ray, rootBox(c), far, this.point)) this.near.push(c);
      this.checks += this.near.length;
      for (const hit of this.ray.intersectObjects(this.near, true)) {
        let node: Object3D | null = hit.object;
        while (node && !this.roots.has(node)) node = node.parent;
        if (node) hits.add(node);
      }
      for (const owner of this.owners) if (!hits.has(owner.root) && this.hitsOwner(owner, this.ray.ray, far)) hits.add(owner.root);
    }
    return hits;
  }

  private apply(hits: ReadonlySet<Object3D>, dt: number | null): void {
    for (const root of hits) {
      if (this.faded.has(root)) continue;
      const owner = this.owners.find((o) => o.root === root) ?? { root, parts: [], box: new Box3() };
      this.faded.set(root, fade(owner));
    }
    for (const [root, f] of this.faded) {
      const target = hits.has(root) ? OCCLUSION.opacity : 1;
      f.opacity = dt === null ? target : fadeStep(f.opacity, target, dt, OCCLUSION.speed);
      if (f.opacity >= 1) {
        restore(f);
        this.faded.delete(root);
        continue;
      }
      for (const c of f.clones) c.opacity = f.opacity;
    }
  }
}
