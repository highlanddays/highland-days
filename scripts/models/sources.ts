import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readImage, type Rgba } from '../lib/image.ts';
import { download, extract } from '../tools.ts';

export const AMBIENTCG: Record<string, string> = {
  Leaf001: '68a18ddcab33ced88a19b85efc14e2544c759e4ffc416a8f88223e35d13326bd',
  WoodFloor051: 'bf974d78d8cc9aaf225236b459e301b71e05b85c55fe184e5fa91119802d67a9',
  Tiles105: '8564ac10035808cde2fd571245355c2f9d4d8328df4d2137b8166e25625f1da0',
  Carpet016: 'aa80ddd641605afcb7e6616b7d4682c189b15ee5cc7522ea7cbeea5963a424c5',
  Wood049: '5859189c2be4588287aa84e77adbd38ba4a7d219122a31ee65674de72cb3e74b',
  Fabric030: '1f213d70f235716ba3034aec5b0ae0a2fcfa1e2e915532e08a06a3f171fbbcf3',
  LeafSet022: '5a137508f47324e754b5700797991a3295b3169e96b047b67ae4baa7b7c739ee',
  LeafSet024: 'd5cc56cede89f9ed4f6c115b41cf04a724956a2de4190f7c54f5df36d757db74',
  LeafSet019: 'f98aadf62c982965ae1b6c26919448e3c98b7ed06cf91c349c83f18a7a9fb054',
  Bark012: '9b7c6f949b179b132593364990d900d7dd50ffb8ccda9b14131491f47c34af3d',
  Bark014: '57b041e2b2494d7a044405317716db21accc9c876e0dfbc1480a6f0554a564ed',
  Plaster001: '080f62f6a8b052e4963dfbdaed8b6da86c002d5b1aeea7f82dc27a9a11400aba',
  Plaster002: 'cd2bbeee26dc111dc2679ce8ed3f25e2e8ccb2de86cb5c67b9c1ed02a3ab4ca4',
  Bricks085: '229b61d0810209f2e80267f1f6792d42bd27011e2a1c2f9c0a5b8d3a1efa0c98',
  RoofingTiles014A: '063ee741ba0254e0884080c549fe1098263d29b207ff63789388ebdb31f9ff6a',
  CorrugatedSteel005: '26896417a243c041d761240afc582ddcbfe5038b74ff8641e9ae8a4792f166ea',
  WoodSiding008: '3e6c1ed75ee96e3aa9ea3628efa030bcbc7e22254ab26650c6ce2050d1b0f3d9',
};

export const POLYHAVEN_TEXTURES: Record<string, { url: string; sha256: string }> = {
  periwinkle_plant_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/periwinkle_plant/periwinkle_plant_diff_1k.jpg',
    sha256: '32d61084e6c07fa3ca8e03b35b347a12717f971efc90e8fe1185931ee2298c56',
  },
  flower_gazania_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/flower_gazania/flower_gazania_diff_1k.jpg',
    sha256: '9d3022ebe7bfe0493a3e46aad87ea4746ea51df8c8b3e19294f1bb718a3147bb',
  },
  dandelion_01_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/dandelion_01/dandelion_01_diff_1k.jpg',
    sha256: '17e49d535dfce890e539038a80eaa77d90dab5f1781350266dd8f736ee7370d6',
  },
  grass_medium_01_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/grass_medium_01/grass_medium_01_diff_1k.jpg',
    sha256: '71495bd6a11fddcab0aaff38246fea1a7b802a705483f1c7cbca53955daa8050',
  },
  grass_medium_02_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/grass_medium_02/grass_medium_02_diff_1k.jpg',
    sha256: '91ae99005b449011aceb207a68a937258fd9bfd66ff367d344c50398b1df389c',
  },
  anthurium_botany_01_diff: {
    url: 'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/anthurium_botany_01/anthurium_botany_01_diff_1k.jpg',
    sha256: 'f759421f00e848d7d2915b409d98c6311cc601e4be17d4155e0852429fa4993e',
  },
};

export async function polyHavenTexture(id: string): Promise<Rgba> {
  const entry = POLYHAVEN_TEXTURES[id];
  if (!entry) throw new Error(`${id} belum terdaftar di POLYHAVEN_TEXTURES`);
  const dir = join(import.meta.dirname, '..', '..', '.cache', 'polyhaven');
  const file = join(dir, `${id}.jpg`);
  if (!existsSync(file)) {
    const bytes = await download(entry.url);
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (actual !== entry.sha256) throw new Error(`Checksum ${id} tidak cocok (${actual.slice(0, 12)}…)`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, bytes);
  }
  return readImage(file);
}

export const ambientCgUrl = (id: string): string => `https://ambientcg.com/get?file=${id}_1K-PNG.zip`;

const cacheDir = join(import.meta.dirname, '..', '..', '.cache', 'ambientcg');

export async function ambientCg(id: string): Promise<(map: string) => Rgba> {
  const expected = AMBIENTCG[id];
  if (!expected) throw new Error(`${id} belum terdaftar di AMBIENTCG`);
  const dir = join(cacheDir, id);
  if (!existsSync(join(dir, 'ok'))) {
    const archive = await download(ambientCgUrl(id));
    const actual = createHash('sha256').update(archive).digest('hex');
    if (actual !== expected)
      throw new Error(`Checksum ${id} tidak cocok (${actual.slice(0, 12)}…): perbarui AMBIENTCG kalau ambientCG mengganti arsipnya`);
    const work = mkdtempSync(join(tmpdir(), 'bb-acg-'));
    try {
      writeFileSync(join(work, `${id}.zip`), archive);
      mkdirSync(join(work, 'out'));
      extract(join(work, `${id}.zip`), join(work, 'out'));
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(cacheDir, { recursive: true });
      renameSync(join(work, 'out'), dir);
      writeFileSync(join(dir, 'ok'), expected);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
  return (map) => readImage(join(dir, `${id}_1K-PNG_${map}.png`));
}
