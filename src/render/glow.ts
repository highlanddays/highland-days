import {
  DataTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  type Material,
  type Object3D,
} from 'three';

export interface Glow {
  color: string;
  intensity: number;
}

export const glowOf = (m: Material): Glow | undefined => m.userData.glow as Glow | undefined;

export function markGlow<M extends Material>(material: M, glow: Glow): M {
  material.userData.glow = { color: glow.color, intensity: glow.intensity };
  return material;
}

export function glowMaterials(root: Object3D, into = new Set<Material>()): Set<Material> {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const m of [node.material as Material | Material[]].flat()) if (glowOf(m)) into.add(m);
  });
  return into;
}

export function applyGlow(materials: Iterable<Material>, level: number): void {
  const k = Math.min(1, Math.max(0, level));
  for (const m of materials) {
    const glow = glowOf(m);
    if (!glow) continue;
    if (m instanceof MeshBasicMaterial) {
      m.opacity = glow.intensity * k;
      m.visible = k > 0.001;
      continue;
    }
    if (!(m instanceof MeshStandardMaterial || m instanceof MeshLambertMaterial)) continue;
    m.emissive.set(glow.color);
    m.emissiveIntensity = glow.intensity * k;
  }
}

export function radialFalloff(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x - c, y - c) / c);
      const a = (1 - d * d) ** 2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
    }
  return data;
}

export function poolTexture(size: number): DataTexture {
  const t = new DataTexture(radialFalloff(size), size, size, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
