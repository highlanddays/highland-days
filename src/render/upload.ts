import { Mesh, ShaderMaterial, Texture, type Material, type Object3D, type WebGLRenderer } from 'three';
import type { Steps } from '../engine/slicer';

const uploaded = new WeakSet<Texture>();

export function texturesOf(root: Object3D): Texture[] {
  const found = new Set<Texture>();
  const take = (value: unknown) => {
    if (!(value instanceof Texture)) return;
    const texture: Texture = value as Texture;
    if (texture.version > 0 && !uploaded.has(texture)) found.add(texture);
  };
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const list: Material[] = Array.isArray(node.material) ? (node.material as Material[]) : [node.material as Material];
    for (const material of list) {
      for (const value of Object.values(material)) take(value);
      if (material instanceof ShaderMaterial) for (const uniform of Object.values(material.uniforms)) take(uniform.value);
    }
  });
  return [...found];
}

export function* uploadSteps(renderer: Pick<WebGLRenderer, 'initTexture'>, root: Object3D): Steps<number> {
  const list = texturesOf(root);
  for (const texture of list) {
    renderer.initTexture(texture);
    uploaded.add(texture);
    yield;
  }
  return list.length;
}
