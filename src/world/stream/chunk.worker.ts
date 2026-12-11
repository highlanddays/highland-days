import type { WorkerReply, WorkerRequest } from './chunkData';
import { ChunkService } from './chunkService';

const scope = globalThis as unknown as {
  postMessage(message: WorkerReply, transfer: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void): void;
};

const service = new ChunkService();

scope.addEventListener('message', (event) => {
  const out = service.handle(event.data);
  if (out) scope.postMessage(out.reply, out.transfer);
});
