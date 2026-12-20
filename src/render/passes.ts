import { DoubleSide, InstancedMesh, MeshDepthMaterial, SkinnedMesh, type Material, type Mesh } from 'three';

const depth = { instanced: new MeshDepthMaterial(), skinned: new MeshDepthMaterial() };
for (const m of Object.values(depth)) m.userData.shared = true;

export function singlePass(material: Material): void {
  if (material.transparent && material.side === DoubleSide) material.forceSinglePass = true;
}

export function stablePasses(mesh: Mesh): void {
  const list: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of list) singlePass(material);
  if (mesh.customDepthMaterial || list.length !== 1) return;
  const material = list[0];
  if (!material || material.alphaTest > 0 || material.alphaToCoverage) return;
  if (mesh instanceof InstancedMesh) mesh.customDepthMaterial = depth.instanced;
  else if (mesh instanceof SkinnedMesh) mesh.customDepthMaterial = depth.skinned;
}
