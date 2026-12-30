import type { Material } from 'three';

type Hooks = Pick<Material, 'onBeforeCompile' | 'customProgramCacheKey'>;

export function keep<T extends Material>(material: T): T {
  material.userData.shared = true;
  return material;
}

export function cloneMaterial<T extends Material>(material: T): T {
  const copy = material.clone();
  const source: Partial<Hooks> = material;
  const target: Partial<Hooks> = copy;
  if (Object.hasOwn(material, 'onBeforeCompile')) target.onBeforeCompile = source.onBeforeCompile;
  if (Object.hasOwn(material, 'customProgramCacheKey')) target.customProgramCacheKey = source.customProgramCacheKey;
  return copy;
}
