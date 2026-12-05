import { CompressedArrayTexture, type Texture } from 'three';
import { SURFACES, SURFACE_NAMES, type SurfaceName } from '../config/surfaces';
import { loadKtx2, sizedPath, sliceLayers } from './ktx2';

export interface SurfaceSet {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

const library = new Map<SurfaceName, SurfaceSet>();
const byAlbedo = new Map<string, SurfaceSet>();

async function slices(base: string): Promise<Texture[]> {
  const array = await loadKtx2(sizedPath(base));
  if (!(array instanceof CompressedArrayTexture)) throw new Error(`Tekstur ${base} bukan array`);
  const layers = sliceLayers(array);
  array.dispose();
  return layers;
}

let loading: Promise<void> | null = null;

export function loadSurfaces(): Promise<void> {
  loading ??= Promise.all([slices(SURFACES.files.albedo), slices(SURFACES.files.normal), slices(SURFACES.files.orm)]).then(
    ([albedo, normal, orm]) => {
      if (albedo.length !== SURFACE_NAMES.length) throw new Error('Jumlah tekstur permukaan tidak cocok');
      SURFACE_NAMES.forEach((name, i) => {
        const map = albedo[i];
        const normalMap = normal[i];
        const roughnessMap = orm[i];
        if (!map || !normalMap || !roughnessMap) return;
        map.name = `surface:${name}`;
        const set = { map, normalMap, roughnessMap };
        library.set(name, set);
        byAlbedo.set(map.source.uuid, set);
      });
    },
  );
  return loading;
}

export const surfaceTexture = (name: SurfaceName): Texture | null => library.get(name)?.map ?? null;

export const surfaceSet = (name: SurfaceName): SurfaceSet | null => library.get(name) ?? null;

export const surfaceOf = (map: Texture): SurfaceSet | null => byAlbedo.get(map.source.uuid) ?? null;

export const surfacesReady = (): boolean => library.size === SURFACE_NAMES.length;
