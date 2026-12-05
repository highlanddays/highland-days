import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { LIBKTX_VERSION, installedLibktxVersion, libktxDir } from '../tools.ts';

export type KtxMode = 'etc1s' | 'uastc';

export interface KtxSource {
  size: number;
  levels: Uint8Array[][];
  srgb: boolean;
  mode: KtxMode;
}

interface Embind {
  delete(): void;
}

interface CreateInfo extends Embind {
  vkFormat: number;
  baseWidth: number;
  baseHeight: number;
  baseDepth: number;
  numDimensions: number;
  numLevels: number;
  numLayers: number;
  numFaces: number;
  isArray: boolean;
  generateMipmaps: boolean;
}

interface BasisParams extends Embind {
  uastc: boolean;
  qualityLevel: number;
  compressionLevel: number;
  uastcRDO: boolean;
  uastcRDOQualityScalar: number;
}

interface KtxTexture extends Embind {
  setImageFromMemory(level: number, layer: number, face: number, data: Uint8Array): number;
  compressBasis(params: BasisParams): number;
  deflateZstd(level: number): number;
  writeToMemory(): Uint8Array;
}

interface LibKtx {
  textureCreateInfo: new () => CreateInfo;
  basisParams: new () => BasisParams;
  texture: new (info: CreateInfo, storage: number) => KtxTexture;
  VkFormat: { R8G8B8A8_SRGB: number; R8G8B8A8_UNORM: number };
  TextureCreateStorageEnum: { ALLOC_STORAGE: number };
  ErrorCode: { SUCCESS: number };
}

type Factory = (options: { wasmBinary: Buffer }) => Promise<LibKtx>;

export const KTX_SETTINGS = { etc1sQuality: 160, etc1sEffort: 2, uastcRdo: 1.25, zstd: 18 } as const;

let loaded: Promise<LibKtx> | null = null;

function load(): Promise<LibKtx> {
  if (installedLibktxVersion() !== LIBKTX_VERSION) throw new Error(`libktx ${LIBKTX_VERSION} belum terpasang: jalankan npm run tools`);
  const dir = libktxDir();
  const source = readFileSync(join(dir, 'libktx.js'), 'utf8');
  const require = createRequire(join(dir, 'libktx.js'));
  const wrapped = runInThisContext(`(function (require, __dirname) {\n${source}\nreturn createKtxModule;\n})`, {
    filename: join(dir, 'libktx.js'),
  }) as (r: NodeJS.Require, d: string) => Factory;
  const factory = wrapped(require, dir);
  return factory({ wasmBinary: readFileSync(join(dir, 'libktx.wasm')) });
}

function check(code: number, ktx: LibKtx, what: string): void {
  if (code !== ktx.ErrorCode.SUCCESS) throw new Error(`libktx gagal ${what} (kode ${String(code)})`);
}

export async function encodeKtx2(src: KtxSource): Promise<Uint8Array> {
  loaded ??= load();
  const ktx = await loaded;
  const layers = src.levels[0]?.length ?? 0;
  const info = new ktx.textureCreateInfo();
  info.vkFormat = src.srgb ? ktx.VkFormat.R8G8B8A8_SRGB : ktx.VkFormat.R8G8B8A8_UNORM;
  info.baseWidth = info.baseHeight = src.size;
  info.baseDepth = 1;
  info.numDimensions = 2;
  info.numLevels = src.levels.length;
  info.numLayers = layers;
  info.numFaces = 1;
  info.isArray = layers > 1;
  info.generateMipmaps = false;
  const texture = new ktx.texture(info, ktx.TextureCreateStorageEnum.ALLOC_STORAGE);
  const params = new ktx.basisParams();
  try {
    src.levels.forEach((level, l) => {
      level.forEach((data, layer) => {
        check(texture.setImageFromMemory(l, layer, 0, data), ktx, `mengisi level ${String(l)} lapis ${String(layer)}`);
      });
    });
    params.uastc = src.mode === 'uastc';
    params.qualityLevel = KTX_SETTINGS.etc1sQuality;
    params.compressionLevel = KTX_SETTINGS.etc1sEffort;
    params.uastcRDO = src.mode === 'uastc';
    params.uastcRDOQualityScalar = KTX_SETTINGS.uastcRdo;
    check(texture.compressBasis(params), ktx, 'mengompres Basis');
    if (src.mode === 'uastc') check(texture.deflateZstd(KTX_SETTINGS.zstd), ktx, 'zstd');
    return texture.writeToMemory().slice();
  } finally {
    params.delete();
    texture.delete();
    info.delete();
  }
}
