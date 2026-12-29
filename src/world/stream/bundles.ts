import { CHUNK_BUNDLE } from '../../config/world';
import { decodeBundle } from '../vector/pack';
import { bundleFile, bundleOf } from '../vector/stream';

export class ChunkBundles {
  private readonly loaded = new Map<string, Promise<Map<string, Uint8Array>>>();
  private readonly fetchBytes: (file: string) => Promise<Uint8Array>;
  private readonly keep: number;

  constructor(fetchBytes: (file: string) => Promise<Uint8Array>, keep: number = CHUNK_BUNDLE.keep) {
    this.fetchBytes = fetchBytes;
    this.keep = keep;
  }

  async chunk(id: string, cx: number, cz: number): Promise<Uint8Array> {
    const { bx, bz } = bundleOf(cx, cz);
    const file = bundleFile(id, bx, bz);
    let job = this.loaded.get(file);
    if (job) this.loaded.delete(file);
    else
      job = this.fetchBytes(file)
        .then(decodeBundle)
        .catch((error: unknown) => {
          this.loaded.delete(file);
          throw error;
        });
    this.loaded.set(file, job);
    for (const old of this.loaded.keys()) {
      if (this.loaded.size <= this.keep) break;
      this.loaded.delete(old);
    }
    const data = (await job).get(`${String(cx)}:${String(cz)}`);
    if (!data) throw new Error(`chunk ${String(cx)}-${String(cz)} tidak ada di ${file}`);
    return data;
  }

  files(): string[] {
    return [...this.loaded.keys()];
  }
}
