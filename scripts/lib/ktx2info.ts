export interface Ktx2Info {
  width: number;
  height: number;
  layers: number;
  faces: number;
  levels: number;
  supercompression: number;
  model: 'etc1s' | 'uastc' | 'other';
  srgb: boolean;
  channel: number;
}

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];
const MODELS: Record<number, Ktx2Info['model']> = { 163: 'etc1s', 166: 'uastc' };
const KHR_DF_TRANSFER_SRGB = 2;

export function ktx2Info(bytes: Uint8Array): Ktx2Info {
  if (bytes.length < 80 || IDENTIFIER.some((b, i) => bytes[i] !== b)) throw new Error('Bukan file KTX2');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (at: number) => view.getUint32(at, true);
  const dfd = u32(48);
  return {
    width: u32(20),
    height: u32(24),
    layers: Math.max(1, u32(32)),
    faces: u32(36),
    levels: Math.max(1, u32(40)),
    supercompression: u32(44),
    model: MODELS[bytes[dfd + 12] ?? 0] ?? 'other',
    srgb: bytes[dfd + 14] === KHR_DF_TRANSFER_SRGB,
    channel: (bytes[dfd + 31] ?? 0) & 0x0f,
  };
}

export function gpuBytes(info: Ktx2Info, bytesPerPixel: number): number {
  let total = 0;
  for (let level = 0; level < info.levels; level++) {
    const w = Math.max(4, Math.ceil(Math.max(1, info.width >> level) / 4) * 4);
    const h = Math.max(4, Math.ceil(Math.max(1, info.height >> level) / 4) * 4);
    total += w * h * bytesPerPixel;
  }
  return total * info.layers * info.faces;
}
