export interface HumanoidMeta {
  name: string;
  authors: readonly string[];
  otherLicenseUrl: string;
  creditNotation: 'required' | 'unnecessary';
}

interface GltfJson {
  nodes?: { name?: string }[];
  extensionsUsed?: string[];
  extensions?: Record<string, unknown>;
  extras?: Record<string, unknown>;
}

const MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
export const VRM_LICENSE = 'https://vrm.dev/licenses/1.0/';
const pad4 = (n: number): number => (n + 3) & ~3;

export const REQUIRED_BONES = [
  'hips',
  'spine',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot',
] as const;

function split(bytes: Uint8Array): { json: GltfJson; bin: Uint8Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || view.getUint32(0, true) !== MAGIC) throw new Error('bukan file GLB');
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK) throw new Error('chunk JSON GLB tidak ditemukan');
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as GltfJson;
  const at = 20 + jsonLength;
  if (at + 8 > bytes.length || view.getUint32(at + 4, true) !== BIN_CHUNK) return { json, bin: new Uint8Array(0) };
  return { json, bin: bytes.subarray(at + 8, at + 8 + view.getUint32(at, true)) };
}

function join(json: GltfJson, bin: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = pad4(text.length);
  const binLength = pad4(bin.length);
  const total = 20 + jsonLength + (bin.length > 0 ? 8 + binLength : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(text, 20);
  if (bin.length > 0) {
    view.setUint32(20 + jsonLength, binLength, true);
    view.setUint32(24 + jsonLength, BIN_CHUNK, true);
    out.set(bin, 28 + jsonLength);
  }
  return out;
}

export function humanBones(bytes: Uint8Array): Record<string, number> {
  const ext = split(bytes).json.extensions?.VRMC_vrm as { humanoid?: { humanBones?: Record<string, { node: number }> } } | undefined;
  return Object.fromEntries(Object.entries(ext?.humanoid?.humanBones ?? {}).map(([bone, { node }]) => [bone, node]));
}

export function addHumanoid(bytes: Uint8Array, meta: HumanoidMeta, bones: readonly string[]): Uint8Array {
  const { json, bin } = split(bytes);
  const nodes = new Map((json.nodes ?? []).map((n, i) => [n.name ?? '', i]));
  const missing = REQUIRED_BONES.filter((b) => !nodes.has(b));
  if (missing.length > 0) throw new Error(`tulang wajib tidak ada: ${missing.join(', ')}`);
  const humanBones = Object.fromEntries(bones.flatMap((b) => (nodes.has(b) ? [[b, { node: nodes.get(b) }]] : [])));
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'VRMC_vrm'])];
  json.extensions = {
    ...json.extensions,
    VRMC_vrm: {
      specVersion: '1.0',
      meta: {
        name: meta.name,
        authors: [...meta.authors],
        licenseUrl: VRM_LICENSE,
        otherLicenseUrl: meta.otherLicenseUrl,
        creditNotation: meta.creditNotation,
        commercialUsage: 'corporation',
        allowRedistribution: true,
        modification: 'allowModificationRedistribution',
      },
      humanoid: { humanBones },
    },
  };
  return join(json, bin);
}

export function addExtras(bytes: Uint8Array, extras: Record<string, unknown>): Uint8Array {
  const { json, bin } = split(bytes);
  json.extras = { ...json.extras, ...extras };
  return join(json, bin);
}

export const extrasOf = (bytes: Uint8Array): Record<string, unknown> => split(bytes).json.extras ?? {};
