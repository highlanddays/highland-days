import { applyChunk, dropChunk, openStream, type StreamedArea } from '../vector/load';
import { flowField, type FlowField } from '../water/flow';
import { chunkRegion, partData, transferList, type WorkerReply, type WorkerRequest } from './chunkData';

interface Replica {
  stream: StreamedArea;
  field: FlowField | null;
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
      if (stream) this.replicas.set(request.id, { stream, field: null });
      return null;
    }
    if (request.type === 'chunk') {
      const replica = this.replicas.get(request.id);
      if (!replica) return null;
      applyChunk(replica.stream, request.data);
      replica.field = null;
      return null;
    }
    if (request.type === 'drop') {
      const replica = this.replicas.get(request.id);
      if (!replica) return null;
      dropChunk(replica.stream, request.cx, request.cz);
      replica.field = null;
      return null;
    }
    const { job, build } = request;
    const replica = this.replicas.get(build.id);
    if (!replica) return { reply: { type: 'failed', job, message: `area ${build.id} belum dibuka di worker` }, transfer: [] };
    try {
      replica.field ??= flowField(replica.stream.area);
      const data = partData(replica.stream.area, chunkRegion(build.cx, build.cz, build.size), build.rock, replica.field);
      return { reply: { type: 'built', job, data }, transfer: transferList(data) };
    } catch (error) {
      return { reply: { type: 'failed', job, message: String(error) }, transfer: [] };
    }
  }
}
