import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../core/assetUrl';
import { ktx2Loader, modelPath } from './ktx2';

let loader: GLTFLoader | null = null;

export function gltfLoader(): GLTFLoader {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2Loader());
  return loader;
}

export const loadGltf = (file: string): Promise<GLTF> => gltfLoader().loadAsync(assetUrl(modelPath(file)));
