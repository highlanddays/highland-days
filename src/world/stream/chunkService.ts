import { applyChunk, dropChunk, openStream, type StreamedArea } from '../vector/load';
import { flowField } from '../water/flow';
import { chunkRegion, partData, transferList, type WorkerReply, type WorkerRequest } from './chunkData';

interface Replica {
  stream: StreamedArea;
}

export interface ServiceReply {
  reply: WorkerReply;
  transfer: ArrayBuffer[];
}

export class ChunkService {
  private readonly replicas = new Map<string, Replica>();

  get areas(): string[] {
    return [...this.replicas.keys()];
  }

  handle(request: WorkerRequest): ServiceReply | null {
    if (request.type === 'open') {
      const { stream } = openStream(request.index);
      if (stream) this.replicas.set(request.id, { stream });
      return null;
    }
    if (request.type === 'chunk') {
      const replica = this.replicas.get(request.id);
      if (!replica) return null;
      applyChunk(replica.stream, request.data);
      return null;
    }
    if (request.type === 'drop') {
      const replica = this.replicas.get(request.id);
      if (!replica) return null;
      dropChunk(replica.stream, request.cx, request.cz);
      return null;
    }
    const { job, build } = request;
    const replica = this.replicas.get(build.id);
    if (!replica) return { reply: { type: 'failed', job, message: `area ${build.id} belum dibuka di worker` }, transfer: [] };
    try {
      const region = chunkRegion(build.cx, build.cz, build.size);
      const area = replica.stream.area;
      const data = partData(area, region, build.rock, flowField(area, {}, region));
      return { reply: { type: 'built', job, data }, transfer: transferList(data) };
    } catch (error) {
      return { reply: { type: 'failed', job, message: String(error) }, transfer: [] };
    }
  }
}
