import { CompressedTexture, DataTexture, Texture, type Material, type Object3D } from 'three';

const MB = 1024 * 1024;

interface Sized {
  width?: number;
  height?: number;
  data?: { byteLength: number };
}

export function textureBytes(texture: Texture): number {
  if (texture instanceof CompressedTexture) {
    const levels = texture.mipmaps as Sized[] | undefined;
    return (levels ?? []).reduce((sum, level) => sum + (level.data?.byteLength ?? 0), 0);
  }
  const image = texture.image as Sized | null;
  if (!image) return 0;
  const base = texture instanceof DataTexture && image.data ? image.data.byteLength : (image.width ?? 0) * (image.height ?? 0) * 4;
  return texture.generateMipmaps ? Math.round((base * 4) / 3) : base;
}

export function texturesOf(root: Object3D): Set<Texture> {
  const out = new Set<Texture>();
  root.traverse((node) => {
    const material = (node as { material?: Material | Material[] }).material;
    if (!material) return;
    for (const m of [material].flat())
      for (const value of Object.values(m) as unknown[])
        if (value instanceof Texture && !value.isRenderTargetTexture) out.add(value as Texture);
  });
  return out;
}

export const textureMegabytes = (root: Object3D): number => [...texturesOf(root)].reduce((sum, t) => sum + textureBytes(t), 0) / MB;
