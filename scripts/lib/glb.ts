export interface GlbImage {
  mimeType?: string;
  uri?: string;
  bytes: Uint8Array | null;
}

export interface GlbInfo {
  extensionsUsed: string[];
  extensionsRequired: string[];
  images: GlbImage[];
  meshes: number;
  animations: number;
  attributes: string[];
  nodes: string[];
}

interface GltfJson {
  nodes?: { name?: string }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  images?: { mimeType?: string; uri?: string; bufferView?: number }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  animations?: unknown[];
}

const GLB_MAGIC = 0x46546c67;
const CHUNK_BIN = 0x004e4942;

export function glbInfo(bytes: Uint8Array): GlbInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || view.getUint32(0, true) !== GLB_MAGIC) throw new Error('Bukan file GLB');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as GltfJson;
  const binAt = 20 + jsonLength;
  const bin =
    binAt + 8 <= bytes.length && view.getUint32(binAt + 4, true) === CHUNK_BIN
      ? bytes.subarray(binAt + 8, binAt + 8 + view.getUint32(binAt, true))
      : null;
  const images = (json.images ?? []).map((image): GlbImage => {
    const bufferView = image.bufferView === undefined ? undefined : json.bufferViews?.[image.bufferView];
    const start = bufferView?.byteOffset ?? 0;
    return {
      mimeType: image.mimeType,
      uri: image.uri,
      bytes: bin && bufferView ? bin.subarray(start, start + bufferView.byteLength) : null,
    };
  });
  return {
    extensionsUsed: json.extensionsUsed ?? [],
    extensionsRequired: json.extensionsRequired ?? [],
    images,
    meshes: json.meshes?.length ?? 0,
    animations: json.animations?.length ?? 0,
    attributes: [...new Set((json.meshes ?? []).flatMap((m) => m.primitives.flatMap((p) => Object.keys(p.attributes))))].sort(),
    nodes: (json.nodes ?? []).flatMap((n) => (n.name ? [n.name] : [])),
  };
}
