import { Box3, Sphere, Vector3, type Object3D } from 'three';

export function centerOf(node: Object3D): { x: number; z: number; r: number } {
  const known = node.userData.center as { x: number; z: number; r: number } | undefined;
  if (known) return known;
  const sphere = new Box3().setFromObject(node, false).getBoundingSphere(new Sphere(new Vector3()));
  const out = { x: sphere.center.x, z: sphere.center.z, r: Number.isFinite(sphere.radius) ? sphere.radius : 0 };
  node.userData.center = out;
  return out;
}
