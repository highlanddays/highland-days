import {
  CompressedTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LoadingManager,
  RepeatWrapping,
  type CompressedArrayTexture,
  type CompressedTextureMipmap,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { modelFile } from '../config/models';
import { textureFile } from '../config/textures';
import { assetHash, assetUrl } from '../core/assetUrl';
import { sizedChoice } from '../systems/download/logic';
import { cachedBuffer } from '../systems/download/runtime';
import { profile } from './look';

export const TRANSCODER_PATH = 'libs/basis/';

let loader: KTX2Loader | null = null;

export function setupKtx2(renderer: WebGLRenderer): void {
  const base = `${import.meta.env.BASE_URL}assets/${TRANSCODER_PATH}`;
  const manager = new LoadingManager();
  const prefix = `${import.meta.env.BASE_URL}assets/`;
  manager.setURLModifier((url) => (url.startsWith(base) && !url.includes('?') ? `${url}?v=${assetHash(url.slice(prefix.length))}` : url));
  loader ??= new KTX2Loader(manager).setTranscoderPath(base).detectSupport(renderer);
}

export function ktx2Loader(): KTX2Loader {
  if (!loader) throw new Error('KTX2Loader belum disiapkan (setupKtx2)');
  return loader;
}

const paths = (): string[] => __ASSET_MANIFEST__.map(([path]) => path);

export function sizedPath(base: string, limit = profile().texture): string {
  const size = sizedChoice(paths(), limit).get(`${base}.ktx2`);
  if (size === undefined) throw new Error(`Tekstur ${base} tidak ada di manifest`);
  return textureFile(base, size);
}

export function modelPath(file: string, limit = profile().texture): string {
  const size = sizedChoice(paths(), limit).get(`models/${file}.glb`);
  return size === undefined ? `models/${file}.glb` : modelFile(`models/${file}`, size);
}

function prepare<T extends Texture>(texture: T): T {
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export async function loadKtx2(path: string): Promise<CompressedTexture> {
  const buffer = await cachedBuffer(new URL(assetUrl(path), location.href).href);
  const texture = await new Promise<CompressedTexture>((resolve, reject) => {
    ktx2Loader().parse(buffer, resolve, reject);
  });
  texture.name = path;
  return prepare(texture);
}

export function sliceLayers(array: CompressedArrayTexture): CompressedTexture[] {
  const { width, height, depth } = array.image;
  return Array.from({ length: depth }, (_, layer) => {
    const mipmaps: CompressedTextureMipmap[] = array.mipmaps.map((mip) => {
      const step = mip.data.length / depth;
      return { width: mip.width, height: mip.height, data: mip.data.subarray(layer * step, (layer + 1) * step) };
    });
    const texture = new CompressedTexture(mipmaps, width, height, array.format, array.type);
    texture.colorSpace = array.colorSpace;
    texture.generateMipmaps = false;
    return prepare(texture);
  });
}
