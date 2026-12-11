export interface FenceGl {
  readonly SYNC_GPU_COMMANDS_COMPLETE: number;
  readonly SYNC_STATUS: number;
  readonly SIGNALED: number;
  fenceSync(condition: number, flags: number): WebGLSync | null;
  getSyncParameter(sync: WebGLSync, pname: number): unknown;
  deleteSync(sync: WebGLSync | null): void;
}

export class FramesInFlight {
  private readonly fences: WebGLSync[] = [];
  private readonly gl: FenceGl;
  private readonly limit: number;

  constructor(gl: FenceGl, limit: number) {
    this.gl = gl;
    this.limit = limit;
  }

  get pending(): number {
    return this.fences.length;
  }

  busy(): boolean {
    let oldest = this.fences[0];
    while (oldest && this.gl.getSyncParameter(oldest, this.gl.SYNC_STATUS) === this.gl.SIGNALED) {
      this.gl.deleteSync(oldest);
      this.fences.shift();
      oldest = this.fences[0];
    }
    return this.limit > 0 && this.fences.length >= this.limit;
  }

  submitted(): void {
    if (this.limit <= 0) return;
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) this.fences.push(fence);
  }
}
