import { Euler, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import { rawContent } from '../../content';
import { loadGltf } from '../../render/gltf';
import { accessoriesSchema, wearable, type Accessory, type AccessoryFit } from '../../systems/outfits/schema';

let catalog: readonly Accessory[] | null = null;

export const accessoryCatalog = (): readonly Accessory[] =>
  (catalog ??= accessoriesSchema.parse(rawContent['accessories.json']).accessories);

const TO_GLTF = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const FROM_GLTF = TO_GLTF.clone().invert();

export function fitMatrix(fit: AccessoryFit): Matrix4 {
  const [x, y, z] = fit.at;
  const [rx, ry, rz] = fit.turn ?? [0, 0, 0];
  const placed = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'XYZ')),
    new Vector3().setScalar(fit.scale),
  );
  return new Matrix4().multiplyMatrices(TO_GLTF, placed).multiply(FROM_GLTF);
}

export function boneLocal(fit: AccessoryFit, boneWorld: Matrix4): Matrix4 {
  return boneWorld.clone().invert().multiply(fitMatrix(fit));
}

export function place(object: Object3D, local: Matrix4): void {
  local.decompose(object.position, object.quaternion, object.scale);
}

export interface WornAccessory {
  item: Accessory;
  object: Object3D;
}

export async function loadAccessories(ids: readonly string[]): Promise<WornAccessory[]> {
  return Promise.all(
    wearable(accessoryCatalog(), ids).map(async (item) => {
      const object = (await loadGltf(item.model)).scene;
      object.name = `aksesori-${item.id}`;
      object.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.castShadow = true;
        node.frustumCulled = false;
      });
      return { item, object };
    }),
  );
}
