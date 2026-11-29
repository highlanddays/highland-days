import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type ColorSpace,
  type Texture,
} from 'three';
import { SURFACES, SURFACE_NAMES, type SurfaceName } from '../config/surfaces';
import { assetUrl } from '../core/assetUrl';

export interface SurfaceSet {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

const library = new Map<SurfaceName, SurfaceSet>();
const byAlbedo = new Map<string, SurfaceSet>();

async function slices(path: string, colorSpace: ColorSpace): Promise<Texture[]> {
  const response = await fetch(assetUrl(path));
  if (!response.ok) throw new Error(`Tekstur ${path} gagal dimuat (HTTP ${String(response.status)})`);
  const strip = await createImageBitmap(await response.blob());
  const size = strip.width;
  const count = Math.round(strip.height / size);
  const out: Texture[] = [];
  for (let i = 0; i < count; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')?.drawImage(strip, 0, i * size, size, size, 0, 0, size, size);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.colorSpace = colorSpace;
    texture.needsUpdate = true;
    out.push(texture);
  }
  strip.close();
  return out;
}

let loading: Promise<void> | null = null;

export function loadSurfaces(): Promise<void> {
  loading ??= Promise.all([
    slices(SURFACES.files.albedo, SRGBColorSpace),
    slices(SURFACES.files.normal, NoColorSpace),
    slices(SURFACES.files.rough, NoColorSpace),
  ]).then(([albedo, normal, rough]) => {
    if (albedo.length !== SURFACE_NAMES.length) throw new Error('Jumlah tekstur permukaan tidak cocok');
    SURFACE_NAMES.forEach((name, i) => {
      const set = { map: albedo[i], normalMap: normal[i], roughnessMap: rough[i] };
      if (!set.map || !set.normalMap || !set.roughnessMap) return;
      set.map.name = `surface:${name}`;
      const full = set as SurfaceSet;
      library.set(name, full);
      byAlbedo.set(full.map.source.uuid, full);
    });
  });
  return loading;
}

export const surfaceTexture = (name: SurfaceName): Texture | null => library.get(name)?.map ?? null;

export const surfaceSet = (name: SurfaceName): SurfaceSet | null => library.get(name) ?? null;

export const surfaceOf = (map: Texture): SurfaceSet | null => byAlbedo.get(map.source.uuid) ?? null;

export const surfacesReady = (): boolean => library.size === SURFACE_NAMES.length;
