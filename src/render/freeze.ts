import { Object3D } from 'three';

function skipStill(this: Object3D, force?: boolean): void {
  if (force === true || this.matrixWorldNeedsUpdate) Object3D.prototype.updateMatrixWorld.call(this, force);
}

function settle(node: Object3D): boolean {
  if (node.userData.dynamic === true) return false;
  let still = true;
  for (const child of node.children) if (!settle(child)) still = false;
  node.matrixAutoUpdate = false;
  if (still) {
    node.userData.frozen = true;
    if (node.children.length > 0) node.updateMatrixWorld = skipStill;
  }
  return still;
}

export function freezeStatic(root: Object3D): boolean {
  root.updateMatrixWorld(true);
  return settle(root);
}
